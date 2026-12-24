reset role;
select set_config('request.jwt.claims','{}',true);
insert into auth.users(id,email) values
('00000000-0000-4000-8000-000000009881','same-a@example.invalid'),
('00000000-0000-4000-8000-000000009882','same-b@example.invalid'),
('00000000-0000-4000-8000-000000009883','review-staff@example.invalid'),
('00000000-0000-4000-8000-000000009884','review-admin@example.invalid');
update public.users set full_name='Synthetic Same Name',role='student',is_active=true,onboarding_complete=true where id in ('00000000-0000-4000-8000-000000009881','00000000-0000-4000-8000-000000009882');
update public.users set role='student',is_active=true,onboarding_complete=true where id='00000000-0000-4000-8000-000000009883';
update public.users set role='admin',is_active=true,onboarding_complete=true where id='00000000-0000-4000-8000-000000009884';
insert into auth.mfa_factors(id,user_id,status) values('00000000-0000-4000-8000-000000009885','00000000-0000-4000-8000-000000009884','verified');
insert into auth.sessions(id,user_id,factor_id,aal) values('00000000-0000-4000-8000-000000009886','00000000-0000-4000-8000-000000009884','00000000-0000-4000-8000-000000009885','aal2');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009881","role":"authenticated"}',true);
select set_config('deletion.req_a',public.request_account_deletion()::text,true);
do $$begin
 if public.request_account_deletion()::text<>current_setting('deletion.req_a') then raise exception 'Duplicate request';end if;
 begin perform public.account_deletion_queue_v1();raise exception 'Learner queue disclosure';exception when insufficient_privilege then null;end;
 begin perform public.begin_account_deletion_review_v1(current_setting('deletion.req_a')::uuid,'Synthetic unauthorized action');raise exception 'Learner started review';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009882","role":"authenticated"}',true);
select set_config('deletion.req_b',public.request_account_deletion()::text,true);
do $$begin
 if exists(select 1 from public.account_deletion_requests where id=current_setting('deletion.req_a')::uuid) then raise exception 'Other learner request exposed';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009884","role":"authenticated","aal":"aal1"}',true);
do $$begin
 begin perform public.account_deletion_queue_v1();raise exception 'AAL1 queue disclosure';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009884","role":"authenticated","aal":"aal2","session_id":"00000000-0000-4000-8000-000000009886"}',true);
select public.set_staff_account('review-staff@example.invalid',array['study_moderation'],true,0);
do $$declare q jsonb;r jsonb;begin
 q:=(select jsonb_agg(x) from public.account_deletion_queue_v1() x);
 if jsonb_array_length(q)<>2 or q::text like '%@example.invalid%' or q::text like '%Synthetic Same Name%' or q::text like '%00000000-0000-4000-8000-000000009881%' then raise exception 'Queue includes identity';end if;
 r:=public.begin_account_deletion_review_v1(current_setting('deletion.req_a')::uuid,'Synthetic purpose for review');
 perform set_config('deletion.case_ref',r->>'case_ref',true);
 r:=public.begin_account_deletion_review_v1(current_setting('deletion.req_a')::uuid,'Synthetic retry after lost response');
 if r->>'case_ref'<>current_setting('deletion.case_ref') or r->>'duplicate'<>'true' then raise exception 'Retry made duplicate case';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009883","role":"authenticated","aal":"aal2","session_id":"00000000-0000-4000-8000-000000009886"}',true);
do $$begin
 begin perform public.inspect_account_deletion_case_v1(current_setting('deletion.case_ref')::uuid,'Synthetic staff unauthorized');raise exception 'Scoped staff accessed case';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009884","role":"authenticated","aal":"aal2","session_id":"00000000-0000-4000-8000-000000009886"}',true);
do $$declare a jsonb;r jsonb;checks jsonb:='{"identity_authority":"reviewed","community_retention":"follow_up_required","financial_retention":"reviewed","records_inventory":"reviewed","providers_backups":"reviewed","decision_and_communication":"reviewed"}';begin
 a:=public.inspect_account_deletion_case_v1(current_setting('deletion.case_ref')::uuid,'Synthetic identity verification case');
 if a#>>'{identity,email}'<>'same-a@example.invalid' or a#>>'{identity,account_id}'<>'00000000-0000-4000-8000-000000009881' or a->>'inventory_complete'<>'false' or a#>>'{identity,date_of_birth}' is not null then raise exception 'Wrong case or excess identity';end if;
 r:=public.record_account_deletion_checklist_v1(current_setting('deletion.case_ref')::uuid,1,checks,'Synthetic outstanding community retention');
 if r->>'stage'<>'follow_up_required' or r->>'execution_authorized'<>'false' or r->>'request_status'<>'reviewing' then raise exception 'Unsafe review transition';end if;
 begin perform public.record_account_deletion_checklist_v1(current_setting('deletion.case_ref')::uuid,1,checks,'Synthetic stale reviewer');raise exception 'Stale reviewer overwrote';exception when serialization_failure then null;end;
 checks:=jsonb_set(checks,'{community_retention}','"reviewed"');
 r:=public.record_account_deletion_checklist_v1(current_setting('deletion.case_ref')::uuid,2,checks,'Synthetic checklist complete');
 if r->>'stage'<>'review_pack_ready' or r->>'execution_authorized'<>'false' or r->>'request_status'<>'reviewing' then raise exception 'Completion or execution asserted';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from smartbridge_private.deletion_review_audit)<>4 then raise exception 'Review audit missing or duplicate';end if;
 if (select status from public.account_deletion_requests where id=current_setting('deletion.req_a')::uuid)<>'reviewing' then raise exception 'Request wrongly completed';end if;
 if (select status from public.account_deletion_requests where id=current_setting('deletion.req_b')::uuid)<>'pending' then raise exception 'Other request changed';end if;
 if not exists(select 1 from auth.users where id='00000000-0000-4000-8000-000000009881') then raise exception 'Account removed';end if;
end$$;
