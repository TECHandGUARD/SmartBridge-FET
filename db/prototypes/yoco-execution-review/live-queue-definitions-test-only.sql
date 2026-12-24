-- Exact existing production queue/decision/table definitions, mirrored for disposable tests only.
-- No existing payment/refund/payout execution function replacement included. NEVER a production migration.
set local lock_timeout='2s'; set local statement_timeout='30s';
do $$begin if (select count(*) from smartbridge_private.admin_assurance_control where required=false)<>1 then raise exception 'Global MFA control changed'; end if; end$$;
-- PRIVATE STANDALONE RELEASE CANDIDATE: do not apply to production without review.
create function smartbridge_private.require_yoco_finance_mfa() returns void language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.admin_role_matches(auth.uid()) or not smartbridge_private.verified_admin_session()
 then raise exception 'Verified administrator authenticator required for finance' using errcode='42501';end if;
end;$$;
revoke all on function smartbridge_private.require_yoco_finance_mfa() from public,anon,authenticated,service_role;

create function smartbridge_private.yoco_payable_booking(booking_key uuid)
returns table(booking_id uuid,order_id uuid,tutor_id uuid,net_cents bigint) language plpgsql security definer set search_path='' as $$
declare b public.tutor_bookings;o public.payment_orders;
begin
 select * into b from public.tutor_bookings where id=booking_key for update;
 select p.* into o from public.payment_orders p where p.booking_id=booking_key for update;
 if b.id is null or o.id is null or b.tutor_id is null or b.status is distinct from 'completed' or b.payment_status is distinct from 'paid' or b.payment_mode is distinct from 'live' or b.payout_status is distinct from 'pending'
 or o.provider<>'yoco' or o.mode<>'live' or o.status<>'paid' or o.refund_status<>'none' or o.currency<>'ZAR' or o.payment_id is null
 or b.amount_paid is null or b.amount is distinct from b.amount_paid or b.amount_paid*100<>o.amount_cents or b.tutor_net is null or b.tutor_net<=0 or b.tutor_net*100<>trunc(b.tutor_net*100)
 or b.platform_fee is null or b.platform_fee<0 or b.tutor_net+b.platform_fee<>b.amount_paid then
 raise exception 'Booking not eligible for payout review' using errcode='22023';end if;
 return query select b.id,o.id,b.tutor_id,(b.tutor_net*100)::bigint;
end$$;
revoke all on function smartbridge_private.yoco_payable_booking(uuid) from public,anon,authenticated,service_role;

-- PRIVATE TEST CANDIDATE; no provider calls or bank transfers occur in these functions.
-- Yoco only. Paystack behavior excluded.
create table smartbridge_private.yoco_money_requests (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.tutor_bookings(id),
 order_id uuid not null references public.payment_orders(id),
 request_kind text not null check(request_kind in ('refund','payout')),
 requested_by uuid not null references public.users(id),
 client_request_id uuid not null,
 amount_cents bigint not null check(amount_cents>0),
 reason text not null check(length(reason) between 10 and 500),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 requested_at timestamptz not null default now(),
 unique(requested_by,client_request_id)
);
-- Competing refund and payout requests cannot both be active for the same booking.
create unique index yoco_money_one_active_booking on smartbridge_private.yoco_money_requests(booking_id) where status in ('pending','approved');
create index yoco_money_requests_admin_queue on smartbridge_private.yoco_money_requests(status,requested_at desc);
create table smartbridge_private.yoco_money_request_decisions(
 request_id uuid primary key references smartbridge_private.yoco_money_requests(id),
 decided_by uuid not null references public.users(id),
 decision text not null check(decision in ('approved','rejected')),
 reason text not null check(length(reason) between 10 and 500),
 amount_cents bigint not null check(amount_cents>0),
 decided_at timestamptz not null default now()
);
alter table smartbridge_private.yoco_money_requests enable row level security;
alter table smartbridge_private.yoco_money_request_decisions enable row level security;
revoke all on smartbridge_private.yoco_money_requests,smartbridge_private.yoco_money_request_decisions from public,anon,authenticated,service_role;

