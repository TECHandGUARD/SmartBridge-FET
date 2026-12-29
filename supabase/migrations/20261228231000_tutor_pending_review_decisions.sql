-- Private, durable administrator decisions for pending tutor applications.
create table smartbridge_private.tutor_application_decisions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id),
 reviewer_id uuid not null references public.users(id),
 outcome text not null check(outcome in ('rejected','profile_recovered')),
 reason text not null check(length(btrim(reason)) between 5 and 300),
 decided_at timestamptz not null default now()
);
alter table smartbridge_private.tutor_application_decisions enable row level security;
revoke all on smartbridge_private.tutor_application_decisions from public,anon,authenticated,service_role;

create function smartbridge_private.review_pending_tutor(target_id uuid,action text,reason text,expected_updated_at timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.users; decision uuid; notification uuid; profile_id uuid;
begin
 if not smartbridge_private.is_admin(auth.uid()) or not smartbridge_private.active_account() then raise exception 'Active administrator required' using errcode='42501';end if;
 if action not in ('reject','recover_profile') or action is null or reason is null or length(btrim(reason)) not between 5 and 300 then raise exception 'Decision and reason required';end if;
 select * into a from public.users where id=target_id and role='tutor_pending' and is_active=true and onboarding_complete=true and is_verified is distinct from true for update;
 if not found then raise exception 'Active pending tutor application required';end if;
 if expected_updated_at is null or a.updated_at is distinct from expected_updated_at then raise exception 'Application changed; refresh before deciding';end if;
 if exists(select 1 from public.tutor_profiles t where t.user_id=a.id and t.is_verified=true) then raise exception 'Existing approved profile cannot be changed';end if;
 if action='recover_profile' then
  if a.tutor_type not in ('student_tutor','sace_tutor') or a.tutor_type is null then raise exception 'Declared tutor category required';end if;
  if exists(select 1 from public.tutor_profiles t where t.user_id=a.id) then raise exception 'Linked profile already exists';end if;
  if exists(select 1 from public.tutor_profiles t where lower(t.user_email)=lower(a.email)) then raise exception 'Potential duplicate or unlinked profile requires separate review';end if;
  if a.full_name is null or btrim(a.full_name) !~ '^[^[:space:]]+[ ]+[^[:space:]]' or a.full_name ~ '[[:cntrl:]@<>]' or length(btrim(a.full_name))>201 then raise exception 'Complete applicant name required';end if;
  if a.tutor_type='sace_tutor' and nullif(btrim(a.sace_number),'') is null or a.tutor_type='student_tutor' and (nullif(btrim(a.university),'') is null or nullif(btrim(a.student_number),'') is null) then raise exception 'Submitted credentials incomplete';end if;
  insert into public.tutor_profiles(user_id,user_email,full_name,subjects,grades,hourly_rate,is_verified,is_active)
  values(a.id,a.email,a.full_name,array[]::text[],array[]::text[],0,false,true) returning id into profile_id;
  update public.users set updated_at=clock_timestamp() where id=a.id;
  insert into smartbridge_private.tutor_application_decisions(user_id,reviewer_id,outcome,reason) values(a.id,auth.uid(),'profile_recovered',btrim(reason)) returning id into decision;
 else
  -- Existing registration behaviour allows a corrected application; preserve account and profile rather than deleting.
  update public.users set role='user',onboarding_complete=false,is_verified=false,updated_at=clock_timestamp() where id=a.id;
  insert into smartbridge_private.tutor_application_decisions(user_id,reviewer_id,outcome,reason) values(a.id,auth.uid(),'rejected',btrim(reason)) returning id into decision;
  notification:=smartbridge_private.queue_notification('tutor-review:'||decision,a.id,auth.uid(),'tutor-application-rejected','Your tutor application requires correction',btrim(reason));
 end if;
 return jsonb_build_object('user_id',a.id,'decision_id',decision,'profile_id',profile_id,'notification_id',notification,'outcome',case action when 'reject' then 'rejected' else 'profile_recovered' end);
end;$$;
revoke all on function smartbridge_private.review_pending_tutor(uuid,text,text,timestamptz) from public,anon,authenticated,service_role;
create function public.review_pending_tutor(target_id uuid,action text,reason text,expected_updated_at timestamptz) returns jsonb
language sql security definer set search_path='' as $$select smartbridge_private.review_pending_tutor($1,$2,$3,$4)$$;
revoke all on function public.review_pending_tutor(uuid,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.review_pending_tutor(uuid,text,text,timestamptz) to authenticated;

-- Re-submission preserves the previously linked profile and synchronizes only
-- applicant-supplied identity/credential fields; no approval or entitlement changes.
create function smartbridge_private.sync_pending_tutor_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.role='tutor_pending' and new.onboarding_complete and not coalesce(old.onboarding_complete,false) then
  update public.tutor_profiles set full_name=new.full_name,sace_number=case when new.tutor_type='sace_tutor' then new.sace_number else null end,
    qualifications=array[case when new.tutor_type='sace_tutor' then 'SACE Registered: '||new.sace_number else new.university end],updated_at=now()
  where user_id=new.id and is_verified is distinct from true;
 end if;
 return new;
end;$$;
revoke all on function smartbridge_private.sync_pending_tutor_identity() from public,anon,authenticated,service_role;
create trigger sync_pending_tutor_identity after update of role,onboarding_complete on public.users
for each row execute function smartbridge_private.sync_pending_tutor_identity();
