-- Review-only native tutor signing foundations. No enabled signing policy is seeded.
-- Apply nowhere outside a disposable environment until legal, retention and release gates pass.
create table smartbridge_private.tutor_signing_policy (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 document_version text not null,
 document_sha256 text not null check(document_sha256 ~ '^[a-f0-9]{64}$'),
 method text not null check(method='attributable_typed_name'),
 approval_reference text not null check(length(trim(approval_reference)) between 1 and 300),
 retention_reference text not null check(length(trim(retention_reference)) between 1 and 300)
);
alter table smartbridge_private.tutor_signing_policy enable row level security;
revoke all on smartbridge_private.tutor_signing_policy from public,anon,authenticated,service_role;

create table smartbridge_private.tutor_signature_receipts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id),
 requested_role text not null check(requested_role in ('student_tutor','sace_tutor')),
 doc_key text not null check(doc_key='indemnity_tutor'),
 version text not null,
 document_sha256 text not null check(document_sha256 ~ '^[a-f0-9]{64}$'),
 signer_name text not null,
 signer_email text not null,
 signed_at timestamptz not null,
 signed_copy text not null,
 copy_sha256 text not null check(copy_sha256 ~ '^[a-f0-9]{64}$'),
 unique(user_id,requested_role,doc_key,version,document_sha256,signer_name,signer_email)
);
alter table smartbridge_private.tutor_signature_receipts enable row level security;
revoke all on smartbridge_private.tutor_signature_receipts from public,anon,authenticated,service_role;

-- Server-managed policy and exact current approved text only. Attachment-backed forms
-- require a separate verified renderer; do not sign a partial representation.
create function smartbridge_private.tutor_signing_document() returns jsonb
language plpgsql security definer set search_path='' as $$
declare p smartbridge_private.tutor_signing_policy; d public.legal_documents;
begin
 select * into p from smartbridge_private.tutor_signing_policy where singleton for share;
 if not found or not p.enabled then return jsonb_build_object('mode','disabled','documents','[]'::jsonb); end if;
 select * into d from public.legal_documents where doc_key='indemnity_tutor' for share;
 if not found or not d.is_published or d.audience<>'tutor' or d.contains_personal_information or d.file_path is not null
   or d.version is distinct from p.document_version or d.document_sha256 is distinct from p.document_sha256
   or d.document_sha256 is distinct from encode(sha256(convert_to(d.content,'UTF8')),'hex')
   or d.content ~* 'Version read: 2[.]0' and d.version<>'2.0'
 then return jsonb_build_object('mode','unavailable','documents','[]'::jsonb); end if;
 return jsonb_build_object('mode','required','documents',jsonb_build_array(jsonb_build_object('doc_key',d.doc_key,'title',d.title,'version',d.version,'document_sha256',d.document_sha256,'content',d.content)));
end;$$;
revoke all on function smartbridge_private.tutor_signing_document() from public,anon,authenticated,service_role;

create function smartbridge_private.tutor_signature_valid(person uuid,requested text,person_name text,person_email text)
returns boolean language plpgsql security definer set search_path='' as $$
declare doc jsonb; d jsonb;
begin
 doc:=smartbridge_private.tutor_signing_document();
 if doc->>'mode'='disabled' then return true; end if;
 if doc->>'mode'<>'required' then return false; end if;
 d:=doc->'documents'->0;
 return exists(select 1 from smartbridge_private.tutor_signature_receipts r
  where r.user_id=person and r.requested_role=requested and r.doc_key=d->>'doc_key'
  and r.version=d->>'version' and r.document_sha256=d->>'document_sha256'
  and r.signer_name=trim(person_name) and r.signer_email=person_email
  and r.copy_sha256=encode(sha256(convert_to(r.signed_copy,'UTF8')),'hex'));
end;$$;
revoke all on function smartbridge_private.tutor_signature_valid(uuid,text,text,text) from public,anon,authenticated,service_role;

