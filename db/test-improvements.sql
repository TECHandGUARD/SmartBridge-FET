-- Additional fixtures live only inside the check runner's rolled-back transaction.
reset role;
select set_config('request.jwt.claims','{}',true);
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-4000-8000-000000002011','improve-student@example.invalid','{}'),
 ('00000000-0000-4000-8000-000000002012','improve-tutor@example.invalid','{}'),
 ('00000000-0000-4000-8000-000000002013','improve-admin@example.invalid','{}'),
 ('00000000-0000-4000-8000-000000002014','improve-other@example.invalid','{}');
update public.users set role='admin',onboarding_complete=true where id='00000000-0000-4000-8000-000000002013';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002012","role":"authenticated"}',true);
do $$begin
 begin perform public.complete_onboarding('student_tutor','','Synthetic University','SYNTHETIC-2026',true,true);raise exception 'FAIL incomplete name accepted';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 update public.users set full_name='Only' where id=auth.uid();
 begin perform public.complete_onboarding('student_tutor','','Synthetic University','SYNTHETIC-2026',true,true);raise exception 'FAIL single name accepted';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 update public.users set full_name='Synthetic Applicant' where id=auth.uid();
end;$$;
select public.complete_onboarding('student_tutor','','Synthetic University','SYNTHETIC-2026',true,true);
select public.save_tutor_name('Synthetic','Applicant');
reset role;
update public.users set full_name='Only' where id='00000000-0000-4000-8000-000000002012';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002013","role":"authenticated"}',true);
do $$begin
 begin perform public.approve_account('00000000-0000-4000-8000-000000002012','student_tutor');raise exception 'FAIL incomplete pending name approved';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002012","role":"authenticated"}',true);
select public.save_tutor_name('Synthetic','Applicant');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002013","role":"authenticated"}',true);
-- Recover a missing exact linked profile, reject, and permit a corrected submission.
reset role;
delete from public.tutor_profiles where user_id='00000000-0000-4000-8000-000000002012';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002012","role":"authenticated"}',true);
do $$begin
 begin perform public.review_pending_tutor(auth.uid(),'recover_profile','Synthetic recovery',(select updated_at from public.users where id='00000000-0000-4000-8000-000000002012'));raise exception 'FAIL self recovery';exception when insufficient_privilege then null;end;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002013","role":"authenticated"}',true);
do $$declare r jsonb;begin
 begin perform public.review_pending_tutor('00000000-0000-4000-8000-000000002012','recover_profile','Synthetic stale recovery','2000-01-01T00:00:00Z');raise exception 'FAIL stale decision';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 r:=public.review_pending_tutor('00000000-0000-4000-8000-000000002012','recover_profile','Synthetic recovery',(select updated_at from public.users where id='00000000-0000-4000-8000-000000002012'));
 if r->>'outcome'<>'profile_recovered' or r->>'profile_id' is null then raise exception 'FAIL recovery';end if;
 if exists(select 1 from public.tutor_profiles where user_id='00000000-0000-4000-8000-000000002012' and is_verified) then raise exception 'FAIL recovery granted approval';end if;
 begin perform public.review_pending_tutor('00000000-0000-4000-8000-000000002012','reject','x',(select updated_at from public.users where id='00000000-0000-4000-8000-000000002012'));raise exception 'FAIL blank reason';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
 r:=public.review_pending_tutor('00000000-0000-4000-8000-000000002012','reject','Synthetic correction requested',(select updated_at from public.users where id='00000000-0000-4000-8000-000000002012'));
 if r->>'outcome'<>'rejected' or r->>'notification_id' is null then raise exception 'FAIL rejection notification';end if;
end;$$;
reset role;
do $$begin
 if (select count(*) from smartbridge_private.tutor_application_decisions where user_id='00000000-0000-4000-8000-000000002012')<>2 then raise exception 'FAIL durable decisions';end if;
 if not exists(select 1 from public.users where id='00000000-0000-4000-8000-000000002012' and role='user' and not onboarding_complete) then raise exception 'FAIL persisted rejection';end if;
