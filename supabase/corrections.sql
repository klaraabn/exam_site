-- the teacher's correction on a student's answer (mostly for photo questions):
-- an uploaded file (annotated photo, PDF...) and a comment, shown in the student's review

-- 1. where they are stored
alter table answers add column if not exists teacher_file text;      -- path in the corrections bucket
alter table answers add column if not exists teacher_comment text;

-- 2. private bucket: corrections/<submission id>/...
insert into storage.buckets (id, name, public)
values ('corrections', 'corrections', false)
on conflict (id) do nothing;

drop policy if exists "teacher manages corrections" on storage.objects;
drop policy if exists "students read own released corrections" on storage.objects;

create policy "teacher manages corrections" on storage.objects
for all to authenticated
using (bucket_id = 'corrections' and public.is_teacher())
with check (bucket_id = 'corrections' and public.is_teacher());

-- a student opens their own correction only once the teacher released the correction
create policy "students read own released corrections" on storage.objects
for select to authenticated
using (
  bucket_id = 'corrections'
  and exists (
    select 1 from public.submissions s
    join public.assessments a on a.id = s.assessment_id
    where s.id = ((storage.foldername(name))[1])::bigint
      and s.user_id = auth.uid()
      and a.review_released
  )
);

-- 3. the review now includes the teacher's correction
create or replace function public.get_review(p_assessment_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_sub submissions;
  v_released boolean;
begin
  select review_released into v_released from assessments where id = p_assessment_id;
  select * into v_sub from submissions
  where assessment_id = p_assessment_id and user_id = auth.uid();

  if not found or v_sub.status = 'in_progress' or not coalesce(v_released, false) then
    return null;
  end if;

  return jsonb_build_object(
    'grade_released', v_sub.grade_released,
    'grade', case when v_sub.grade_released then v_sub.grade end,
    'started_at', v_sub.started_at,
    'submitted_at', v_sub.submitted_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'text', q.text, 'type', q.type, 'points', q.points, 'image', q.image,
        'explanation', q.explanation, 'correct_number', q.correct_number, 'tolerance', q.tolerance,
        'choices', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', c.id, 'text', c.text, 'image', c.image, 'is_correct', c.is_correct) order by c.id)
          from choices c where c.question_id = q.id), '[]'::jsonb),
        'answer', (
          select jsonb_build_object(
            'choice_id', a.choice_id, 'choice_ids', a.choice_ids,
            'number_value', a.number_value, 'photo_url', a.photo_url,
            'teacher_file', a.teacher_file, 'teacher_comment', a.teacher_comment,
            'points', case when v_sub.grade_released then a.points end)
          from answers a where a.submission_id = v_sub.id and a.question_id = q.id)
      ) order by q.id)
      from questions q where q.assessment_id = p_assessment_id), '[]'::jsonb)
  );
end;
$$;
