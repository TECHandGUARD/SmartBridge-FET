-- Test-only actual forum report adapter, later Study Room adapter uses its own report membership/target checks.
create table smartbridge_private.community_identity_reveal_events(
 id uuid primary key default gen_random_uuid(),
 scope text not null check(scope in ('forum','study')),
 case_id uuid not null,
 reviewer_id uuid references public.users(id) on delete set null,
 target_id uuid references public.users(id) on delete set null,
 purpose text not null check(purpose in ('safeguarding','formal_complaint','security_incident','legal_request')),
 justification text not null check(length(justification) between 10 and 250),
 revealed_at timestamptz not null default now()
);
alter table smartbridge_private.community_identity_reveal_events enable row level security;
revoke all on smartbridge_private.community_identity_reveal_events from public,anon,authenticated,service_role;
create function smartbridge_private.reveal_forum_report_identity_v1(p_report uuid,p_purpose text,p_justification text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=auth.uid();r smartbridge_private.forum_item_reports;target public.users;
begin
 if not smartbridge_private.admin_role_matches(reviewer) or not smartbridge_private.verified_admin_session() then raise exception 'Verified full administrator required' using errcode='42501';end if;
 if p_purpose is null or p_purpose not in ('safeguarding','formal_complaint','security_incident','legal_request') or length(trim(coalesce(p_justification,''))) not between 10 and 250 then raise exception 'Recorded review purpose required';end if;
 select * into r from smartbridge_private.forum_item_reports x where x.id=p_report;
 if r.id is null or r.target_author_id is null then raise exception 'Report identity unavailable' using errcode='42501';end if;
 select * into target from public.users u where u.id=r.target_author_id;
 if target.id is null then raise exception 'Report identity unavailable' using errcode='42501';end if;
 insert into smartbridge_private.community_identity_reveal_events(scope,case_id,reviewer_id,target_id,purpose,justification) values('forum',r.id,reviewer,target.id,p_purpose,trim(p_justification));
 return jsonb_build_object('account_id',target.id,'full_name',target.full_name,'email',target.email);
end;$$;
revoke all on function smartbridge_private.reveal_forum_report_identity_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function smartbridge_private.reveal_forum_report_identity_v1(uuid,text,text) to authenticated;
create function public.reveal_forum_report_identity_v1(p_report uuid,p_purpose text,p_justification text) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.reveal_forum_report_identity_v1($1,$2,$3)$$;
revoke all on function public.reveal_forum_report_identity_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reveal_forum_report_identity_v1(uuid,text,text) to authenticated;
