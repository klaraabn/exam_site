-- a private "folder" for answer photos
insert into storage.buckets (id, name, public)
values ('answer-photos', 'answer-photos', false)
on conflict (id) do nothing;

-- students upload only into their own open attempt: answer-photos/<submission_id>/...
create policy "students upload own photos" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'answer-photos'
  and public.submission_open(((storage.foldername(name))[1])::bigint)
);

-- the teacher sees every photo; a student sees only their own
create policy "read own photos or teacher" on storage.objects
for select to authenticated
using (
  bucket_id = 'answer-photos'
  and (
    public.is_teacher()
    or exists (select 1 from public.submissions s
               where s.id = ((storage.foldername(name))[1])::bigint
                 and s.user_id = auth.uid())
  )
);