-- Isolated design, not a migration or deploy instruction. Keep member names and private account identity separate.
-- Existing raw-table access intentionally remains until the coordinated legacy-client cutover.
create function smartbridge_private.forum_member_allowed(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and actor=auth.uid() and exists(select 1 from public.users u where u.id=actor and u.is_active is true and
  case when smartbridge_private.admin_role_matches(actor) then smartbridge_private.is_admin(actor)
  else u.onboarding_complete is true and (u.role in ('student','parent') or
   (u.role in ('tutor','sace_tutor','student_tutor') and exists(select 1 from public.tutor_profiles t where t.user_id=u.id and t.is_verified is true and t.is_active is true))) end);
$$;
revoke all on function smartbridge_private.forum_member_allowed(uuid) from public,anon,authenticated;

create function smartbridge_private.forum_member_name(actor uuid) returns text
language sql stable security definer set search_path='' as $$
 select coalesce((select case when length(btrim(u.full_name)) between 1 and 120 and btrim(u.full_name) !~ '[@]|https?://' then btrim(u.full_name) end from public.users u where u.id=actor),'Community member');
$$;
revoke all on function smartbridge_private.forum_member_name(uuid) from public,anon,authenticated;
-- A contribution without a valid linked display name is unavailable to members.
-- Never substitute stored e-mail or an invented identity, and never delete the legacy record.
create function smartbridge_private.forum_named_author(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select actor is not null and smartbridge_private.forum_member_name(actor)<>'Community member';
$$;
revoke all on function smartbridge_private.forum_named_author(uuid) from public,anon,authenticated;


create function smartbridge_private.forum_list_v2(p_category text default null,p_search text default null,p_limit integer default 40)
returns table(id uuid,title text,body text,category text,university_tag text,author_name text,created_at timestamptz,comment_count bigint,likes bigint,viewer_liked boolean,is_mine boolean,is_pinned boolean,is_answered boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 50 or length(coalesce(p_search,''))>120 then raise exception 'Invalid forum search';end if;
 return query select p.id,p.title,p.body,p.category,p.university_tag,smartbridge_private.forum_member_name(p.author_id),p.created_at,
  (select count(*) from public.forum_comments c where c.post_id=p.id::text and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id)),coalesce(p.likes,0)::bigint,
  coalesce((select u.email=any(p.liked_by) from public.users u where u.id=auth.uid()),false),coalesce(p.author_id=auth.uid(),false),coalesce(p.is_pinned,false),(coalesce(p.is_solved,false) and exists(select 1 from public.forum_comments answer where answer.id=p.solved_comment_id and answer.post_id=p.id::text and answer.is_removed is not true and answer.is_hidden is not true and smartbridge_private.forum_named_author(answer.author_id)))
 from public.forum_posts p where p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and
 (p_category is null or p.category=p_category) and (p_search is null or position(lower(p_search) in lower(p.title||' '||p.body))>0)
 order by coalesce(p.is_pinned,false) desc,p.created_at desc,p.id limit p_limit;
end;$$;
revoke all on function smartbridge_private.forum_list_v2(text,text,integer) from public,anon,authenticated;
grant execute on function smartbridge_private.forum_list_v2(text,text,integer) to authenticated;

create table smartbridge_private.forum_item_reports(
 id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('post','reply')),target_id uuid not null,post_id uuid not null,
 target_author_id uuid references public.users(id) on delete set null,reporter_id uuid references public.users(id) on delete set null,reason text not null check(reason in ('bullying','harassment','privacy','discrimination','spam','unsafe','other')),
 details text not null default '' check(length(details)<=500),status text not null default 'pending' check(status in ('pending','removed','dismissed')),
 created_at timestamptz not null default now(),unique(reporter_id,kind,target_id));
alter table smartbridge_private.forum_item_reports enable row level security;
revoke all on smartbridge_private.forum_item_reports from public,anon,authenticated,service_role;
create table smartbridge_private.forum_report_actions(report_id uuid primary key references smartbridge_private.forum_item_reports(id),reviewer_id uuid references public.users(id) on delete set null,decision text not null check(decision in ('removed','dismissed')),reason text not null check(length(reason) between 10 and 500),decided_at timestamptz not null default now());
alter table smartbridge_private.forum_report_actions enable row level security;
revoke all on smartbridge_private.forum_report_actions from public,anon,authenticated,service_role;

create function smartbridge_private.report_forum_item_v2(p_kind text,p_id uuid,p_reason text,p_details text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; parent_id uuid; report_id uuid;
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('post','reply') or p_id is null or p_reason is null or p_reason not in ('bullying','harassment','privacy','discrimination','spam','unsafe','other') or length(coalesce(p_details,''))>500 then raise exception 'Invalid report';end if;
 if p_kind='post' then select p.author_id,p.id into target,parent_id from public.forum_posts p where p.id=p_id and p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id);
 else select c.author_id,p.id into target,parent_id from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where c.id=p_id and c.is_removed is not true and c.is_hidden is not true and p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and smartbridge_private.forum_named_author(c.author_id);end if;
 if target is null or target=auth.uid() then raise exception 'Report target unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('forum-report:'||auth.uid()::text,0));
 select r.id into report_id from smartbridge_private.forum_item_reports r where r.reporter_id=auth.uid() and r.kind=p_kind and r.target_id=p_id;
 if report_id is not null then return jsonb_build_object('received',true,'duplicate',true);end if;
 if (select count(*) from smartbridge_private.forum_item_reports r where r.reporter_id=auth.uid() and r.created_at>now()-interval '1 minute')>=5 then raise exception 'Please wait before sending more reports';end if;
 insert into smartbridge_private.forum_item_reports(kind,target_id,post_id,target_author_id,reporter_id,reason,details) values(p_kind,p_id,parent_id,target,auth.uid(),p_reason,coalesce(p_details,''));
 return jsonb_build_object('received',true,'duplicate',false);
end;$$;
revoke all on function smartbridge_private.report_forum_item_v2(text,uuid,text,text) from public,anon,authenticated;
grant execute on function smartbridge_private.report_forum_item_v2(text,uuid,text,text) to authenticated;

create function smartbridge_private.forum_moderation_queue_v2() returns table(report_id uuid,kind text,target_id uuid,post_id uuid,target_author_id uuid,target_author_name text,reason text,details text,created_at timestamptz,content text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return query select r.id,r.kind,r.target_id,r.post_id,r.target_author_id,smartbridge_private.forum_member_name(r.target_author_id),r.reason,r.details,r.created_at,
 case when r.kind='post' then p.body else c.body end from smartbridge_private.forum_item_reports r left join public.forum_posts p on p.id=r.target_id and r.kind='post' left join public.forum_comments c on c.id=r.target_id and r.kind='reply' where r.status='pending' order by r.created_at,r.id limit 100;
end;$$;
revoke all on function smartbridge_private.forum_moderation_queue_v2() from public,anon,authenticated;
grant execute on function smartbridge_private.forum_moderation_queue_v2() to authenticated;

create function smartbridge_private.decide_forum_report_v2(p_report uuid,p_decision text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare r smartbridge_private.forum_item_reports; changed integer;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 if p_decision is null or p_decision not in ('removed','dismissed') or length(trim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Decision and reason required';end if;
 select * into r from smartbridge_private.forum_item_reports x where x.id=p_report for update;
 if r.id is null or r.status<>'pending' then raise exception 'Report unavailable';end if;
 if p_decision='removed' then
  -- Lock parent before reply; consistent order with posting and direct item moderation.
  perform 1 from public.forum_posts p where p.id=r.post_id for update;
  if not found then raise exception 'Discussion changed; review required';end if;
  -- Lock and verify exact item/author match; a duplicate display name can never select another account.
  if r.kind='post' then update public.forum_posts p set is_removed=true where p.id=r.target_id and (p.author_id=r.target_author_id or (p.author_id is null and r.target_author_id is null));
  else update public.forum_comments c set is_removed=true where c.id=r.target_id and (c.author_id=r.target_author_id or (c.author_id is null and r.target_author_id is null)) and c.post_id=r.post_id::text;end if;
  get diagnostics changed=row_count;if changed<>1 then raise exception 'Reported item changed; review required';end if;
  if r.kind='reply' then update public.forum_posts p set comment_count=(select count(*) from public.forum_comments c where c.post_id=p.id::text and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id)) where p.id=r.post_id;end if;
 end if;
 insert into smartbridge_private.forum_report_actions(report_id,reviewer_id,decision,reason) values(r.id,auth.uid(),p_decision,trim(p_reason));
 update smartbridge_private.forum_item_reports x set status=p_decision where x.id=r.id;return true;
end;$$;
revoke all on function smartbridge_private.decide_forum_report_v2(uuid,text,text) from public,anon,authenticated;
grant execute on function smartbridge_private.decide_forum_report_v2(uuid,text,text) to authenticated;

-- Public API wrappers are SECURITY INVOKER; private helpers independently bind caller identity.
create function public.forum_list_v2(p_category text default null,p_search text default null,p_limit integer default 40)
returns table(id uuid,title text,body text,category text,university_tag text,author_name text,created_at timestamptz,comment_count bigint,likes bigint,viewer_liked boolean,is_mine boolean,is_pinned boolean,is_answered boolean)
language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_list_v2($1,$2,$3)$$;
create function public.report_forum_item_v2(p_kind text,p_id uuid,p_reason text,p_details text default '') returns jsonb
language sql security invoker set search_path='' as $$select smartbridge_private.report_forum_item_v2($1,$2,$3,$4)$$;
create function public.forum_moderation_queue_v2() returns table(report_id uuid,kind text,target_id uuid,post_id uuid,target_author_id uuid,target_author_name text,reason text,details text,created_at timestamptz,content text)
language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_moderation_queue_v2()$$;
create function public.decide_forum_report_v2(p_report uuid,p_decision text,p_reason text) returns boolean
language sql security invoker set search_path='' as $$select smartbridge_private.decide_forum_report_v2($1,$2,$3)$$;
revoke all on function public.forum_list_v2(text,text,integer),public.report_forum_item_v2(text,uuid,text,text),public.forum_moderation_queue_v2(),public.decide_forum_report_v2(uuid,text,text) from public,anon,authenticated;
grant execute on function public.forum_list_v2(text,text,integer),public.report_forum_item_v2(text,uuid,text,text),public.forum_moderation_queue_v2(),public.decide_forum_report_v2(uuid,text,text) to authenticated;
