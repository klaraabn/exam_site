-- multiple-answer questions ("multi")

-- 1. allow the new question type
alter table questions drop constraint if exists questions_type_check;
alter table questions add constraint questions_type_check
  check (type in ('mcq', 'multi', 'numeric', 'photo'));

-- 2. a student's picked choices for a multi question
alter table answers add column if not exists choice_ids bigint[];

-- 3. grading with partial credit for multi questions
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