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
