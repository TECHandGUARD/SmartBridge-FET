-- Synthetic only. Invoked by disposable PGlite runner at end of rollback transaction.
reset role;select set_config('request.jwt.claims','{}',true);
alter table auth.users add column if not exists email_confirmed_at timestamptz;
insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at) values
('00000000-0000-4000-8000-000000009801','signer@example.invalid','{"full_name":"Example Tutor"}',now()),
('00000000-0000-4000-8000-000000009802','other@example.invalid','{"full_name":"Other Tutor"}',now()),
('00000000-0000-4000-8000-000000009803','reviewer@example.invalid','{"full_name":"Example Reviewer"}',now()),
('00000000-0000-4000-8000-000000009804','pending@example.invalid','{"full_name":"Pending Tutor"}',now()),
('00000000-0000-4000-8000-000000009805','approved@example.invalid','{"full_name":"Approved Tutor"}',now());
update public.users set role='admin',onboarding_complete=true where id='00000000-0000-4000-8000-000000009803';
-- Cases that were submitted before the cutover remain pending, or approved.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009804","role":"authenticated"}',true);
select public.complete_onboarding('student_tutor','','Synthetic University','PRE-1',true,true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009805","role":"authenticated"}',true);
select public.complete_onboarding('student_tutor','','Synthetic University','PRE-2',true,true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009803","role":"authenticated"}',true);
select public.approve_account('00000000-0000-4000-8000-000000009805','student_tutor');
reset role;select set_config('request.jwt.claims','{}',true);

-- Substitute explicit fictional policy and text; never activate actual legal versions.
update public.legal_documents set version='fixture-only',content='Synthetic test form with a limited-responsibility notice.',is_published=true,audience='tutor',file_path=null,file_sha256=null
where doc_key='indemnity_tutor';
insert into smartbridge_private.tutor_signing_policy(singleton,enabled,document_version,document_sha256,method,approval_reference,retention_reference)
select true,true,version,document_sha256,'attributable_typed_name','synthetic only','synthetic only' from public.legal_documents where doc_key='indemnity_tutor';
select set_config('smartbridge.test_signing_hash',(select document_sha256 from public.legal_documents where doc_key='indemnity_tutor'),true);
set local role authenticated;
-- Before approval, the pre-cutover applicant can continue with their stored category only.
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009803","role":"authenticated"}',true);
do $$begin
 begin perform public.approve_account('00000000-0000-4000-8000-000000009804','student_tutor');raise exception 'FAIL unsigned pre-cutover approval';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009804","role":"authenticated"}',true);
do $$ declare requirements jsonb; rid uuid; begin
 requirements:=public.tutor_signing_requirements(null);
 if requirements->>'requested_role'<>'student_tutor' or requirements->>'mode'<>'required' then raise exception 'FAIL pending continuation';end if;
 begin perform public.tutor_signing_requirements('sace_tutor');raise exception 'FAIL pending cross-role';exception when insufficient_privilege then null;end;
 rid:=public.tutor_sign_document(null,'indemnity_tutor','fixture-only',current_setting('smartbridge.test_signing_hash'),'Pending Tutor','Cape Town',true,true,true);
 if rid is null then raise exception 'FAIL pending signing receipt';end if;
 if not exists(select 1 from public.users where id=auth.uid() and role='tutor_pending' and not is_verified) then raise exception 'FAIL pending autoapproval';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009803","role":"authenticated"}',true);
select public.approve_account('00000000-0000-4000-8000-000000009804','student_tutor');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009805","role":"authenticated"}',true);
do $$begin
 if not exists(select 1 from public.users where id=auth.uid() and role='student_tutor' and is_verified) then raise exception 'FAIL existing approval changed';end if;
 begin perform public.tutor_signing_requirements(null);raise exception 'FAIL approved signing continuation';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009801","role":"authenticated"}',true);
do $$ declare doc jsonb;rid uuid; begin
 doc:=public.tutor_signing_requirements('student_tutor');
 if doc->>'mode'<>'required' or (doc->'documents'->0->>'signed')::boolean then raise exception 'FAIL initial requirement';end if;
 begin perform public.complete_onboarding('student_tutor','','Synthetic University','123',true,true);raise exception 'FAIL unsigned submit';exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if;end;
 begin perform public.tutor_sign_document('student_tutor','indemnity_tutor','wrong',current_setting('smartbridge.test_signing_hash'),'Example Tutor','Cape Town',true,true,true);raise exception 'FAIL stale version';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 begin perform public.tutor_sign_document('student_tutor','indemnity_tutor','fixture-only',current_setting('smartbridge.test_signing_hash'),'Example Tutor','Cape Town',true,false,true);raise exception 'FAIL unread notice';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 begin perform public.tutor_sign_document('student_tutor','indemnity_tutor','fixture-only',current_setting('smartbridge.test_signing_hash'),'Other Name','Cape Town',true,true,true);raise exception 'FAIL name mismatch';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 rid:=public.tutor_sign_document('student_tutor','indemnity_tutor','fixture-only',current_setting('smartbridge.test_signing_hash'),'Example Tutor','Cape Town',true,true,true);
 if rid is null then raise exception 'FAIL signature receipt';end if;
 if public.tutor_sign_document('student_tutor','indemnity_tutor','fixture-only',current_setting('smartbridge.test_signing_hash'),'Example Tutor','Cape Town',true,true,true)<>rid then raise exception 'FAIL receipt idempotency';end if;
 if public.tutor_signed_copy(rid)->>'signed_copy' not like '%Example Tutor%' then raise exception 'FAIL missing signed copy';end if;
 if (public.tutor_signing_requirements('sace_tutor')->'documents'->0->>'signed')::boolean then raise exception 'FAIL cross-role receipt';end if;
 begin perform public.complete_onboarding('sace_tutor','TEST','','',true,true);raise exception 'FAIL cross-role submission';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 perform set_config('smartbridge.test_signature_receipt',rid::text,true);
 perform public.complete_onboarding('student_tutor','','Synthetic University','123',true,true);
 if not exists(select 1 from public.users where id=auth.uid() and onboarding_complete and role='tutor_pending') then raise exception 'FAIL successful onboarding';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009802","role":"authenticated"}',true);
do $$begin
 begin perform public.tutor_signed_copy(current_setting('smartbridge.test_signature_receipt')::uuid);raise exception 'FAIL cross-account signed copy';exception when insufficient_privilege then null;end;
 begin perform public.tutor_signing_receipts('00000000-0000-4000-8000-000000009801');raise exception 'FAIL cross-account receipt list';exception when insufficient_privilege then null;end;
 if has_table_privilege('authenticated','smartbridge_private.tutor_signature_receipts','SELECT') then raise exception 'FAIL raw receipt privilege';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009803","role":"authenticated"}',true);
do $$ begin
 if (public.tutor_application_legal_evidence('00000000-0000-4000-8000-000000009801')->>'signature_requirement_met')::boolean is distinct from true then raise exception 'FAIL integrated valid signature evidence';end if;
 if jsonb_array_length(public.tutor_application_legal_evidence('00000000-0000-4000-8000-000000009801')->'signature_receipts')<>1 then raise exception 'FAIL integrated selected receipt';end if;
 if jsonb_array_length(public.tutor_signing_receipts('00000000-0000-4000-8000-000000009801')->'receipts')<>1 then raise exception 'FAIL admin receipt';end if;
 if public.tutor_signed_copy(current_setting('smartbridge.test_signature_receipt')::uuid)->>'signed_copy' not like '%Example Tutor%' then raise exception 'FAIL admin copy';end if;
end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
do $$begin if (select count(*) from smartbridge_private.tutor_signed_copy_audit where receipt_id=current_setting('smartbridge.test_signature_receipt')::uuid and access_scope='self')<>1 then raise exception 'FAIL own access audit';end if;if (select count(*) from smartbridge_private.tutor_signed_copy_audit where receipt_id=current_setting('smartbridge.test_signature_receipt')::uuid and access_scope='admin')<>1 then raise exception 'FAIL admin access audit';end if;end;$$;
-- A verified receipt remains available after correction, approval and disabled policy.
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009803","role":"authenticated"}',true);
select public.approve_account('00000000-0000-4000-8000-000000009801','student_tutor');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009801","role":"authenticated"}',true);
do $$begin if jsonb_array_length(public.tutor_signing_receipts(null)->'receipts')<>1 then raise exception 'FAIL historical approved receipt';end if;end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
-- Simulate the account state after return for correction; no access policy changes.
update public.users set role='user',onboarding_complete=false,is_verified=false where id='00000000-0000-4000-8000-000000009801';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009801","role":"authenticated"}',true);
do $$begin if jsonb_array_length(public.tutor_signing_receipts(null)->'receipts')<>1 then raise exception 'FAIL historical correction receipt';end if;end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
update smartbridge_private.tutor_signing_policy set enabled=false where singleton;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009801","role":"authenticated"}',true);
do $$declare r jsonb;begin r:=public.tutor_signing_receipts(null);if r->>'mode'<>'disabled' or jsonb_array_length(r->'receipts')<>1 then raise exception 'FAIL historical disabled receipt';end if;if public.tutor_signed_copy(current_setting('smartbridge.test_signature_receipt')::uuid)->>'signed_copy' not like '%Example Tutor%' then raise exception 'FAIL historical copy';end if;end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
update smartbridge_private.tutor_signing_policy set enabled=true where singleton;
update public.legal_documents set version='fixture-changed',content='New synthetic form.' where doc_key='indemnity_tutor';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009802","role":"authenticated"}',true);
do $$begin
 if public.tutor_signing_requirements('student_tutor')->>'mode'<>'unavailable' then raise exception 'FAIL stale policy';end if;
 begin perform public.complete_onboarding('student_tutor','','Synthetic University','456',true,true);raise exception 'FAIL stale policy submit';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
