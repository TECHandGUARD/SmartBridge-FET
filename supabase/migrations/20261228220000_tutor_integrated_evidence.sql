-- Integrates selected applicant review with disabled-by-default native signing.
create or replace function smartbridge_private.tutor_application_legal_evidence(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare account public.users; mode text; receipts jsonb; required_valid boolean;
begin
 if not smartbridge_private.is_admin(auth.uid()) or not smartbridge_private.active_account() then raise exception 'Active administrator required' using errcode='42501';end if;
 select * into account from public.users u where u.id=p_user and u.role in ('tutor_pending','student_tutor','sace_tutor','tutor');
 if not found then raise exception 'Tutor application unavailable';end if;
 mode:=smartbridge_private.tutor_signing_document()->>'mode';
 receipts:=public.tutor_signing_receipts(p_user)->'receipts';
 required_valid:=case when mode='required' then smartbridge_private.tutor_signature_valid(account.id,case when account.role='tutor_pending' then account.tutor_type else account.role end,account.full_name,account.email) else false end;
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
 'native_signing_active',mode<>'disabled', 'signing_mode',mode,'signature_requirement_met',required_valid,'signature_receipts',receipts);
end $$;
create or replace function public.tutor_application_legal_evidence(p_user uuid) returns jsonb
language sql security invoker set search_path='' as $$select smartbridge_private.tutor_application_legal_evidence($1)$$;
revoke all on function public.tutor_application_legal_evidence(uuid),smartbridge_private.tutor_application_legal_evidence(uuid) from public,anon;
grant execute on function public.tutor_application_legal_evidence(uuid),smartbridge_private.tutor_application_legal_evidence(uuid) to authenticated;