create function public.tutor_signing_requirements(requested_role text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u public.users; result jsonb; d jsonb; r smartbridge_private.tutor_signature_receipts; chosen text;
begin
 select * into u from public.users where id=auth.uid() and is_active;
 if not found then raise exception 'Tutor applicant access required' using errcode='42501'; end if;
 if u.role='tutor_pending' and u.onboarding_complete and u.is_verified is distinct from true
 and u.tutor_type in ('student_tutor','sace_tutor')
 and (requested_role is null or requested_role=u.tutor_type) then chosen:=u.tutor_type;
 elsif not u.onboarding_complete and u.role in ('user','student') and requested_role in ('student_tutor','sace_tutor') then chosen:=requested_role;
 else raise exception 'Tutor applicant access required' using errcode='42501'; end if;
 result:=smartbridge_private.tutor_signing_document()||jsonb_build_object('requested_role',chosen);
 if result->>'mode'='required' then
  d:=result->'documents'->0;
  select * into r from smartbridge_private.tutor_signature_receipts x where x.user_id=u.id and x.requested_role=chosen
    and x.doc_key=d->>'doc_key' and x.version=d->>'version' and x.document_sha256=d->>'document_sha256'
    and x.signer_name=trim(u.full_name) and x.signer_email=u.email
    and x.copy_sha256=encode(sha256(convert_to(x.signed_copy,'UTF8')),'hex');
  d:=d||jsonb_build_object('signed',found,'receipt_id',r.id,'signed_at',r.signed_at,'signer_name',r.signer_name);
  result:=jsonb_set(result,'{documents,0}',d);
 end if;
 return result;
end;$$;
revoke all on function public.tutor_signing_requirements(text) from public,anon,authenticated,service_role;
grant execute on function public.tutor_signing_requirements(text) to authenticated;

create function public.tutor_sign_document(requested_role text,document_key text,expected_version text,expected_sha256 text,typed_name text,signing_place text,adult_self boolean,notice_read boolean,intend_to_sign boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare u public.users; details jsonb; d jsonb; rid uuid; moment timestamptz:=clock_timestamp(); copy text; verified_email boolean; chosen text;
begin
 select * into u from public.users where id=auth.uid() and is_active for update;
 if not found then raise exception 'Tutor applicant access required' using errcode='42501';end if;
 details:=public.tutor_signing_requirements(requested_role);
 chosen:=details->>'requested_role';
 -- Use actual Auth confirmation, not editable JWT/user metadata or the platform approval flag.
 select coalesce(to_jsonb(a)->>'email_confirmed_at','')<>'' and lower(a.email)=lower(u.email) into verified_email from auth.users a where a.id=u.id;
 if verified_email is distinct from true then raise exception 'Verify your account email before signing'; end if;
 if adult_self is distinct from true or notice_read is distinct from true or intend_to_sign is distinct from true
 then raise exception 'Read the notice and confirm adult self-signing and signature intent'; end if;
 if typed_name is null or trim(typed_name) is distinct from trim(u.full_name) or trim(typed_name)!~ '[^[:space:]]+[[:space:]]+[^[:space:]]+' or length(trim(typed_name))>200
 or typed_name like '%@%' or signing_place is null or length(trim(signing_place)) not between 1 and 120 or typed_name ~ '[[:cntrl:]]' or signing_place ~ '[[:cntrl:]]'
 then raise exception 'Use your complete account name and signing place'; end if;
 if details->>'mode'<>'required' then raise exception 'Native signing is not available'; end if;
 d:=details->'documents'->0;
 if document_key is distinct from d->>'doc_key' or expected_version is distinct from d->>'version' or expected_sha256 is distinct from d->>'document_sha256'
 then raise exception 'Review the current document version again'; end if;
 if (d->>'signed')::boolean then return (d->>'receipt_id')::uuid; end if;
 rid:=gen_random_uuid();
 copy:=d->>'content'||E'\n\n--- COMPLETED ELECTRONIC SIGNATURE RECORD ---\n'
 ||'Receipt: '||rid::text||E'\nDocument key: '||document_key||E'\nDocument version: '||expected_version
 ||E'\nDocument SHA-256: '||expected_sha256||E'\nParticipant and signature: '||trim(typed_name)
 ||E'\nRegistered account email: '||u.email||E'\nDeclared role: '||chosen
 ||E'\nCapacity: adult signing for self (self-declared)'||E'\nPlace: '||trim(signing_place)
 ||E'\nSigned UTC: '||to_char(moment at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
 ||E'\nNotice: specifically read and understood limited-responsibility notice (self-declared).'
 ||E'\nIntent: I intend the typed name above to be my electronic signature.'
 ||E'\nMethod: attributable typed name via confirmed account email; not an advanced electronic signature.'
 ||E'\nIdentity and credentials: independent administrator review not implied.\n';
 insert into smartbridge_private.tutor_signature_receipts(id,user_id,requested_role,doc_key,version,document_sha256,signer_name,signer_email,signed_at,signed_copy,copy_sha256)
 values(rid,u.id,chosen,document_key,expected_version,expected_sha256,trim(typed_name),u.email,moment,copy,encode(sha256(convert_to(copy,'UTF8')),'hex'));
 return rid;
end;$$;
revoke all on function public.tutor_sign_document(text,text,text,text,text,text,boolean,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.tutor_sign_document(text,text,text,text,text,text,boolean,boolean,boolean) to authenticated;

create function public.tutor_signing_receipts(target_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare person uuid:=coalesce(target_id,auth.uid()); result jsonb; mode text;
begin
 if not exists(select 1 from public.users u where u.id=auth.uid() and u.is_active)
 or (person<>auth.uid() and not smartbridge_private.is_admin(auth.uid()))
 then raise exception 'Receipt access denied' using errcode='42501';end if;
 if not exists(select 1 from public.users u where u.id=person) then raise exception 'Receipt access denied' using errcode='42501';end if;
 mode:=smartbridge_private.tutor_signing_document()->>'mode';
 select coalesce(jsonb_agg(jsonb_build_object('doc_key',r.doc_key,'version',r.version,'document_sha256',r.document_sha256,'signer_name',r.signer_name,
 'requested_role',r.requested_role,'signed_at',r.signed_at,'receipt_id',r.id,'copy_sha256',r.copy_sha256) order by r.signed_at desc),'[]'::jsonb)
 into result from smartbridge_private.tutor_signature_receipts r where r.user_id=person;
 return jsonb_build_object('mode',mode,'receipts',result);
end;$$;
revoke all on function public.tutor_signing_receipts(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tutor_signing_receipts(uuid) to authenticated;

-- Minimal restricted access event; no signature text, IP, or credential values.
create table smartbridge_private.tutor_signed_copy_audit (
 id uuid primary key default gen_random_uuid(),receipt_id uuid not null references smartbridge_private.tutor_signature_receipts(id),
 actor_id uuid not null references public.users(id), accessed_at timestamptz not null default now(),
 access_scope text not null check(access_scope in ('self','admin'))
);
alter table smartbridge_private.tutor_signed_copy_audit enable row level security;
revoke all on smartbridge_private.tutor_signed_copy_audit from public,anon,authenticated,service_role;

create function public.tutor_signed_copy(receipt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r smartbridge_private.tutor_signature_receipts;
begin
 select * into r from smartbridge_private.tutor_signature_receipts x where x.id=receipt_id;
 if not found or not exists(select 1 from public.users u where u.id=auth.uid() and u.is_active)
 or (r.user_id<>auth.uid() and not smartbridge_private.is_admin(auth.uid()))
 then raise exception 'Receipt access denied' using errcode='42501';end if;
 if r.copy_sha256<>encode(sha256(convert_to(r.signed_copy,'UTF8')),'hex') then raise exception 'Signed copy integrity check failed'; end if;
 insert into smartbridge_private.tutor_signed_copy_audit(receipt_id,actor_id,access_scope) values(r.id,auth.uid(),case when r.user_id=auth.uid() then 'self' else 'admin' end);
 return jsonb_build_object('receipt_id',r.id,'signed_copy',r.signed_copy,'copy_sha256',r.copy_sha256);
end;$$;
revoke all on function public.tutor_signed_copy(uuid) from public,anon,authenticated,service_role;
grant execute on function public.tutor_signed_copy(uuid) to authenticated;

-- Covers the server onboarding RPC and any other application transition.
-- Do not alter earlier approvals; validation triggers only initial tutor submission
-- and transition from pending to approved when policy is active.
create function smartbridge_private.enforce_tutor_signature() returns trigger
language plpgsql security definer set search_path='' as $$
declare chosen text;
begin
 if new.role in ('tutor_pending','student_tutor','sace_tutor') and new.onboarding_complete
 and (not coalesce(old.onboarding_complete,false) or old.role is distinct from new.role)
 then
  chosen:=case when new.role='tutor_pending' then new.tutor_type else new.role end;
  if not smartbridge_private.tutor_signature_valid(new.id,chosen,new.full_name,new.email)
  then raise exception 'Complete all current required electronic signatures before submission or approval';end if;
 end if;
 return new;
end;$$;
revoke all on function smartbridge_private.enforce_tutor_signature() from public,anon,authenticated,service_role;
create trigger tutor_signature_application_gate before update of role,onboarding_complete on public.users
for each row execute function smartbridge_private.enforce_tutor_signature();
