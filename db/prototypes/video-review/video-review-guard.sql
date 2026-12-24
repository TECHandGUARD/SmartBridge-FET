-- Isolated test-only first safeguard; no production migration or bucket changes.
-- Existing authorization to edit draft metadata is preserved; only administrators can approve/publish.
create function smartbridge_private.guard_video_review_fields() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if public.is_admin(auth.uid()) or (current_user='service_role' and coalesce(auth.role(),'')='service_role')
   or (auth.uid() is null and session_user='postgres' and current_setting('role',true) in ('none','postgres')) then return new;end if;
 if auth.uid() is null or not public.is_tutor(auth.uid()) then raise exception 'Authorized tutor required' using errcode='42501';end if;
 if new.tutor_id is distinct from auth.uid() then raise exception 'Video ownership must match the tutor' using errcode='42501';end if;
 if tg_op='INSERT' then
  if new.is_approved is true or new.is_published is true or new.is_featured is true or new.published_date is not null or coalesce(new.view_count,0)<>0 or coalesce(new.completion_count,0)<>0 or new.average_rating is not null then
   raise exception 'Video publication and review fields are administrator-controlled' using errcode='42501';
  end if;
  return new;
 end if;
 if (new.tutor_id,new.tutor_email,new.tutor_name,new.is_approved,new.is_published,new.is_featured,new.published_date,new.view_count,new.completion_count,new.average_rating,new.created_by,new.updated_by)
 is distinct from
 (old.tutor_id,old.tutor_email,old.tutor_name,old.is_approved,old.is_published,old.is_featured,old.published_date,old.view_count,old.completion_count,old.average_rating,old.created_by,old.updated_by)
 then raise exception 'Video publication and review fields are administrator-controlled' using errcode='42501';end if;
 -- An approved or published lesson must not be substituted or made free/premium without renewed review.
 if old.is_approved is true or old.is_published is true then
  if (new.title,new.subject,new.grade,new.description,new.topic,new.video_url,new.thumbnail_url,new.transcript_url,new.captions_url,new.presentation_slides_url,new.handout_url,new.supplementary_materials,new.is_premium,new.duration_minutes,new.total_duration_seconds,new.lesson_code,new.video_code,new.source_platform,new.key_takeaways,new.learning_objectives,new.quiz_questions,new.discussion_prompts,new.practice_exercises,new.target_grade,new.tags,new.language,new.video_quality,new.difficulty_level,new.metadata)
  is distinct from
  (old.title,old.subject,old.grade,old.description,old.topic,old.video_url,old.thumbnail_url,old.transcript_url,old.captions_url,old.presentation_slides_url,old.handout_url,old.supplementary_materials,old.is_premium,old.duration_minutes,old.total_duration_seconds,old.lesson_code,old.video_code,old.source_platform,old.key_takeaways,old.learning_objectives,old.quiz_questions,old.discussion_prompts,old.practice_exercises,old.target_grade,old.tags,old.language,old.video_quality,old.difficulty_level,old.metadata)
  then raise exception 'Approved video changes require administrator review' using errcode='42501';end if;
 end if;
 return new;
end;$$;
revoke all on function smartbridge_private.guard_video_review_fields() from public,anon,authenticated;
create trigger guard_video_review_fields before insert or update on public.video_lessons for each row execute function smartbridge_private.guard_video_review_fields();
