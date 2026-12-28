create or replace function smartbridge_private.approve_account(target_id uuid,approved_role text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare account public.users; event uuid;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Active administrator required';end if;
 if approved_role not in ('student','parent','tutor_pending','student_tutor','sace_tutor') then raise exception 'Invalid approval role';end if;
 select * into account from public.users where id=target_id and is_active=true for update;
 if not found then raise exception 'Account unavailable';end if;
 if approved_role in ('student_tutor','sace_tutor') then
  if (select c.consent_given from public.user_consents c where c.user_id=target_id and c.consent_type='privacy_and_terms' and c.consent_source='onboarding' order by c.consent_date desc nulls last,c.id desc limit 1) is distinct from true
   or (select c.consent_given from public.user_consents c where c.user_id=target_id and c.consent_type='tutor_service_agreement' and c.consent_source='onboarding' order by c.consent_date desc nulls last,c.id desc limit 1) is distinct from true then raise exception 'Recorded onboarding agreements required';end if;
  if account.role not in ('tutor_pending',approved_role) or account.tutor_type is distinct from approved_role then raise exception 'Pending application category must match approval'; end if;
  if not exists(select 1 from public.tutor_profiles t where t.user_id=target_id) then raise exception 'Linked tutor profile required'; end if;
  if approved_role='student_tutor' and (nullif(btrim(account.university),'') is null or nullif(btrim(account.student_number),'') is null) then raise exception 'University and student number required'; end if;
 end if;
 if approved_role in ('student_tutor','sace_tutor','tutor_pending') then
  if approved_role='sace_tutor' and nullif(btrim(account.sace_number),'') is null then raise exception 'SACE credentials required';end if;
  if not exists(select 1 from public.tutor_profiles t where t.user_id=target_id) then
   insert into public.tutor_profiles(user_id,user_email,full_name,subjects,grades,hourly_rate,is_verified,is_active)
   values(account.id,account.email,coalesce(account.full_name,account.email),array[]::text[],array[]::text[],0,approved_role<>'tutor_pending',true);
  else
   update public.tutor_profiles set is_verified=approved_role<>'tutor_pending',is_active=true,updated_at=now() where user_id=target_id;
  end if;
 end if;
 update public.users set role=approved_role,is_verified=approved_role in ('student_tutor','sace_tutor'),onboarding_complete=true,updated_at=now() where id=target_id;
 event:=smartbridge_private.queue_notification('approval:'||target_id||':'||approved_role,target_id,auth.uid(),'account-approved',
 'Your SmartBridge FET account has been approved','Your account is approved as '||replace(approved_role,'_',' ')||'. Sign in to use your dashboard.');
 return jsonb_build_object('id',target_id,'role',approved_role,'notification_id',event);
end;$$;

-- Store name corrections privately. An approved tutor cannot change the credential identity silently.
create table smartbridge_private.tutor_name_requests(
 user_id uuid primary key references public.users(id) on delete cascade,
 requested_name text not null,
 requested_at timestamptz not null default now()
);
revoke all on smartbridge_private.tutor_name_requests from public,anon,authenticated;
alter table smartbridge_private.tutor_name_requests enable row level security;

create function smartbridge_private.save_tutor_name(p_first text,p_surname text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); account public.users; chosen text;
begin
 if nullif(btrim(p_first),'') is null or nullif(btrim(p_surname),'') is null or length(btrim(p_first))>100 or length(btrim(p_surname))>100 or p_first||p_surname ~ '[[:cntrl:]@<>]' then
  raise exception 'First name and surname are required';
 end if;
 select * into account from public.users where id=actor and is_active=true for update;
 if not found or account.role not in ('tutor','tutor_pending','student_tutor','sace_tutor') then raise exception 'Active tutor account required' using errcode='42501'; end if;
 if not exists(select 1 from public.tutor_profiles t where t.user_id=actor) then raise exception 'Tutor profile unavailable';end if;
 chosen:=btrim(p_first)||' '||btrim(p_surname);
 if account.is_verified is true or exists(select 1 from public.tutor_profiles t where t.user_id=actor and t.is_verified=true) then
   if chosen is distinct from account.full_name or exists(select 1 from public.tutor_profiles t where t.user_id=actor and t.full_name is distinct from chosen) then
     insert into smartbridge_private.tutor_name_requests(user_id,requested_name) values(actor,chosen)
     on conflict(user_id) do update set requested_name=excluded.requested_name,requested_at=clock_timestamp();
     return jsonb_build_object('status','pending_review','name',chosen);
   end if;
 end if;
 update public.tutor_profiles set full_name=chosen,updated_at=now() where user_id=actor;
 update public.users set full_name=chosen,updated_at=now() where id=actor;
 return jsonb_build_object('status','saved','name',chosen);
end $$;
create function public.save_tutor_name(p_first text,p_surname text) returns jsonb
language sql security invoker set search_path='' as $$select smartbridge_private.save_tutor_name($1,$2)$$;

create function smartbridge_private.tutor_name_review_queue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(x),'[]') from (select r.user_id,r.requested_name,r.requested_at,u.full_name,u.email from smartbridge_private.tutor_name_requests r join public.users u on u.id=r.user_id order by r.requested_at limit 200)x);
end $$;
create function public.tutor_name_review_queue() returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.tutor_name_review_queue()$$;

