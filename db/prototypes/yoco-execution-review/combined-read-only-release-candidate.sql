-- REVIEW CANDIDATE ONLY. Apply only in a separately authorised transaction.
-- Additive read-only Yoco queue function; no index build or money/record action.
set local lock_timeout='2s';
set local statement_timeout='30s';
do $guard$begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','smartbridge_private') and p.proname='yoco_admin_money_page_v1') then raise exception 'Yoco queue page function conflict; stop';end if;
 if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.yoco_admin_money_queue()')) is distinct from '65f6b91fbfd0640fff7e30e4ba799bed' or
    (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('smartbridge_private.require_yoco_finance_mfa()')) is distinct from 'a1f624c41cacc09c118deaba402d674a'
 then raise exception 'Existing queue or verified finance gate changed; stop';end if;
 if not coalesce((select relrowsecurity from pg_class where oid=to_regclass('smartbridge_private.yoco_money_requests')),false)
 or to_regclass('smartbridge_private.yoco_money_requests_admin_queue') is null then raise exception 'Existing queue RLS or index changed; stop';end if;
 if (select count(*) from smartbridge_private.admin_assurance_control where required=false)<>1 then raise exception 'Global MFA setting changed; stop';end if;
 if exists(with expected(s,t,c,typ) as(values
 ('smartbridge_private','yoco_money_requests','id','uuid'),('smartbridge_private','yoco_money_requests','booking_id','uuid'),('smartbridge_private','yoco_money_requests','order_id','uuid'),('smartbridge_private','yoco_money_requests','request_kind','text'),('smartbridge_private','yoco_money_requests','amount_cents','bigint'),('smartbridge_private','yoco_money_requests','reason','text'),('smartbridge_private','yoco_money_requests','status','text'),('smartbridge_private','yoco_money_requests','requested_at','timestamp with time zone'),
 ('public','tutor_bookings','id','uuid'),('public','tutor_bookings','booking_reference','text'),('public','tutor_bookings','status','text'),('public','tutor_bookings','refund_eligibility','text'),('public','tutor_bookings','payout_status','text'),
 ('public','payment_orders','id','uuid'),('public','payment_orders','booking_id','uuid'),('public','payment_orders','refund_status','text'),('public','payment_orders','provider','text'),('public','payment_orders','mode','text'))
 select 1 from expected e left join pg_namespace n on n.nspname=e.s left join pg_class c on c.relnamespace=n.oid and c.relname=e.t left join pg_attribute a on a.attrelid=c.oid and a.attname=e.c and a.attnum>0 and not a.attisdropped where format_type(a.atttypid,a.atttypmod) is distinct from e.typ)
 then raise exception 'Yoco queue catalog changed; stop';end if;
