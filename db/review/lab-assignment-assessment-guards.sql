-- REVIEW ONLY: additive candidate; not an applied migration.
-- Existing table-wide INSERT permits writing moderation columns on a draft.
-- Restrict INSERT to the existing client payload; approval remains server-only.
revoke insert on public.tutor_assessments from authenticated;
grant insert(id,tutor_id,student_id,title,subject,grade,kind,instructions,questions,due_at,opens_at,time_limit_minutes,max_marks,status) on public.tutor_assessments to authenticated;

-- Existing mark RPC used the same PL/pgSQL variable name as its SQL table alias.
-- Preserve the exact role, ownership, reviewed status and mark boundaries.
create or replace function public.mark_tutor_assessment(p_submission uuid,p_score numeric,p_feedback text)
returns boolean language plpgsql security definer set search_path='' as $$
declare assessment_row public.tutor_assessments;
begin
 select a.* into assessment_row
 from public.tutor_assessments a join public.tutor_assessment_submissions s on s.assessment_id=a.id
 where s.id=p_submission and a.tutor_id=auth.uid() and a.moderation_status='approved'
 and s.status in ('submitted','marked');
 if not found or not exists(select 1 from public.tutor_profiles t where t.user_id=auth.uid() and t.is_verified=true and t.is_active=true)
 or not exists(select 1 from public.users u where u.id=auth.uid() and u.is_active=true and u.onboarding_complete=true and u.role in ('tutor','sace_tutor','student_tutor')) then
 raise exception 'Not authorised to mark';
 end if;
 if p_score is null or p_score<0 or p_score>assessment_row.max_marks or length(coalesce(p_feedback,''))>5000 then raise exception 'Invalid marks or feedback'; end if;
 update public.tutor_assessment_submissions set score=p_score,feedback=coalesce(p_feedback,''),status='marked',marked_at=now() where id=p_submission;
 return true;
end $$;
revoke all on function public.mark_tutor_assessment(uuid,numeric,text) from public,anon;
grant execute on function public.mark_tutor_assessment(uuid,numeric,text) to authenticated;

-- A known ID is a structured learning reference only. Enforce catalogue,
-- subject, grade, assignment type and first written evidence question.
create or replace function smartbridge_private.validate_lab_assessment() returns trigger
language plpgsql set search_path='' as $$
declare q jsonb; n int:=0; lab text; expected_grade int; expected_subject text;
begin
 if tg_op='UPDATE' and old.moderation_status='approved' and old.questions->0 ? 'lab_experiment_id'
 and (new.title is distinct from old.title or new.instructions is distinct from old.instructions) then
  raise exception 'Approved lab investigation content is locked';
 end if;
 for q in select value from jsonb_array_elements(new.questions) loop
  n:=n+1;
  if q ? 'lab_experiment_id' then
   lab:=q->>'lab_experiment_id';
   select v.grade,v.subject into expected_grade,expected_subject from (values
    ('grade-10-transverse-waves',10,'Physical Sciences'),('grade-11-ohms-law',11,'Physical Sciences'),
    ('grade-12-acid-strength',12,'Physical Sciences'),('grade-10-diffusion',10,'Life Sciences'),
    ('grade-11-population-growth',11,'Life Sciences'),('grade-10-quadratic-graphs',10,'Mathematics')
   ) v(id,grade,subject) where v.id=lab;
   if not found or n<>1 or q->>'type' is distinct from 'written' or new.kind<>'assignment'
   or new.grade<>expected_grade or new.subject<>expected_subject or new.time_limit_minutes is not null
   then raise exception 'Invalid lab investigation reference'; end if;
  end if;
 end loop;
 return new;
end $$;
revoke all on function smartbridge_private.validate_lab_assessment() from public,anon,authenticated;
create trigger validate_lab_assessment before insert or update on public.tutor_assessments
for each row execute function smartbridge_private.validate_lab_assessment();
