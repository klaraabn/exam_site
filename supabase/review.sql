-- correction (review) that the teacher releases to students

-- 1. an explanation per question, and a "correction released" switch per assessment
alter table questions add column if not exists explanation text;
alter table assessments add column if not exists review_released boolean not null default false;

-- 2. a student gets their own attempt with the correct answers, only after the teacher
--    released the correction and only once their attempt is submitted.
--    Their marks are included only if their grade is released too.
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
            'points', case when v_sub.grade_released then a.points end)
          from answers a where a.submission_id = v_sub.id and a.question_id = q.id)
      ) order by q.id)
      from questions q where q.assessment_id = p_assessment_id), '[]'::jsonb)
  );
end;
$$;
