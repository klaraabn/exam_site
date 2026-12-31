-- 1. questions and choices can carry an image:
--    SVG code (a diagram) or "storage:<path>" (an uploaded picture)
alter table questions add column if not exists image text;
alter table choices add column if not exists image text;

-- 2. private storage for uploaded question pictures: question-images/<assessment id>/...
insert into storage.buckets (id, name, public)
values ('question-images', 'question-images', false)
on conflict (id) do nothing;

drop policy if exists "teacher manages question images" on storage.objects;
drop policy if exists "students read question images after starting" on storage.objects;

create policy "teacher manages question images" on storage.objects
for all to authenticated
using (bucket_id = 'question-images' and public.is_teacher())
with check (bucket_id = 'question-images' and public.is_teacher());

-- students see the pictures only once they have started that assessment
create policy "students read question images after starting" on storage.objects
for select to authenticated
using (
  bucket_id = 'question-images'
  and exists (
    select 1 from public.submissions s
    where s.assessment_id = ((storage.foldername(name))[1])::bigint
      and s.user_id = auth.uid()
  )
);

-- 3. students receive the images with the questions (still no answers)
drop function if exists public.get_exam_questions(bigint);

create function public.get_exam_questions(p_assessment_id bigint)
returns table (id bigint, text text, type text, points numeric, image text, choices jsonb)
language sql stable security definer set search_path = public as $$
  select q.id, q.text, q.type, q.points, q.image,
    coalesce(
      (select jsonb_agg(jsonb_build_object('id', c.id, 'text', c.text, 'image', c.image) order by c.id)
       from choices c where c.question_id = q.id),
      '[]'::jsonb)
  from questions q
  join assessments a on a.id = q.assessment_id
  where q.assessment_id = p_assessment_id
    and exists (select 1 from assignments s
                where s.assessment_id = p_assessment_id and s.user_id = auth.uid())
    and (a.start_at is null or a.start_at <= now())
  order by q.id;
$$;
