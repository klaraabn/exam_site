-- 1. Students can no longer read questions/choices tables directly
drop policy if exists "read assigned questions" on questions;
drop policy if exists "read assigned choices" on choices;

-- 2. Students get questions through this function instead (no answers inside)
-- (dropped first because its list of returned columns changed)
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
    -- only if this student is assigned
    and exists (select 1 from assignments s
                where s.assessment_id = p_assessment_id and s.user_id = auth.uid())
    -- only once the assessment has opened
    and (a.start_at is null or a.start_at <= now())
  order by q.id;
$$;