create function smartbridge_private.yoco_booking_request_access(booking public.tutor_bookings,kind text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and smartbridge_private.active_account() and
 case when kind='payout' then booking.tutor_id=auth.uid()
 when kind='refund' then auth.uid() in (booking.student_id,booking.tutor_id) or smartbridge_private.has_parent_link(booking.student_id)
 else false end;
$$;
revoke all on function smartbridge_private.yoco_booking_request_access(public.tutor_bookings,text) from public,anon,authenticated,service_role;

create function public.request_yoco_money_movement(booking_key uuid,kind text,request_key uuid,request_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.tutor_bookings;o public.payment_orders;prior smartbridge_private.yoco_money_requests;amt bigint;rid uuid; clean text;
begin
 if kind not in ('refund','payout') or request_key is null or length(trim(coalesce(request_reason,''))) not between 10 and 500
 then raise exception 'Please select a valid request and enter a short reason' using errcode='22023'; end if;
 clean:=trim(request_reason);
 -- Lock both source records to serialize competing requests. Access checks use actual account identity.
 select * into b from public.tutor_bookings where id=$1 for update;
 if b.id is null or not coalesce(smartbridge_private.yoco_booking_request_access(b,kind),false)
 then raise exception 'Booking access denied' using errcode='42501';end if;
 select * into o from public.payment_orders where booking_id=b.id and provider='yoco' for update;
 if o.id is null or o.mode<>'live' or o.status<>'paid' or o.currency<>'ZAR' or b.payment_status is distinct from 'paid'
 then raise exception 'Verified live Yoco booking payment required' using errcode='22023';end if;
 select * into prior from smartbridge_private.yoco_money_requests r where r.requested_by=auth.uid() and r.client_request_id=request_key;
 if prior.id is not null then
  if prior.booking_id=$1 and prior.request_kind=kind and prior.reason=clean then
   return jsonb_build_object('request_id',prior.id,'status',prior.status,'duplicate',true);
  end if;
  raise exception 'Conflicting request reference' using errcode='22023';
 end if;
 select * into prior from smartbridge_private.yoco_money_requests r where r.booking_id=b.id and r.status in ('pending','approved');
 if prior.id is not null then
   -- Other authorized parties see only a neutral pending state, never request identity/reason or the admin route.
   if prior.requested_by=auth.uid() and prior.request_kind=kind then return jsonb_build_object('request_id',prior.id,'status',prior.status,'amount_cents',prior.amount_cents,'duplicate',true);end if;
   return jsonb_build_object('status','request_under_review','duplicate',true);
 end if;
 if o.refund_status<>'none' or b.payout_status='paid'
 then raise exception 'The payment requires manual finance review' using errcode='22023';end if;
 if kind='payout' then
  select net_cents into amt from smartbridge_private.yoco_payable_booking(b.id);
 else
  -- Request for review is not cancellation, refund eligibility or approval.
  amt:=o.amount_cents;
 end if;
 insert into smartbridge_private.yoco_money_requests(booking_id,order_id,request_kind,requested_by,client_request_id,amount_cents,reason)
 values(b.id,o.id,kind,auth.uid(),request_key,amt,clean) returning id into rid;
 return jsonb_build_object('request_id',rid,'status','pending','amount_cents',amt,'duplicate',false);
end;$$;
revoke all on function public.request_yoco_money_movement(uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.request_yoco_money_movement(uuid,text,uuid,text) to authenticated;

-- Batch status endpoint for booking surfaces. Never exposes other requester details or alert routing.
create function public.yoco_money_request_statuses(booking_keys uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare b public.tutor_bookings;o public.payment_orders;r smartbridge_private.yoco_money_requests;ownr smartbridge_private.yoco_money_requests; out jsonb:='{}';
begin
 if not smartbridge_private.active_account() or coalesce(cardinality(booking_keys),0)>200 then raise exception 'Booking status access denied' using errcode='42501';end if;
 for b in select x.* from public.tutor_bookings x where x.id=any(booking_keys) loop
   if not coalesce(smartbridge_private.yoco_booking_request_access(b,'refund'),false) then continue;end if;
   select * into o from public.payment_orders p where p.booking_id=b.id and p.provider='yoco';
   if o.id is null or o.mode<>'live' then continue;end if;
   select * into r from smartbridge_private.yoco_money_requests x where x.booking_id=b.id and x.status in ('pending','approved');
   select * into ownr from smartbridge_private.yoco_money_requests x where x.booking_id=b.id and x.requested_by=auth.uid() order by x.requested_at desc limit 1;
   out:=out||jsonb_build_object(b.id::text,jsonb_build_object(
      'can_request_refund',r.id is null and o.status='paid' and o.refund_status='none' and b.payment_status='paid' and b.payout_status<>'paid',
      'can_request_payout',r.id is null and o.status='paid' and o.refund_status='none' and b.payment_status='paid' and b.payout_status='pending' and b.status='completed' and b.tutor_net>0 and b.tutor_net*100=trunc(b.tutor_net*100) and coalesce(smartbridge_private.yoco_booking_request_access(b,'payout'),false),
      'refund_amount_cents',case when o.status='paid' then o.amount_cents else null end,
      'payout_amount_cents',case when coalesce(smartbridge_private.yoco_booking_request_access(b,'payout'),false) and b.tutor_net>0 and b.tutor_net*100=trunc(b.tutor_net*100) then (b.tutor_net*100)::bigint else null end,
      'status',case when r.id is not null and r.requested_by<>auth.uid() then 'request_under_review' when r.id is not null then r.status when ownr.id is not null then ownr.status else null end,
      'kind',case when r.requested_by=auth.uid() then r.request_kind when r.id is null and ownr.id is not null then ownr.request_kind else null end
   ));
 end loop;
 return out;
end;$$;
revoke all on function public.yoco_money_request_statuses(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.yoco_money_request_statuses(uuid[]) to authenticated;

-- Aggregate-only alert is visible to a signed-in active administrator before MFA.
-- Request details, financial records and decisions still require current factor verification.
create function public.yoco_admin_money_pending_count() returns integer language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.admin_role_matches(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return (select count(*)::integer from smartbridge_private.yoco_money_requests q where q.status='pending');
end;$$;
revoke all on function public.yoco_admin_money_pending_count() from public,anon,authenticated,service_role;
grant execute on function public.yoco_admin_money_pending_count() to authenticated;

-- Private admin inbox. Poll on authenticated admin surface for new requests.
create function public.yoco_admin_money_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; pending bigint;
begin
 perform smartbridge_private.require_yoco_finance_mfa();
 select count(*) into pending from smartbridge_private.yoco_money_requests q where q.status='pending';
 select coalesce(jsonb_agg(to_jsonb(x) order by x.requested_at desc),'[]'::jsonb) into items from (
 select q.id,q.booking_id,q.request_kind,q.amount_cents,q.reason,q.status,q.requested_at,b.booking_reference,b.status as booking_status,b.refund_eligibility,b.payout_status,o.refund_status
 from smartbridge_private.yoco_money_requests q join public.tutor_bookings b on b.id=q.booking_id join public.payment_orders o on o.id=q.order_id
 where q.status='pending' or (q.status='approved' and ((q.request_kind='refund' and o.refund_status<>'refunded') or (q.request_kind='payout' and b.payout_status<>'paid')))
 order by q.requested_at desc limit 100)x;
 return jsonb_build_object('pending_count',pending,'requests',items);
end;$$;
revoke all on function public.yoco_admin_money_queue() from public,anon,authenticated,service_role;
grant execute on function public.yoco_admin_money_queue() to authenticated;

create function public.decide_yoco_money_request(request_key uuid,decision text,decision_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r smartbridge_private.yoco_money_requests;b public.tutor_bookings;o public.payment_orders;amt bigint;
begin
 perform smartbridge_private.require_yoco_finance_mfa();
 if decision not in ('approved','rejected') or length(trim(coalesce(decision_reason,''))) not between 10 and 500
 then raise exception 'A decision and short reason are required' using errcode='22023';end if;
 -- Lock sources in the same order as submission, then re-lock the request.
 select * into r from smartbridge_private.yoco_money_requests q where q.id=$1;
 if r.id is null then raise exception 'Request unavailable' using errcode='22023';end if;
 select * into b from public.tutor_bookings where id=r.booking_id for update;
 select * into o from public.payment_orders where id=r.order_id for update;
 select * into r from smartbridge_private.yoco_money_requests q where q.id=$1 for update;
 if r.status<>'pending' then raise exception 'Request already decided' using errcode='22023';end if;
 if r.requested_by=auth.uid() then raise exception 'You cannot approve your own request' using errcode='42501';end if;
 if decision='approved' then
   if o.provider<>'yoco' or o.mode<>'live' or o.status<>'paid' or o.refund_status<>'none' or b.payout_status='paid'
   then raise exception 'Payment changed; review needed' using errcode='22023';end if;
   if r.request_kind='payout' then
      select net_cents into amt from smartbridge_private.yoco_payable_booking(b.id);
   else
      -- Approve only the existing full booking refund policy. Other claims stay for manual review.
      if b.status is distinct from 'cancelled' or b.refund_eligibility is distinct from 'full_booking_refund' or b.payment_status is distinct from 'paid' or b.amount_paid*100 is distinct from o.amount_cents::numeric or b.refundable_amount*100 is distinct from o.amount_cents::numeric
      then raise exception 'Cancel the booking and establish refund eligibility before approval' using errcode='22023';end if;
      amt:=o.amount_cents;
   end if;
   if amt is distinct from r.amount_cents then raise exception 'Requested amount changed; review needed' using errcode='22023';end if;
 end if;
 insert into smartbridge_private.yoco_money_request_decisions(request_id,decided_by,decision,reason,amount_cents)
 values(r.id,auth.uid(),$2,trim($3),r.amount_cents);
 update smartbridge_private.yoco_money_requests set status=$2 where id=r.id;
 return jsonb_build_object('request_id',r.id,'status',decision,'money_sent',false);
end;$$;
revoke all on function public.decide_yoco_money_request(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.decide_yoco_money_request(uuid,text,text) to authenticated;

-- A completed manual transfer record is append-only and tied to a particular approved request.
-- One transfer per booking in this first workflow; batch transfers require the separate allocation design.
create table smartbridge_private.yoco_payout_execution_receipts(
 request_id uuid primary key references smartbridge_private.yoco_money_requests(id),
 booking_id uuid not null unique references public.tutor_bookings(id),
 order_id uuid not null unique references public.payment_orders(id),
 recorded_by uuid not null references public.users(id),
 amount_cents bigint not null check(amount_cents>0),
 bank_reference text not null check(length(bank_reference) between 5 and 200),
 recorded_at timestamptz not null default now()
);
create unique index yoco_payout_bank_reference_once on smartbridge_private.yoco_payout_execution_receipts(lower(trim(bank_reference)));
alter table smartbridge_private.yoco_payout_execution_receipts enable row level security;
revoke all on smartbridge_private.yoco_payout_execution_receipts from public,anon,authenticated,service_role;

