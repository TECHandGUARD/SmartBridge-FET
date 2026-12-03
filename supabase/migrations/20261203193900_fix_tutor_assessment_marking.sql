create or replace function public.mark_tutor_assessment(
  p_submission uuid, p_score numeric, p_feedback text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  maximum_marks integer;
begin
  if not smartbridge_private.enabled_account() then
    raise exception 'Active account required';
  end if;

  select assessment.max_marks into maximum_marks
  from public.tutor_assessments assessment
  join public.tutor_assessment_submissions submission on submission.assessment_id = assessment.id
  where submission.id = p_submission and assessment.tutor_id = auth.uid()
    and submission.status in ('submitted', 'marked')
  for update of submission;

  if not found or not exists (
    select 1 from public.tutor_profiles profile
    where profile.user_id = auth.uid() and profile.is_verified and profile.is_active
  ) then
    raise exception 'Not authorised to mark';
  end if;
  if p_score is null or p_score < 0 or p_score > maximum_marks or length(coalesce(p_feedback,'')) > 5000 then
    raise exception 'Invalid marks or feedback';
  end if;

  update public.tutor_assessment_submissions
  set score = p_score, feedback = coalesce(p_feedback,''), status = 'marked', marked_at = now()
  where id = p_submission;
  return true;
end $$;
