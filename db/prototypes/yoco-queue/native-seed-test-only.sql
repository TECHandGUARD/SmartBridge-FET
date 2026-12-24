-- Unique loopback-only disposable database fixture. These are not real transactions.
begin;
create temporary table fixture_yoco_refs as select i,gen_random_uuid() as booking,gen_random_uuid() as payment,gen_random_uuid() as request from generate_series(1,187) i;
insert into public.tutor_bookings(id,student_id,tutor_id,student_email,tutor_email,subject,date,time,amount,amount_paid,status,payment_status,payment_mode,payout_status,booking_reference,refund_eligibility,refundable_amount)
select booking,'LEARNER_UUID','TUTOR_UUID','LEARNER_EMAIL','TUTOR_EMAIL','Mathematics',current_date+i,'10:00',100,100,'cancelled','paid','live','pending','SYNTHETIC-NATIVE-'||i,'full_booking_refund',100 from fixture_yoco_refs;
insert into public.payment_orders(id,user_id,product,amount_cents,currency,mode,status,booking_id,provider,payment_id)
select payment,'LEARNER_UUID','booking',10000,'ZAR','live','paid',booking,'yoco','synthetic-native-'||i from fixture_yoco_refs;
insert into smartbridge_private.yoco_money_requests(id,booking_id,order_id,request_kind,requested_by,client_request_id,amount_cents,reason,status,requested_at)
select request,booking,payment,'refund','LEARNER_UUID',gen_random_uuid(),10000,'Synthetic native fixture only',case when i<=62 then 'pending' else 'approved' end,case when i<=62 then now()-interval '3 days' else now()-interval '1 day' end from fixture_yoco_refs;
update public.payment_orders set mode='test' where id=(select payment from fixture_yoco_refs where i=1);
update public.payment_orders set refund_status='refunded' where id=(select payment from fixture_yoco_refs where i=187);
commit;