end;$guard$;
-- Extra guard for the separate execution-reference review API, and no writes or index build.
do $review_guard$begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','smartbridge_private') and p.proname='yoco_execution_review_page_v1') then raise exception 'Yoco execution review function conflict; stop';end if;
 if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.decide_yoco_money_request(uuid,text,text)')) is distinct from '46da8cb267ebb44c8344fabf7482a92a' then raise exception 'Existing Yoco decision function changed; stop';end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='smartbridge_private' and c.relname in ('yoco_money_requests','yoco_money_request_decisions','yoco_payout_execution_receipts') and c.relrowsecurity
     and not has_table_privilege('anon',c.oid,'SELECT') and not has_table_privilege('authenticated',c.oid,'SELECT') and not has_table_privilege('service_role',c.oid,'SELECT'))<>3 then raise exception 'Private finance table RLS or ACL changed; stop';end if;
 if not exists(select 1 from pg_constraint where conrelid=to_regclass('smartbridge_private.yoco_money_request_decisions') and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (request_id)')
 or not exists(select 1 from pg_constraint where conrelid=to_regclass('smartbridge_private.yoco_payout_execution_receipts') and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (request_id)')
 or not exists(select 1 from pg_constraint where conrelid=to_regclass('smartbridge_private.yoco_payout_execution_receipts') and contype='u' and pg_get_constraintdef(oid)='UNIQUE (booking_id)')
 or not exists(select 1 from pg_constraint where conrelid=to_regclass('smartbridge_private.yoco_payout_execution_receipts') and contype='u' and pg_get_constraintdef(oid)='UNIQUE (order_id)') then raise exception 'Yoco execution evidence uniqueness changed; stop';end if;
 if exists(with expected(s,t,c,typ) as(values
 ('smartbridge_private','yoco_money_requests','requested_by','uuid'),
 ('smartbridge_private','yoco_money_request_decisions','request_id','uuid'),('smartbridge_private','yoco_money_request_decisions','decision','text'),('smartbridge_private','yoco_money_request_decisions','amount_cents','bigint'),('smartbridge_private','yoco_money_request_decisions','decided_by','uuid'),('smartbridge_private','yoco_money_request_decisions','decided_at','timestamp with time zone'),
 ('smartbridge_private','yoco_payout_execution_receipts','request_id','uuid'),('smartbridge_private','yoco_payout_execution_receipts','booking_id','uuid'),('smartbridge_private','yoco_payout_execution_receipts','order_id','uuid'),('smartbridge_private','yoco_payout_execution_receipts','amount_cents','bigint'),('smartbridge_private','yoco_payout_execution_receipts','bank_reference','text'),('smartbridge_private','yoco_payout_execution_receipts','recorded_at','timestamp with time zone'),
 ('public','tutor_bookings','payout_reference','text'),('public','tutor_bookings','currency','text'),('public','tutor_bookings','payment_mode','text'),('public','tutor_bookings','payment_status','text'),('public','tutor_bookings','amount','numeric'),('public','tutor_bookings','amount_paid','numeric'),('public','tutor_bookings','platform_fee','numeric'),('public','tutor_bookings','refundable_amount','numeric'),('public','tutor_bookings','tutor_net','numeric'),
 ('public','payment_orders','amount_cents','integer'),('public','payment_orders','currency','text'),('public','payment_orders','status','text'),('public','payment_orders','payment_id','text'),('public','payment_orders','refund_id','text'))
 select 1 from expected e left join pg_namespace n on n.nspname=e.s left join pg_class c on c.relnamespace=n.oid and c.relname=e.t left join pg_attribute a on a.attrelid=c.oid and a.attname=e.c and a.attnum>0 and not a.attisdropped where format_type(a.atttypid,a.atttypmod) is distinct from e.typ) then raise exception 'Yoco execution evidence catalog changed; stop';end if;
end;$review_guard$;
-- TEST ONLY: bounded oldest-first Yoco read queue, no changes to decision or transfer APIs.
-- The production queue currently caps mixed statuses at 100 most recent requests.
create function smartbridge_private.yoco_admin_money_page_v1(p_view text,p_limit integer default 25,p_after_at timestamptz default null,p_after_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;has_more boolean;pending bigint;
begin
 perform smartbridge_private.require_yoco_finance_mfa();
 if p_view is null or p_view not in ('pending','approved_unsettled') or p_limit is null or p_limit not between 1 and 50 or (p_after_at is null)<>(p_after_id is null)
 then raise exception 'Invalid finance queue page' using errcode='22023';end if;
 select count(*) into pending from smartbridge_private.yoco_money_requests where status='pending';
 with candidates as materialized (
  select q.id,q.booking_id,q.request_kind,q.amount_cents,q.reason,q.status,q.requested_at,b.booking_reference,b.status as booking_status,b.refund_eligibility,b.payout_status,o.refund_status,
   (o.provider is distinct from 'yoco' or o.mode is distinct from 'live' or o.booking_id is distinct from q.booking_id) as source_review_required
  from smartbridge_private.yoco_money_requests q
  join public.tutor_bookings b on b.id=q.booking_id
  join public.payment_orders o on o.id=q.order_id
  where q.status=case p_view when 'pending' then 'pending' else 'approved' end
   and (p_view='pending' or o.provider is distinct from 'yoco' or o.mode is distinct from 'live' or o.booking_id is distinct from q.booking_id or ((q.request_kind='refund' and o.refund_status<>'refunded') or (q.request_kind='payout' and b.payout_status<>'paid')))
   and (p_after_at is null or (q.requested_at,q.id)>(p_after_at,p_after_id))
  order by q.requested_at,q.id limit (p_limit+1)
 ),items as (select * from candidates order by requested_at,id limit p_limit)
 select coalesce((select jsonb_agg(to_jsonb(i) order by i.requested_at,i.id) from items i),'[]'::jsonb),
  (select count(*)>p_limit from candidates) into result,has_more;
 return jsonb_build_object('view',p_view,'pending_count',pending,'requests',result,'has_more',has_more);
end;$$;
revoke all on function smartbridge_private.yoco_admin_money_page_v1(text,integer,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.yoco_admin_money_page_v1(text,integer,timestamptz,uuid) to authenticated;
create function public.yoco_admin_money_page_v1(p_view text,p_limit integer default 25,p_after_at timestamptz default null,p_after_id uuid default null) returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.yoco_admin_money_page_v1($1,$2,$3,$4)$$;
revoke all on function public.yoco_admin_money_page_v1(text,integer,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.yoco_admin_money_page_v1(text,integer,timestamptz,uuid) to authenticated;
-- TEST ONLY: verified-admin, read-only exception page for approved Yoco requests.
-- A status label is not execution evidence. Neither the page nor any state authorizes or executes money.
create function smartbridge_private.yoco_execution_review_page_v1(p_view text,p_limit integer default 25,p_after_at timestamptz default null,p_after_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;more boolean;
begin
 perform smartbridge_private.require_yoco_finance_mfa();
 if p_view is null or p_view not in ('review_required','recorded_evidence') or p_limit is null or p_limit not between 1 and 50
   or (p_after_at is null)<>(p_after_id is null) then raise exception 'Invalid review page' using errcode='22023';end if;
 with evidence as (
  select q.id request_ref,q.booking_id,b.booking_reference,q.request_kind,q.requested_at,q.amount_cents,
   case when d.request_id is null or d.decision is distinct from 'approved' or d.amount_cents is distinct from q.amount_cents
       or d.decided_by is null or d.decided_by=q.requested_by or d.decided_at<q.requested_at then 'approval_evidence_mismatch'
    when o.provider is distinct from 'yoco' or o.booking_id is distinct from q.booking_id or o.mode is distinct from 'live'
      or o.currency is distinct from 'ZAR' or b.currency is distinct from 'ZAR' or o.status is distinct from 'paid' or nullif(trim(o.payment_id),'') is null then 'source_payment_mismatch'
    when q.request_kind='refund' and o.refund_status='refunded' then
      case when nullif(trim(o.refund_id),'') is not null and q.amount_cents=o.amount_cents and b.payout_status is distinct from 'paid'
           and e.request_id is null then 'provider_refund_reference_recorded' else 'execution_evidence_mismatch' end
    when q.request_kind='payout' and b.payout_status='paid' then
      case when e.request_id=q.id and e.booking_id=q.booking_id and e.order_id=q.order_id and e.amount_cents=q.amount_cents
        and nullif(trim(e.bank_reference),'') is not null and trim(e.bank_reference)=trim(b.payout_reference)
        and e.recorded_at>=d.decided_at and o.refund_status='none' then 'transfer_reference_recorded' else 'execution_evidence_mismatch' end
    when e.request_id is not null then 'execution_evidence_mismatch'
    when b.payment_status is distinct from 'paid' or b.payment_mode is distinct from 'live'
      or b.amount_paid*100 is distinct from o.amount_cents::numeric or b.amount is distinct from b.amount_paid then 'source_payment_mismatch'
    when q.request_kind='refund' and (b.status is distinct from 'cancelled' or b.payout_status='paid' or b.refund_eligibility is distinct from 'full_booking_refund'
      or b.refundable_amount*100 is distinct from o.amount_cents::numeric or q.amount_cents is distinct from o.amount_cents) then 'financial_evidence_changed'
    when q.request_kind='refund' and (o.refund_status in ('requested','pending','failed') or nullif(trim(o.refund_id),'') is not null) then 'provider_status_review'
    when q.request_kind='refund' and o.refund_status='none' then 'approved_awaiting_execution'
    when q.request_kind='payout' and b.status='completed' and b.payout_status='pending' and o.refund_status='none'
      and nullif(trim(o.refund_id),'') is null and b.tutor_net>0 and b.tutor_net*100=trunc(b.tutor_net*100)
      and b.platform_fee>=0 and b.tutor_net+b.platform_fee=b.amount_paid and b.tutor_net*100=q.amount_cents then 'approved_awaiting_execution'
    else 'financial_evidence_changed' end as evidence_state
  from smartbridge_private.yoco_money_requests q
  join public.tutor_bookings b on b.id=q.booking_id
  join public.payment_orders o on o.id=q.order_id
  left join smartbridge_private.yoco_money_request_decisions d on d.request_id=q.id
  left join smartbridge_private.yoco_payout_execution_receipts e on e.request_id=q.id
  where q.status='approved' and (p_after_at is null or (q.requested_at,q.id)>(p_after_at,p_after_id))
 ), page as materialized (
  select * from evidence where (p_view='recorded_evidence')=(evidence_state in ('transfer_reference_recorded','provider_refund_reference_recorded'))
  order by requested_at,request_ref limit p_limit+1
 ), items as (
  select request_ref,booking_id,booking_reference,request_kind,requested_at,amount_cents::text as request_amount_cents,
    evidence_state,false as bank_settlement_independently_verified
  from page order by requested_at,request_ref limit p_limit
 )
 select coalesce((select jsonb_agg(to_jsonb(items) order by requested_at,request_ref) from items),'[]'::jsonb),(select count(*)>p_limit from page) into result,more;
 return jsonb_build_object('view',p_view,'requests',result,'has_more',more);
end;$$;
revoke all on function smartbridge_private.yoco_execution_review_page_v1(text,integer,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.yoco_execution_review_page_v1(text,integer,timestamptz,uuid) to authenticated;
create function public.yoco_execution_review_page_v1(p_view text,p_limit integer default 25,p_after_at timestamptz default null,p_after_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.yoco_execution_review_page_v1($1,$2,$3,$4)$$;
revoke all on function public.yoco_execution_review_page_v1(text,integer,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.yoco_execution_review_page_v1(text,integer,timestamptz,uuid) to authenticated;
-- Verify the effective default/explicit grants, not just the written REVOKE statements.
do $post$begin
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','smartbridge_private') and p.proname in ('yoco_admin_money_page_v1','yoco_execution_review_page_v1')
  and has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('service_role',p.oid,'EXECUTE')
  and p.prosecdef=(n.nspname='smartbridge_private') and p.provolatile='s')<>4 then raise exception 'Read API ACL or security posture unexpected; rollback';end if;
 if (select count(*) from smartbridge_private.admin_assurance_control where required=false)<>1 then raise exception 'Unexpected global MFA change; rollback';end if;
end;$post$;
