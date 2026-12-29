-- Helper: is the logged-in user the teacher?
create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher');
$$;

-- TEACHER: full access to every table
create policy "teacher all" on profiles    for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on assessments for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on questions   for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on choices     for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on assignments for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on submissions for all using (is_teacher()) with check (is_teacher());
create policy "teacher all" on answers     for all using (is_teacher()) with check (is_teacher());

-- STUDENT: read only their own profile and assignments
create policy "read own profile" on profiles for select using (id = auth.uid());
create policy "read own assignments" on assignments for select using (user_id = auth.uid());

-- STUDENT: read only assessments, questions, choices assigned to them
create policy "read assigned assessments" on assessments for select using (
  exists (select 1 from assignments a
          where a.assessment_id = assessments.id and a.user_id = auth.uid()));

create policy "read assigned questions" on questions for select using (
  exists (select 1 from assignments a
          where a.assessment_id = questions.assessment_id and a.user_id = auth.uid()));

create policy "read assigned choices" on choices for select using (
  exists (select 1 from questions q
          join assignments a on a.assessment_id = q.assessment_id
          where q.id = choices.question_id and a.user_id = auth.uid()));

-- STUDENT: their own submissions (start, read, update while open; can't touch grades)
create policy "read own submissions" on submissions for select using (user_id = auth.uid());

create policy "start own submission" on submissions for insert with check (
  user_id = auth.uid() and grade is null and grade_released = false
  and exists (select 1 from assignments a
              where a.assessment_id = submissions.assessment_id and a.user_id = auth.uid()));

create policy "update own open submission" on submissions for update
  using (user_id = auth.uid() and status = 'in_progress')
  with check (user_id = auth.uid() and status in ('in_progress', 'submitted')
              and grade is null and grade_released = false);

-- STUDENT: their own answers (only while the submission is open; can't set points)
create policy "read own answers" on answers for select using (
  exists (select 1 from submissions s
          where s.id = answers.submission_id and s.user_id = auth.uid()));

create policy "write own answers" on answers for insert with check (
  points is null and overridden = false
  and exists (select 1 from submissions s
              where s.id = answers.submission_id and s.user_id = auth.uid()
              and s.status = 'in_progress'));

create policy "edit own answers" on answers for update
  using (exists (select 1 from submissions s
                 where s.id = answers.submission_id and s.user_id = auth.uid()
                 and s.status = 'in_progress'))
  with check (points is null and overridden = false);