create table smartbridge_private.tutor_name_decisions(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
 reviewer_id uuid references public.users(id) on delete set null, requested_name text not null, requested_at timestamptz not null,
 approved boolean not null, reason text not null check(length(reason) between 5 and 300), decided_at timestamptz not null default now()
);
alter table smartbridge_private.tutor_name_decisions enable row level security;
revoke all on smartbridge_private.tutor_name_decisions from public,anon,authenticated;

create function smartbridge_private.review_tutor_name(p_user uuid,p_expected text,p_requested_at timestamptz,p_approve boolean,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare account public.users; requested text; submitted_at timestamptz;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 select * into account from public.users where id=p_user and is_active=true for update;
 if not found or account.role not in ('tutor','tutor_pending','student_tutor','sace_tutor') then raise exception 'Tutor account unavailable';end if;
 select requested_name,requested_at into requested,submitted_at from smartbridge_private.tutor_name_requests where user_id=p_user for update;
 if not found or requested is distinct from p_expected or submitted_at is distinct from p_requested_at or p_approve is null then raise exception 'Request changed; refresh before deciding';end if;
 if nullif(btrim(p_reason),'') is null or length(btrim(p_reason)) not between 5 and 300 then raise exception 'Enter a brief review rationale';end if;
 if p_approve then
  update public.tutor_profiles set full_name=requested,updated_at=now() where user_id=p_user;
  if not found then raise exception 'Tutor profile unavailable';end if;
  update public.users set full_name=requested,updated_at=now() where id=p_user;
 end if;
 insert into smartbridge_private.tutor_name_decisions(user_id,reviewer_id,requested_name,requested_at,approved,reason)
 values(p_user,auth.uid(),requested,submitted_at,p_approve,btrim(p_reason));
 delete from smartbridge_private.tutor_name_requests where user_id=p_user;
 return true;
end $$;
create function public.review_tutor_name(p_user uuid,p_expected text,p_requested_at timestamptz,p_approve boolean,p_reason text) returns boolean
language sql security invoker set search_path='' as $$select smartbridge_private.review_tutor_name($1,$2,$3,$4,$5)$$;
revoke all on function public.save_tutor_name(text,text),smartbridge_private.save_tutor_name(text,text),
 public.tutor_name_review_queue(),smartbridge_private.tutor_name_review_queue(),public.review_tutor_name(uuid,text,timestamptz,boolean,text),smartbridge_private.review_tutor_name(uuid,text,timestamptz,boolean,text) from public,anon;
grant execute on function public.save_tutor_name(text,text),smartbridge_private.save_tutor_name(text,text),
 public.tutor_name_review_queue(),smartbridge_private.tutor_name_review_queue(),public.review_tutor_name(uuid,text,timestamptz,boolean,text),smartbridge_private.review_tutor_name(uuid,text,timestamptz,boolean,text) to authenticated;

-- Existing direct writes must also respect review for approved identity names.
create function smartbridge_private.guard_approved_tutor_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.full_name is distinct from old.full_name and old.is_verified is true
 and not coalesce(smartbridge_private.is_admin(auth.uid()),false)
 and coalesce(auth.role(),'')<>'service_role'
 and auth.uid() is not null then
  raise exception 'Approved tutor identity changes require administrator review';
 end if;
 return new;
end $$;
revoke all on function smartbridge_private.guard_approved_tutor_name() from public,anon,authenticated;
create trigger guard_approved_tutor_name before update of full_name on public.users
for each row when (old.role in ('tutor','student_tutor','sace_tutor')) execute function smartbridge_private.guard_approved_tutor_name();
create trigger guard_approved_tutor_name before update of full_name on public.tutor_profiles
for each row execute function smartbridge_private.guard_approved_tutor_name();

-- Selected applicant only; never expose IP address, user agent, private document content, or metadata payload.
create function smartbridge_private.tutor_application_legal_evidence(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) or not smartbridge_private.active_account() then raise exception 'Active administrator required' using errcode='42501';end if;
 if not exists(select 1 from public.users u where u.id=p_user and u.role in ('tutor_pending','student_tutor','sace_tutor','tutor')) then raise exception 'Tutor application unavailable';end if;
 return jsonb_build_object(
 'user_id',p_user,
 'consents',(select coalesce(jsonb_agg(x),'[]') from (
 select distinct on(c.consent_type) c.consent_type,c.consent_given,c.consent_date,c.consent_metadata->>'version' as version
 from public.user_consents c where c.user_id=p_user and c.consent_source='onboarding'
 and c.consent_type in ('privacy_and_terms','tutor_service_agreement')
 order by c.consent_type,c.consent_date desc nulls last,c.id desc)x),
 'documents',(select coalesce(jsonb_agg(x),'[]') from (
 select k.doc_key,d.title,d.version as current_version,coalesce(d.is_published,false) as published,
 a.version as accepted_version,a.accepted_at,
 coalesce(d.is_published and d.version=a.version and d.document_sha256=a.document_sha256,false) as current_acceptance
 from (values ('terms_service'),('terms_tutor'),('privacy_student'),('privacy_tutor'),('privacy_service_addendum'),('refund_policy'),('safeguarding_policy'),('indemnity_tutor'))k(doc_key)
 left join public.legal_documents d on d.doc_key=k.doc_key and d.contains_personal_information=false and d.audience in ('tutor','public')
 left join lateral(select e.version,e.accepted_at,e.document_sha256 from public.legal_acceptances e where e.user_id=p_user and e.doc_key=k.doc_key order by (d.version=e.version and d.document_sha256=e.document_sha256) desc,e.accepted_at desc,e.id desc limit 1)a on true)x),
 'native_signing_active',false);
end $$;
create function public.tutor_application_legal_evidence(p_user uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.tutor_application_legal_evidence($1)$$;
revoke all on function public.tutor_application_legal_evidence(uuid),smartbridge_private.tutor_application_legal_evidence(uuid) from public,anon;
grant execute on function public.tutor_application_legal_evidence(uuid),smartbridge_private.tutor_application_legal_evidence(uuid) to authenticated;

-- The tutor can retrieve only their own current pending correction; no decision reason or reviewer identity.
create function smartbridge_private.own_tutor_name_request() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.users u where u.id=auth.uid() and u.is_active and u.role in ('tutor','tutor_pending','student_tutor','sace_tutor')) then raise exception 'Active tutor required' using errcode='42501';end if;
 return (select jsonb_build_object('requested_name',r.requested_name,'requested_at',r.requested_at) from smartbridge_private.tutor_name_requests r where r.user_id=auth.uid());
end $$;
create function public.own_tutor_name_request() returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.own_tutor_name_request()$$;

-- Selected-applicant audit history: limited private evidence accessible only under central administrator assurance.
create function smartbridge_private.tutor_name_decision_history(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(x),'[]') from (select reviewer_id,requested_name,requested_at,approved,reason,decided_at from smartbridge_private.tutor_name_decisions where user_id=p_user order by decided_at desc,id desc limit 50)x);
end $$;
create function public.tutor_name_decision_history(p_user uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.tutor_name_decision_history($1)$$;
revoke all on function public.own_tutor_name_request(),smartbridge_private.own_tutor_name_request(),public.tutor_name_decision_history(uuid),smartbridge_private.tutor_name_decision_history(uuid) from public,anon;
grant execute on function public.own_tutor_name_request(),smartbridge_private.own_tutor_name_request(),public.tutor_name_decision_history(uuid),smartbridge_private.tutor_name_decision_history(uuid) to authenticated;
