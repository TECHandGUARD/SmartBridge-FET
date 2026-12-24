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
-- Candidate index is separate and test-only; production build and lock strategy needs review.
create index yoco_money_request_page_candidate on smartbridge_private.yoco_money_requests(status,requested_at,id);
