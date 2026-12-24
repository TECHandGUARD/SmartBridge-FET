-- TEST ONLY local synthetic orders, decisions and receipts; no real provider/transfer.
create temporary table fixture_queue_refs as select i,gen_random_uuid() as booking,gen_random_uuid() as payment,gen_random_uuid() as request from generate_series(1,187) i;
insert into public.tutor_bookings(id,student_id,tutor_id,student_email,tutor_email,subject,date,time,amount,amount_paid,status,payment_status,payment_mode,payout_status,booking_reference,refund_eligibility,refundable_amount,tutor_net,platform_fee,payout_reference)
select booking,'LEARNER_UUID','TUTOR_UUID','LEARNER_EMAIL','TUTOR_EMAIL','Mathematics',current_date+i,'10:00',100,100,case when i in (67,68,69,70) then 'completed' else 'cancelled' end,'paid','live',case when i in (68,69,70) then 'paid' else 'pending' end,'FIXTURE-'||i,'full_booking_refund',100,70,30,case when i=69 then 'SYNTHETIC-NOT-A-TRANSFER' when i=70 then 'SYNTHETIC-REFERENCE-MISMATCH' else null end from fixture_queue_refs;
insert into public.payment_orders(id,user_id,product,amount_cents,currency,mode,status,booking_id,provider,payment_id)
select payment,'LEARNER_UUID','booking',10000,'ZAR','live','paid',booking,'yoco','synthetic-'||i from fixture_queue_refs;
insert into smartbridge_private.yoco_money_requests(id,booking_id,order_id,request_kind,requested_by,client_request_id,amount_cents,reason,status,requested_at)
select request,booking,payment,case when i in(67,68,69,70) then 'payout' else 'refund' end,'LEARNER_UUID',gen_random_uuid(),case when i in(67,68,69,70) then 7000 else 10000 end,'Synthetic fixture only',case when i<=62 then 'pending' else 'approved' end,case when i<=62 then now()-interval '3 days' else now()-interval '1 day' end from fixture_queue_refs;
update public.payment_orders set mode='test' where id=(select payment from fixture_queue_refs where i=1);
update public.payment_orders set refund_status='refunded',refund_id='SYNTHETIC-PROVIDER-REFUND' where id=(select payment from fixture_queue_refs where i=187);

insert into smartbridge_private.yoco_money_request_decisions(request_id,decided_by,decision,reason,amount_cents)
select request,'REVIEWER_UUID','approved','Synthetic decision review',case when i=64 then 9999 when i in(67,68,69,70) then 7000 else 10000 end from fixture_queue_refs where i in(63,64,66,67,68,69,70,186,187);
insert into smartbridge_private.yoco_payout_execution_receipts(request_id,booking_id,order_id,recorded_by,amount_cents,bank_reference) select request,booking,payment,'REVIEWER_UUID',7000,case when i=69 then 'SYNTHETIC-NOT-A-TRANSFER' else 'SYNTHETIC-DIFFERENT-REFERENCE' end from fixture_queue_refs where i in (69,70);
update public.payment_orders set refund_status='refunded' where id=(select payment from fixture_queue_refs where i=186);
update public.payment_orders set mode='test' where id=(select payment from fixture_queue_refs where i=66);
