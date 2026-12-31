-- each assessment can have one attached file
alter table assessments add column if not exists attachment_path text;

-- private storage for assessment files
insert into storage.buckets (id, name, public)
values ('assessment-files', 'assessment-files', false)
on conflict (id) do nothing;

-- the teacher can upload, replace and delete them
create policy "teacher manages assessment files" on storage.objects
for all to authenticated
using (bucket_id = 'assessment-files' and public.is_teacher())
with check (bucket_id = 'assessment-files' and public.is_teacher());

-- a student can open the file only after starting the assessment
-- (starting requires being assigned and the assessment being open)
drop policy if exists "students read assigned files" on storage.objects;
drop policy if exists "students read files after starting" on storage.objects;

create policy "students read files after starting" on storage.objects
for select to authenticated
using (
  bucket_id = 'assessment-files'
  and exists (
    select 1 from public.submissions s
    where s.assessment_id = ((storage.foldername(name))[1])::bigint
      and s.user_id = auth.uid()
  )
);
