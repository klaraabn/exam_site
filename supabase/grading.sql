-- 1. Is this attempt still open? (owner, in progress, before deadline + 30s grace)
create or replace function public.submission_open(p_submission_id bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from submissions s
    join assessments a on a.id = s.assessment_id
    where s.id = p_submission_id
      and s.user_id = auth.uid()
      and s.status = 'in_progress'
      and (a.due_at is null or now() <= a.due_at + interval '30 seconds')
      -- the time limit only closes exams; a homework stays open until its due date
      and (a.type = 'homework' or a.time_limit is null or a.time_limit = 0 or not s.timer_used
           or now() <= s.started_at + make_interval(mins => a.time_limit) + interval '30 seconds')
  );
$$;

-- 2. Answers can only be written while the attempt is open
drop policy if exists "write own answers" on answers;
drop policy if exists "edit own answers" on answers;

create policy "write own answers" on answers for insert
  with check (points is null and overridden = false and submission_open(submission_id));

create policy "edit own answers" on answers for update
  using (submission_open(submission_id))
  with check (points is null and overridden = false and submission_open(submission_id));

-- 3. Students can't edit their submission directly anymore (no faking start time or timer)
drop policy if exists "update own open submission" on submissions;
drop policy if exists "start own submission" on submissions;

create policy "start own submission" on submissions for insert with check (
  user_id = auth.uid()
  and grade is null and grade_released = false and status = 'in_progress'
  and started_at between now() - interval '1 minute' and now() + interval '1 minute'
  and exists (select 1 from assignments s
              where s.assessment_id = submissions.assessment_id and s.user_id = auth.uid())
  -- only while the assessment is open
  and exists (select 1 from assessments a
              where a.id = submissions.assessment_id
                and (a.start_at is null or a.start_at <= now())
                and (a.due_at is null or a.due_at > now()))
  -- exams always use the timer; only homework can turn it off
  and (timer_used or exists (select 1 from assessments a
                             where a.id = submissions.assessment_id and a.type = 'homework'))
);

-- 4. Submit + auto-grade in one step, on the server
create or replace function public.submit_assessment(p_submission_id bigint)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_sub submissions;
  v_has_photo boolean;
  v_grade numeric;
begin
  select * into v_sub from submissions
  where id = p_submission_id and user_id = auth.uid();
  if not found then raise exception 'Submission not found'; end if;
  if v_sub.status <> 'in_progress' then return v_sub.grade; end if;

  -- full points for a correct MCQ / numeric answer, 0 if wrong; photo answers wait for the teacher
  update answers ans set points = case
      when q.type = 'mcq' then
        case when exists (select 1 from choices c
                          where c.id = ans.choice_id and c.is_correct) then q.points else 0 end
      when q.type = 'multi' then
        -- like Moodle: +1/k per correct choice picked, -1/(n-k) per wrong one, kept between 0 and 1
        round(q.points * greatest(0, least(1,
          (select count(*) from choices c
           where c.question_id = q.id and c.is_correct
             and c.id = any(coalesce(ans.choice_ids, '{}')))::numeric
          / greatest(1, (select count(*) from choices c where c.question_id = q.id and c.is_correct))
          - (select count(*) from choices c
             where c.question_id = q.id and not c.is_correct
               and c.id = any(coalesce(ans.choice_ids, '{}')))::numeric
          / greatest(1, (select count(*) from choices c where c.question_id = q.id and not c.is_correct))
        )), 2)
      when q.type = 'numeric' then
        case when ans.number_value is not null and q.correct_number is not null
              and abs(ans.number_value - q.correct_number) <= coalesce(q.tolerance, 0)
             then q.points else 0 end
      else null
    end
  from questions q
  where q.id = ans.question_id and ans.submission_id = p_submission_id;

  select exists (select 1 from questions
                 where assessment_id = v_sub.assessment_id and type = 'photo')
    into v_has_photo;

  select coalesce(sum(points), 0) into v_grade
  from answers where submission_id = p_submission_id;

  update submissions
  set status = case when v_has_photo then 'submitted' else 'graded' end,
      submitted_at = now(),
      grade = v_grade
  where id = p_submission_id;

  return v_grade;
end;
$$;