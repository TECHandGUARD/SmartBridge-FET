-- Test-only exact function definitions from the already deployed 20261223214109 migration.
-- This fixture mirrors only the three session-check functions, not the broader RLS release.
create function smartbridge_private.verified_admin_session()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'aal','')='aal2' and exists (
  select 1 from auth.sessions s join auth.mfa_factors f on f.id=s.factor_id and f.user_id=s.user_id
  where s.id=case when coalesce(auth.jwt()->>'session_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                  then (auth.jwt()->>'session_id')::uuid else null end
    and s.user_id=auth.uid() and s.aal::text='aal2' and f.status::text='verified'
    and (s.not_after is null or s.not_after>now())
 );
$$;
revoke all on function smartbridge_private.verified_admin_session() from public,anon,authenticated,service_role;
create or replace function smartbridge_private.is_admin(user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select smartbridge_private.admin_role_matches($1)
 and (not smartbridge_private.admin_step_up_required() or smartbridge_private.verified_admin_session());
$$;
create or replace function public.admin_assurance_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.admin_role_matches(auth.uid()) then
  raise exception 'Active administrator required' using errcode='42501';
 end if;
 return jsonb_build_object('required',smartbridge_private.admin_step_up_required(),
 'verified',smartbridge_private.verified_admin_session());
end $$;
