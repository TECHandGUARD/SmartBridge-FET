-- Review only: future pending-applicant continuation. No policy is enabled.
create or replace function public.tutor_signing_requirements(requested_role text) returns jsonb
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

create or replace function public.tutor_sign_document(requested_role text,document_key text,expected_version text,expected_sha256 text,typed_name text,signing_place text,adult_self boolean,notice_read boolean,intend_to_sign boolean)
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

