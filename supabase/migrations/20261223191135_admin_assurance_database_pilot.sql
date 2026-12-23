-- Isolated database assurance pilot. Default off; activation requires separate reviewed
-- owner recovery and full authorization inventory, including server endpoints.
create table smartbridge_private.admin_assurance_control (
 singleton boolean primary key default true check(singleton),
 required boolean not null default false
);
alter table smartbridge_private.admin_assurance_control enable row level security;
revoke all on smartbridge_private.admin_assurance_control from public, anon, authenticated, service_role;
insert into smartbridge_private.admin_assurance_control(singleton,required) values(true,false);

create function smartbridge_private.admin_role_matches(user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and auth.uid()=$1 and exists(
  select 1 from public.users u where u.id=$1 and u.is_active=true
  and (u.is_super_admin=true or u.role='admin'));
$$;
create function smartbridge_private.admin_step_up_required()
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select c.required from smartbridge_private.admin_assurance_control c where c.singleton),true);
$$;
revoke all on function smartbridge_private.admin_role_matches(uuid),smartbridge_private.admin_step_up_required() from public,anon,authenticated,service_role;

create or replace function smartbridge_private.is_admin(user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select smartbridge_private.admin_role_matches($1)
 and (not smartbridge_private.admin_step_up_required() or coalesce(auth.jwt()->>'aal','')='aal2');
$$;

-- An administrator must not fall back to an old delegated staff assignment.
-- Ordinary assigned staff keep their existing scoped permissions in this pilot.
create or replace function smartbridge_private.has_staff_permission(permission_name text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and case
 when smartbridge_private.admin_role_matches(auth.uid()) then smartbridge_private.is_admin(auth.uid())
 else exists (
  select 1 from public.staff_accounts s join public.users u on u.id=s.user_id
  where s.user_id=auth.uid() and s.enabled and u.is_active and permission_name=any(s.permissions))
 end;
$$;

-- Enrollment and verification must remain reachable from a password-only admin session.
-- This read-only status cannot grant privileges or change the requirement.
create function public.admin_assurance_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.admin_role_matches(auth.uid()) then
  raise exception 'Active administrator required' using errcode='42501';
 end if;
 return jsonb_build_object('required',smartbridge_private.admin_step_up_required(),
  'verified',coalesce(auth.jwt()->>'aal','')='aal2');
end $$;
revoke all on function public.admin_assurance_status() from public,anon,authenticated;
grant execute on function public.admin_assurance_status() to authenticated;

-- Align these direct administrative writes with the central role and assurance gate.
create or replace function smartbridge_private.set_payment_gateway(provider_key text,is_enabled boolean,chosen_mode text,display_priority integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare previous public.payment_gateway_settings; changed public.payment_gateway_settings;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator authorization required';end if;
 if provider_key not in ('yoco','paystack') or is_enabled is null or chosen_mode not in ('test','live') or display_priority not between 0 and 100 then raise exception 'Invalid gateway settings'; end if;
 select * into previous from public.payment_gateway_settings where provider=provider_key for update;
 if not found then raise exception 'Gateway unavailable'; end if;
 update public.payment_gateway_settings set enabled=is_enabled,mode=chosen_mode,priority=display_priority,updated_at=now(),updated_by=auth.uid() where provider=provider_key returning * into changed;
 insert into smartbridge_private.payment_gateway_audit(actor_id,provider,before_settings,after_settings) values(auth.uid(),provider_key,to_jsonb(previous),to_jsonb(changed));
 return true;
end;$$;

create or replace function smartbridge_private.set_subscription_price(product_key text,new_amount_cents integer,expected_revision integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare previous public.subscription_prices; changed public.subscription_prices;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator authorization required';end if;
 if new_amount_cents is null or new_amount_cents not between 100 and 2147483647 then raise exception 'Price must be at least R1';end if;
 select * into previous from public.subscription_prices where product=product_key for update;
 if not found then raise exception 'Unknown plan';end if;
 if expected_revision is null or previous.revision<>expected_revision then raise exception 'Another administrator changed this price. Reload before saving.';end if;
 if previous.amount_cents=new_amount_cents then return to_jsonb(previous);end if;
 update public.subscription_prices set amount_cents=new_amount_cents,revision=revision+1,updated_at=now() where product=product_key returning * into changed;
 insert into smartbridge_private.subscription_price_audit(actor_id,product,old_amount_cents,new_amount_cents) values(auth.uid(),product_key,previous.amount_cents,new_amount_cents);
 return to_jsonb(changed);
end;$$;

