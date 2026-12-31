-- let the teacher delete students' answer photos (used when deleting an assessment)
drop policy if exists "teacher deletes answer photos" on storage.objects;

create policy "teacher deletes answer photos" on storage.objects
for delete to authenticated
using (bucket_id = 'answer-photos' and public.is_teacher());
