-- Approved product MODEL, disposable implementation prototype only; NOT production DDL.
-- Usernames shared across signed-in Forum and Study Rooms. Existing room membership unchanged.
create table smartbridge_private.community_identity(
 user_id uuid primary key references public.users(id) on delete cascade,
 moderation_ref uuid not null unique default gen_random_uuid(),
 username text unique,
 created_at timestamptz not null default now(),
 last_claim_at timestamptz
);
create table smartbridge_private.community_reserved_username(
 username text primary key,
 holder_id uuid references public.users(id) on delete set null,
 reserved_at timestamptz not null default now(),
 retired_at timestamptz
);
create table smartbridge_private.community_username_attempts(
 user_id uuid primary key references public.users(id) on delete cascade,
 window_start timestamptz not null,
 attempts integer not null check(attempts>=0)
);
alter table smartbridge_private.community_identity enable row level security;
alter table smartbridge_private.community_reserved_username enable row level security;
alter table smartbridge_private.community_username_attempts enable row level security;
revoke all on smartbridge_private.community_identity,smartbridge_private.community_reserved_username,smartbridge_private.community_username_attempts from public,anon,authenticated,service_role;

create function smartbridge_private.community_username_valid(p_username text) returns boolean
language sql immutable set search_path='' as $$
 select p_username is not null and p_username ~ '^[a-z][a-z0-9_]{2,23}$'
 and p_username !~ '__|_$' and length(regexp_replace(p_username,'[^0-9]','','g'))<=4 and p_username !~ '^mod(_|[0-9])'
 -- Conservative reserved role/brand check after folding obvious ASCII substitutions.
 -- Official role badges must be rendered by the server separately; no text check solves every impersonation.
 and translate(replace(p_username,'_',''),'013457','oieast') !~ '(admin|moderator|staff|support|smartbridge|techguard|official|system|owner)'
 and translate(replace(p_username,'_',''),'013457','oieast')<>'mod';
$$;
revoke all on function smartbridge_private.community_username_valid(text) from public,anon,authenticated,service_role;

create function smartbridge_private.community_identity_actor_allowed(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and actor=auth.uid() and exists(
 select 1 from public.users u where u.id=actor and u.is_active is true and
 case when smartbridge_private.admin_role_matches(actor) then smartbridge_private.is_admin(actor)
 else u.onboarding_complete is true and (u.role in ('student','parent') or
 (u.role in ('tutor','sace_tutor','student_tutor') and exists(select 1 from public.tutor_profiles t where t.user_id=u.id and t.is_verified is true and coalesce(t.is_active,true)))) end
 );
$$;
revoke all on function smartbridge_private.community_identity_actor_allowed(uuid) from public,anon,authenticated,service_role;

create function smartbridge_private.community_username_for(actor uuid) returns text
language sql stable security definer set search_path='' as $$
 -- Internal projection helper, never a member-facing arbitrary account lookup.
 select i.username from smartbridge_private.community_identity i where i.user_id=actor;
$$;
revoke all on function smartbridge_private.community_username_for(uuid) from public,anon,authenticated,service_role;

create function smartbridge_private.my_community_username_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();i smartbridge_private.community_identity;
begin
 if not smartbridge_private.community_identity_actor_allowed(actor) then raise exception 'Community identity unavailable' using errcode='42501';end if;
 select * into i from smartbridge_private.community_identity r where r.user_id=actor;
 return jsonb_build_object('username',i.username,'can_change_after',case when i.last_claim_at is not null then i.last_claim_at+interval '30 days' else null end);
end;$$;
revoke all on function smartbridge_private.my_community_username_v1() from public,anon,authenticated;
grant execute on function smartbridge_private.my_community_username_v1() to authenticated;
create function public.my_community_username_v1() returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.my_community_username_v1()$$;
revoke all on function public.my_community_username_v1() from public,anon,authenticated;
grant execute on function public.my_community_username_v1() to authenticated;

create function smartbridge_private.claim_community_username_v1(p_username text,p_expected_current text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();desired text;current_identity smartbridge_private.community_identity;attempt_count integer;owned uuid;
begin
 if not smartbridge_private.community_identity_actor_allowed(actor) then raise exception 'Community identity unavailable' using errcode='42501';end if;
 if p_username is null or length(p_username)>24 or p_username !~ '^[A-Za-z][A-Za-z0-9_]{2,23}$' then return jsonb_build_object('ok',false,'reason','invalid_username');end if;
 desired:=lower(p_username collate "C");
 if not smartbridge_private.community_username_valid(desired) then return jsonb_build_object('ok',false,'reason','invalid_username');end if;
 -- Account-scoped lock makes parallel requests safe and rate-limits guesses across handles.
 perform pg_advisory_xact_lock(hashtextextended('community-username:'||actor::text,0));
 select * into current_identity from smartbridge_private.community_identity i where i.user_id=actor for update;
 -- Matching current username is a safe idempotent acknowledgement, even after a lost reply.
 if current_identity.username=desired then return jsonb_build_object('ok',true,'username',desired,'duplicate',true);end if;
 if current_identity.username is distinct from p_expected_current then return jsonb_build_object('ok',false,'reason','stale_profile');end if;
 if current_identity.last_claim_at is not null and current_identity.last_claim_at+interval '30 days'>now() then return jsonb_build_object('ok',false,'reason','rename_cooldown');end if;
 insert into smartbridge_private.community_username_attempts(user_id,window_start,attempts) values(actor,date_trunc('minute',now()),1)
 on conflict(user_id) do update set attempts=case when community_username_attempts.window_start=excluded.window_start then community_username_attempts.attempts+1 else 1 end,window_start=excluded.window_start
 returning attempts into attempt_count;
 if attempt_count>12 then return jsonb_build_object('ok',false,'reason','try_later');end if;
 -- Unique normalized claim is atomic across accounts. Retired/removed usernames are not reassigned in this draft.
 insert into smartbridge_private.community_reserved_username(username,holder_id) values(desired,actor) on conflict(username) do nothing returning holder_id into owned;
 if owned is distinct from actor then return jsonb_build_object('ok',false,'reason','unavailable');end if;
 if current_identity.username is not null then update smartbridge_private.community_reserved_username r set retired_at=now() where r.username=current_identity.username and r.holder_id=actor and r.retired_at is null;end if;
 insert into smartbridge_private.community_identity(user_id,username,last_claim_at) values(actor,desired,now())
 on conflict(user_id) do update set username=excluded.username,last_claim_at=excluded.last_claim_at;
 return jsonb_build_object('ok',true,'username',desired,'duplicate',false);
end;$$;
revoke all on function smartbridge_private.claim_community_username_v1(text,text) from public,anon,authenticated;
grant execute on function smartbridge_private.claim_community_username_v1(text,text) to authenticated;
create function public.claim_community_username_v1(p_username text,p_expected_current text default null) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.claim_community_username_v1($1,$2)$$;
revoke all on function public.claim_community_username_v1(text,text) from public,anon,authenticated;
grant execute on function public.claim_community_username_v1(text,text) to authenticated;