end;$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002012","role":"authenticated"}',true);
select public.complete_onboarding('student_tutor','','Corrected Synthetic University','SYNTHETIC-CORRECTED',true,true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002013","role":"authenticated"}',true);
select public.approve_account('00000000-0000-4000-8000-000000002012','student_tutor');
do $$begin
 begin perform public.review_pending_tutor('00000000-0000-4000-8000-000000002012','reject','Synthetic cannot reject approved',(select updated_at from public.users where id='00000000-0000-4000-8000-000000002012'));raise exception 'FAIL approved rejection';exception when raise_exception then if sqlerrm like 'FAIL%' then raise;end if;end;
end;$$;
select public.approve_account('00000000-0000-4000-8000-000000002012','student_tutor');
do $$begin
 if (select count(*) from public.tutor_profiles where user_id='00000000-0000-4000-8000-000000002012')<>1 then raise exception 'Profile missing or duplicated';end if;
 if not exists(select 1 from public.users where id='00000000-0000-4000-8000-000000002012' and is_verified) then raise exception 'Approval flags inconsistent';end if;
end;$$;
reset role;
update public.tutor_profiles set subjects=array['Mathematics'],bio='I teach mathematics.',avatar_url='https://example.invalid/tutor.jpg',hourly_rate=100 where user_id='00000000-0000-4000-8000-000000002012';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002011","role":"authenticated"}',true);
select public.complete_onboarding('student','','','',true,false);
do $$declare booking jsonb;begin
 begin perform public.approve_account('00000000-0000-4000-8000-000000002014','student_tutor');raise exception 'Learner approval bypass';exception when raise_exception then if sqlerrm='Learner approval bypass' then raise;end if;end;
 begin perform public.accept_legal_document('terms_student','1.1-draft',repeat('a',64));raise exception 'Draft accepted';exception when raise_exception then if sqlerrm='Draft accepted' then raise;end if;end;
 booking:=to_jsonb(public.create_booking((select id from public.tutor_directory where user_id='00000000-0000-4000-8000-000000002012'),'Mathematics','2099-12-01','10:00',1,'Testing',gen_random_uuid()));
 perform set_config('smartbridge.test_booking',booking->>'id',true);
 begin update public.tutor_bookings set status='cancelled' where id=(booking->>'id')::uuid;raise exception 'Cancellation notice bypass';exception when raise_exception then if sqlerrm='Cancellation notice bypass' then raise;end if;end;
 begin perform public.cancel_booking((booking->>'id')::uuid,'short');raise exception 'Short notice accepted';exception when raise_exception then if sqlerrm='Short notice accepted' then raise;end if;end;
end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
update public.tutor_bookings set payment_status='paid',amount_paid=100 where id=current_setting('smartbridge.test_booking')::uuid;
update public.legal_documents set is_published=true where doc_key='terms_student';
select set_config('smartbridge.test_doc_hash',(select document_sha256 from public.legal_documents where doc_key='terms_student'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002011","role":"authenticated"}',true);
do $$declare cancelled jsonb; receipt uuid;begin
 cancelled:=public.cancel_booking(current_setting('smartbridge.test_booking')::uuid,'I am cancelling this booking so you can rearrange your day.');
 if cancelled->>'refund_eligibility'<>'full_booking_refund' or (cancelled->>'refundable_amount')::numeric<>100 then raise exception 'Paid refund eligibility wrong';end if;
 if cancelled->>'payment_status'<>'paid' then raise exception 'Cancellation falsely settled payment';end if;
 perform public.cancel_booking(current_setting('smartbridge.test_booking')::uuid,'Repeated cancellation request');
 receipt:=public.accept_legal_document('terms_student','1.1-draft',current_setting('smartbridge.test_doc_hash'));
 if public.accept_legal_document('terms_student','1.1-draft',current_setting('smartbridge.test_doc_hash'))<>receipt then raise exception 'Acceptance duplicated';end if;
 begin perform public.accept_legal_document('terms_student','wrong-version',current_setting('smartbridge.test_doc_hash'));raise exception 'Stale legal version accepted';exception when raise_exception then if sqlerrm='Stale legal version accepted' then raise;end if;end;
 if exists(select 1 from public.action_notifications where recipient_id='00000000-0000-4000-8000-000000002012') then raise exception 'Other recipient leaked';end if;
end;$$;
reset role;select set_config('request.jwt.claims','{}',true);
do $$begin
 if (select count(*) from smartbridge_private.notification_outbox where event_key like 'approval:00000000-0000-4000-8000-000000002012:%')<>1 then raise exception 'Approval email duplicated';end if;
 if (select count(*) from public.action_notifications where booking_id=current_setting('smartbridge.test_booking')::uuid and kind='booking-cancelled')<>2 then raise exception 'Cancellation notices missing or duplicated';end if;
end;$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002014","role":"authenticated"}',true);
select public.complete_onboarding('student','','','',true,false);
do $$begin
 if exists(select 1 from public.legal_acceptances) then raise exception 'Legal receipt privacy failed';end if;
 if has_table_privilege('authenticated','smartbridge_private.notification_outbox','SELECT') then raise exception 'Browser outbox privilege';end if;
 begin perform public.cancel_booking(current_setting('smartbridge.test_booking')::uuid,'I am not the owner of this booking.');raise exception 'Other account cancelled';exception when raise_exception then if sqlerrm='Other account cancelled' then raise;end if;end;
end;$$;
reset role;
-- Exact deadline, late notice and tutor cancellation use the transaction's fixed clock.
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002011","role":"authenticated"}',true);
set local role authenticated;
do $$declare b jsonb; slot text;begin
 foreach slot in array array['11:00','13:00','15:00'] loop
  b:=to_jsonb(public.create_booking((select id from public.tutor_directory where user_id='00000000-0000-4000-8000-000000002012'),'Mathematics','2099-12-01',slot,1,'Boundary test',gen_random_uuid()));
  perform set_config('smartbridge.boundary_'||split_part(slot,':',1),b->>'id',true);
 end loop;
end;$$;
reset role;
select set_config('smartbridge.cancel_booking','true',true);
update public.tutor_bookings set payment_status='paid',amount_paid=100,
 date=((now()+interval '24 hours') at time zone 'Africa/Johannesburg')::date,
 time=to_char((now()+interval '24 hours') at time zone 'Africa/Johannesburg','HH24:MI:SS.US')
 where id=current_setting('smartbridge.boundary_11')::uuid;
update public.tutor_bookings set payment_status='paid',amount_paid=80,
 date=((now()+interval '23 hours') at time zone 'Africa/Johannesburg')::date,
 time=to_char((now()+interval '23 hours') at time zone 'Africa/Johannesburg','HH24:MI:SS.US')
 where id in (current_setting('smartbridge.boundary_13')::uuid,current_setting('smartbridge.boundary_15')::uuid);
select set_config('smartbridge.cancel_booking','false',true);
set local role authenticated;
do $$declare b jsonb;begin
 b:=public.cancel_booking(current_setting('smartbridge.boundary_11')::uuid,'Exactly 24 hours before the session; please adjust your day.');
 if b->>'refund_eligibility'<>'full_booking_refund' or (b->>'refundable_amount')::numeric<>100 then raise exception 'Exact 24-hour boundary denied';end if;
 b:=public.cancel_booking(current_setting('smartbridge.boundary_13')::uuid,'Late notice; please review my cancellation circumstances.');
 if b->>'refund_eligibility'<>'manual_statutory_review' or (b->>'refundable_amount')::numeric<>0 then raise exception 'Late notice incorrectly auto-refunded';end if;
end;$$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000002012","role":"authenticated"}',true);
do $$declare b jsonb;begin
 b:=public.cancel_booking(current_setting('smartbridge.boundary_15')::uuid,'As the tutor I cannot provide this booked session.');
 if b->>'refund_eligibility'<>'full_booking_refund' or (b->>'refundable_amount')::numeric<>80 then raise exception 'Tutor cancellation failed to preserve collected amount';end if;
end;$$;
reset role;
