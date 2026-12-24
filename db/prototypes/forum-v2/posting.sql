-- Additive draft to experiment with server-derived member names and immediate posting.
-- Requires the projection/reporting prototype first. No production migration.
create table smartbridge_private.forum_suspensions(user_id uuid primary key references public.users(id) on delete cascade,suspended_by uuid references public.users(id) on delete set null,reason text not null check(length(reason) between 10 and 500),suspended_at timestamptz not null default now());
alter table smartbridge_private.forum_suspensions enable row level security;
revoke all on smartbridge_private.forum_suspensions from public,anon,authenticated,service_role;
create or replace function smartbridge_private.forum_member_allowed(actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and actor=auth.uid() and exists(select 1 from public.users u where u.id=actor and u.is_active is true and
  case when smartbridge_private.admin_role_matches(actor) then smartbridge_private.is_admin(actor)
  else u.onboarding_complete is true and (u.role in ('student','parent') or
   (u.role in ('tutor','sace_tutor','student_tutor') and exists(select 1 from public.tutor_profiles t where t.user_id=u.id and t.is_verified is true and t.is_active is true))) end)
 and not exists(select 1 from smartbridge_private.forum_suspensions s where s.user_id=actor);
$$;
revoke all on function smartbridge_private.forum_member_allowed(uuid) from public,anon,authenticated;
create function smartbridge_private.forum_body_allowed(value text,max_chars integer) returns boolean language sql immutable set search_path='' as $$
 -- Specific contact patterns only; institutional application URLs and normal long numbers are not rejected arbitrarily.
 select value is not null and length(btrim(value)) between 1 and max_chars
 and value !~* '[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}'
 and value !~ '(\+27|\m0)[[:space:]().-]*[1-9][0-9]([[:space:]().-]*[0-9]){7}\M';
$$;
revoke all on function smartbridge_private.forum_body_allowed(text,integer) from public,anon,authenticated;
create or replace function smartbridge_private.forum_member_name(actor uuid) returns text
language sql stable security definer set search_path='' as $$
 select coalesce(smartbridge_private.community_username_for(actor),'Community member');
$$;
revoke all on function smartbridge_private.forum_member_name(uuid) from public,anon,authenticated;

alter table public.forum_posts add column client_request_id uuid;
create unique index forum_post_member_request_v2 on public.forum_posts(author_id,client_request_id);
create function smartbridge_private.forum_create_v2(p_title text,p_body text,p_category text,p_university text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users;posted public.forum_posts;name text;
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_request is null or not coalesce(smartbridge_private.forum_body_allowed(p_title,120),false) or not coalesce(smartbridge_private.forum_body_allowed(p_body,5000),false) or p_category is null or p_category not in ('University Questions','NBT Prep','Course Choices','Bursaries','General') or length(coalesce(p_university,''))>80 then raise exception 'Use a valid category and keep private contact details out of your post';end if;
 select * into actor from public.users u where u.id=auth.uid();name:=smartbridge_private.forum_member_name(actor.id);
 if name='Community member' then raise exception 'A community username is required before posting';end if;
 perform pg_advisory_xact_lock(hashtextextended('forum-post:'||actor.id::text,0));
 select * into posted from public.forum_posts p where p.author_id=actor.id and p.client_request_id=p_request;
 if found then if posted.title<>btrim(p_title) or posted.body<>btrim(p_body) or posted.category<>p_category or posted.university_tag is distinct from nullif(btrim(coalesce(p_university,'')),'') then raise exception 'Request reference already used';end if;return jsonb_build_object('id',posted.id,'duplicate',true);end if;
 if (select count(*) from public.forum_posts p where p.author_id=actor.id and p.created_at>now()-interval '1 minute')>=3 then raise exception 'Please wait before starting another discussion';end if;
 insert into public.forum_posts(title,body,author_email,author_name,author_id,category,university_tag,client_request_id,is_removed,is_hidden) values(btrim(p_title),btrim(p_body),actor.email,name,actor.id,p_category,nullif(btrim(coalesce(p_university,'')),''),p_request,false,false) returning * into posted;
 return jsonb_build_object('id',posted.id,'duplicate',false);
end;$$;
revoke all on function smartbridge_private.forum_create_v2(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function smartbridge_private.forum_create_v2(text,text,text,text,uuid) to authenticated;
create function public.forum_create_v2(p_title text,p_body text,p_category text,p_university text,p_request uuid) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.forum_create_v2($1,$2,$3,$4,$5)$$;
revoke all on function public.forum_create_v2(text,text,text,text,uuid) from public,anon,authenticated;grant execute on function public.forum_create_v2(text,text,text,text,uuid) to authenticated;

create function smartbridge_private.forum_replies_v2(p_post uuid,p_limit integer default 100) returns table(id uuid,body text,author_name text,created_at timestamptz,is_best_answer boolean,likes bigint,viewer_liked boolean,is_mine boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'Invalid reply page';end if;
 return query select c.id,c.body,smartbridge_private.forum_member_name(c.author_id),c.created_at,coalesce(c.is_best_answer,false),coalesce(c.likes,0)::bigint,coalesce((select u.email=any(c.liked_by) from public.users u where u.id=auth.uid()),false),coalesce(c.author_id=auth.uid(),false)
 from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where p.id=p_post and p.is_removed is false and p.is_hidden is not true and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and smartbridge_private.forum_named_author(c.author_id) order by c.created_at,c.id limit p_limit;
end;$$;
revoke all on function smartbridge_private.forum_replies_v2(uuid,integer) from public,anon,authenticated;grant execute on function smartbridge_private.forum_replies_v2(uuid,integer) to authenticated;
create function public.forum_replies_v2(p_post uuid,p_limit integer default 100) returns table(id uuid,body text,author_name text,created_at timestamptz,is_best_answer boolean,likes bigint,viewer_liked boolean,is_mine boolean) language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_replies_v2($1,$2)$$;
revoke all on function public.forum_replies_v2(uuid,integer) from public,anon,authenticated;grant execute on function public.forum_replies_v2(uuid,integer) to authenticated;

create function smartbridge_private.forum_reply_v2(p_post uuid,p_body text,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor public.users;prior public.forum_comments;posted public.forum_comments;name text;
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_request is null or not coalesce(smartbridge_private.forum_body_allowed(p_body,5000),false) then raise exception 'Keep private contact information out of your reply';end if;
 select * into actor from public.users u where u.id=auth.uid();name:=smartbridge_private.forum_member_name(actor.id);if name='Community member' then raise exception 'A community username is required before posting';end if;
 perform pg_advisory_xact_lock(hashtextextended('forum-reply:'||actor.id::text,0));
 select * into prior from public.forum_comments c where c.author_id=actor.id and c.client_request_id=p_request;
 if found then if prior.post_id<>p_post::text or prior.body<>btrim(p_body) then raise exception 'Request reference already used';end if;return jsonb_build_object('id',prior.id,'duplicate',true);end if;
 perform 1 from public.forum_posts p where p.id=p_post and p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and p.is_locked is not true for update;if not found then raise exception 'Discussion unavailable or locked';end if;
 if (select count(*) from public.forum_comments c where c.author_id=actor.id and c.created_at>now()-interval '1 minute')>=10 then raise exception 'Please wait before posting more replies';end if;
 insert into public.forum_comments(post_id,body,author_id,author_email,author_name,client_request_id,is_removed,is_hidden,is_flagged,is_best_answer,likes,liked_by) values(p_post::text,btrim(p_body),actor.id,actor.email,name,p_request,false,false,false,false,0,'{}') returning * into posted;
 update public.forum_posts p set comment_count=(select count(*)::int from public.forum_comments c where c.post_id=p.id::text and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id)) where p.id=p_post;
 return jsonb_build_object('id',posted.id,'duplicate',false);
end;$$;
revoke all on function smartbridge_private.forum_reply_v2(uuid,text,uuid) from public,anon,authenticated;grant execute on function smartbridge_private.forum_reply_v2(uuid,text,uuid) to authenticated;
create function public.forum_reply_v2(p_post uuid,p_body text,p_request uuid) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.forum_reply_v2($1,$2,$3)$$;
revoke all on function public.forum_reply_v2(uuid,text,uuid) from public,anon,authenticated;grant execute on function public.forum_reply_v2(uuid,text,uuid) to authenticated;

create table smartbridge_private.forum_suspension_audit(id uuid primary key default gen_random_uuid(),user_id uuid references public.users(id) on delete set null,reviewer_id uuid references public.users(id) on delete set null,report_id uuid not null references smartbridge_private.forum_item_reports(id),action text not null check(action in ('suspend','restore')),reason text not null check(length(reason) between 10 and 500),acted_at timestamptz not null default now());
alter table smartbridge_private.forum_suspension_audit enable row level security;
revoke all on smartbridge_private.forum_suspension_audit from public,anon,authenticated,service_role;
create function smartbridge_private.forum_membership_action_v2(p_report uuid,p_action text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare r smartbridge_private.forum_item_reports;target public.users;changed integer;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 if p_action is null or p_action not in ('suspend','restore') or length(trim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Review action and reason required';end if;
 select * into r from smartbridge_private.forum_item_reports x where x.id=p_report and x.status='removed';
 if r.id is null then raise exception 'A reviewed, removed item is required';end if;
 select * into target from public.users u where u.id=r.target_author_id for update;
 if target.id is null or target.id=auth.uid() or target.role='admin' or target.is_super_admin is true then raise exception 'Account unavailable for forum moderation';end if;
 if p_action='suspend' then insert into smartbridge_private.forum_suspensions(user_id,suspended_by,reason) values(target.id,auth.uid(),trim(p_reason)) on conflict(user_id) do nothing;
 else delete from smartbridge_private.forum_suspensions where user_id=target.id;end if;
 get diagnostics changed=row_count;
 if changed=1 then insert into smartbridge_private.forum_suspension_audit(user_id,reviewer_id,report_id,action,reason) values(target.id,auth.uid(),r.id,p_action,trim(p_reason));end if;
 return changed=1;
end;$$;
revoke all on function smartbridge_private.forum_membership_action_v2(uuid,text,text) from public,anon,authenticated;grant execute on function smartbridge_private.forum_membership_action_v2(uuid,text,text) to authenticated;
create function public.forum_membership_action_v2(p_report uuid,p_action text,p_reason text) returns boolean language sql security invoker set search_path='' as $$select smartbridge_private.forum_membership_action_v2($1,$2,$3)$$;
revoke all on function public.forum_membership_action_v2(uuid,text,text) from public,anon,authenticated;grant execute on function public.forum_membership_action_v2(uuid,text,text) to authenticated;

-- Idempotent desired-state reaction. Legacy email arrays remain inaccessible after a later raw-table cutover.
-- Existing unverified legacy counters need reconciliation; no user identity arrays leave this API.
create function smartbridge_private.forum_set_like_v2(p_kind text,p_id uuid,p_liked boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_email text; prior text[]; revised text[];
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('post','reply') or p_id is null or p_liked is null then raise exception 'Invalid reaction';end if;
 select u.email into actor_email from public.users u where u.id=auth.uid();if actor_email is null then raise exception 'Account unavailable';end if;
 if p_kind='post' then select p.liked_by into prior from public.forum_posts p where p.id=p_id and p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) for update;
 else select c.liked_by into prior from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where c.id=p_id and c.is_removed is not true and c.is_hidden is not true and p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id) and smartbridge_private.forum_named_author(p.author_id) for update of c;end if;
 if not found then raise exception 'Discussion unavailable';end if;
 select coalesce(array_agg(distinct val order by val),'{}'::text[]) into revised from unnest(array_remove(coalesce(prior,'{}'::text[]),actor_email)) val where val is not null;
 if p_liked then revised:=array_append(revised,actor_email);end if;
 if p_kind='post' then update public.forum_posts p set liked_by=revised,likes=cardinality(revised) where p.id=p_id;
 else update public.forum_comments c set liked_by=revised,likes=cardinality(revised) where c.id=p_id;end if;
 return jsonb_build_object('liked',p_liked,'likes',cardinality(revised));
end;$$;
revoke all on function smartbridge_private.forum_set_like_v2(text,uuid,boolean) from public,anon,authenticated;grant execute on function smartbridge_private.forum_set_like_v2(text,uuid,boolean) to authenticated;
create function public.forum_set_like_v2(p_kind text,p_id uuid,p_liked boolean) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.forum_set_like_v2($1,$2,$3)$$;
revoke all on function public.forum_set_like_v2(text,uuid,boolean) from public,anon,authenticated;grant execute on function public.forum_set_like_v2(text,uuid,boolean) to authenticated;

-- Direct item actions retain owner control and moderator review without writable raw flags.
create table smartbridge_private.forum_item_action_audit(id uuid primary key default gen_random_uuid(),actor_id uuid references public.users(id) on delete set null,kind text not null check(kind in ('post','reply')),item_id uuid not null,action text not null,reason text not null,created_at timestamptz not null default now());
alter table smartbridge_private.forum_item_action_audit enable row level security;
revoke all on smartbridge_private.forum_item_action_audit from public,anon,authenticated,service_role;
create function smartbridge_private.forum_item_action_v2(p_kind text,p_id uuid,p_action text,p_reason text default '') returns boolean
language plpgsql security definer set search_path='' as $$
declare owner_id uuid;parent_id uuid;moderator boolean;
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('post','reply') or p_id is null or p_action is null or p_action not in ('remove','pin','unpin','best_answer') or length(coalesce(p_reason,''))>500 then raise exception 'Invalid action';end if;
 moderator:=smartbridge_private.is_admin(auth.uid());
 if p_kind='post' then select p.author_id,p.id into owner_id,parent_id from public.forum_posts p where p.id=p_id and p.is_removed is false for update;
 else
  select p.id into parent_id from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where c.id=p_id and c.is_removed is not true and p.is_removed is false;
  if parent_id is not null then perform 1 from public.forum_posts p where p.id=parent_id and p.is_removed is false for update;
   if found then select c.author_id into owner_id from public.forum_comments c where c.id=p_id and c.post_id=parent_id::text and c.is_removed is not true for update;end if;
  end if;
 end if;
 if owner_id is null then raise exception 'Item unavailable';end if;
 -- Owners/moderators can remove their own historical content; no hidden or unlinked item may be pinned/selected as an answer.
 if p_action<>'remove' and (not smartbridge_private.forum_named_author(owner_id)
  or not exists(select 1 from public.forum_posts p where p.id=parent_id and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id))
  or (p_kind='reply' and not exists(select 1 from public.forum_comments c where c.id=p_id and c.is_hidden is not true))) then raise exception 'Item unavailable';end if;
 if p_action='remove' then
  if owner_id<>auth.uid() and not moderator then raise exception 'Owner or moderator required' using errcode='42501';end if;
  if owner_id<>auth.uid() and length(trim(coalesce(p_reason,'')))<10 then raise exception 'Moderation reason required';end if;
  if p_kind='post' then update public.forum_posts p set is_removed=true where p.id=p_id;
  else update public.forum_comments c set is_removed=true where c.id=p_id;update public.forum_posts p set comment_count=(select count(*)::int from public.forum_comments c where c.post_id=p.id::text and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id)),is_solved=case when p.solved_comment_id=p_id then false else p.is_solved end,solved_comment_id=case when p.solved_comment_id=p_id then null else p.solved_comment_id end where p.id=parent_id;end if;
 elsif p_action in ('pin','unpin') then
  if p_kind<>'post' or not moderator then raise exception 'Moderator required' using errcode='42501';end if;
  update public.forum_posts p set is_pinned=p_action='pin' where p.id=p_id;
 else
  if p_kind<>'reply' then raise exception 'A reply is required';end if;
  if not moderator and not exists(select 1 from public.forum_posts p where p.id=parent_id and p.author_id=auth.uid()) then raise exception 'Discussion author or moderator required' using errcode='42501';end if;
  perform 1 from public.forum_posts p where p.id=parent_id for update;
  update public.forum_comments c set is_best_answer=c.id=p_id where c.post_id=parent_id::text and c.is_removed is not true;
  update public.forum_posts p set is_solved=true,solved_comment_id=p_id where p.id=parent_id;
 end if;
 insert into smartbridge_private.forum_item_action_audit(actor_id,kind,item_id,action,reason) values(auth.uid(),p_kind,p_id,p_action,trim(coalesce(p_reason,'')));return true;
end;$$;
revoke all on function smartbridge_private.forum_item_action_v2(text,uuid,text,text) from public,anon,authenticated;grant execute on function smartbridge_private.forum_item_action_v2(text,uuid,text,text) to authenticated;
create function public.forum_item_action_v2(p_kind text,p_id uuid,p_action text,p_reason text default '') returns boolean language sql security invoker set search_path='' as $$select smartbridge_private.forum_item_action_v2($1,$2,$3,$4)$$;
revoke all on function public.forum_item_action_v2(text,uuid,text,text) from public,anon,authenticated;grant execute on function public.forum_item_action_v2(text,uuid,text,text) to authenticated;

-- Restore is discoverable after navigation/reload. Only authorized moderators see the exact account reference.
create function smartbridge_private.forum_suspended_members_v2() returns table(report_id uuid,target_account_ref uuid,target_username text,reason text,suspended_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return query select a.report_id,i.moderation_ref,i.username,s.reason,s.suspended_at
 from smartbridge_private.forum_suspensions s left join smartbridge_private.community_identity i on i.user_id=s.user_id join lateral (select h.report_id from smartbridge_private.forum_suspension_audit h where h.user_id=s.user_id and h.action='suspend' order by h.acted_at desc,h.id desc limit 1) a on true
 order by s.suspended_at desc,s.user_id limit 100;
end;$$;
revoke all on function smartbridge_private.forum_suspended_members_v2() from public,anon,authenticated;grant execute on function smartbridge_private.forum_suspended_members_v2() to authenticated;
create function public.forum_suspended_members_v2() returns table(report_id uuid,target_account_ref uuid,target_username text,reason text,suspended_at timestamptz) language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_suspended_members_v2()$$;
revoke all on function public.forum_suspended_members_v2() from public,anon,authenticated;grant execute on function public.forum_suspended_members_v2() to authenticated;

-- Preserve historical flags for operations reviewers during the coordinated cutover.
create function smartbridge_private.forum_legacy_flags_v2() returns table(id uuid,kind text,title text,body text,username text,account_ref uuid,category text,flag_reason text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 return query select x.* from (
  select p.id,'post'::text as kind,p.title,p.body,smartbridge_private.community_username_for(p.author_id),i.moderation_ref,p.category,p.flag_reason,p.created_at from public.forum_posts p left join smartbridge_private.community_identity i on i.user_id=p.author_id where p.is_flagged is true and p.is_removed is not true
  union all select c.id,'reply'::text,p.title,c.body,smartbridge_private.community_username_for(c.author_id),i.moderation_ref,p.category,c.flag_reason,c.created_at from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id left join smartbridge_private.community_identity i on i.user_id=c.author_id where c.is_flagged is true and c.is_removed is not true
 ) x order by x.created_at desc,x.id limit 100;
end;$$;
revoke all on function smartbridge_private.forum_legacy_flags_v2() from public,anon,authenticated;grant execute on function smartbridge_private.forum_legacy_flags_v2() to authenticated;
create function public.forum_legacy_flags_v2() returns table(id uuid,kind text,title text,body text,username text,account_ref uuid,category text,flag_reason text,created_at timestamptz) language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_legacy_flags_v2()$$;
revoke all on function public.forum_legacy_flags_v2() from public,anon,authenticated;grant execute on function public.forum_legacy_flags_v2() to authenticated;
create function smartbridge_private.forum_resolve_legacy_flag_v2(p_kind text,p_id uuid,p_decision text,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare parent_id uuid;is_flagged_now boolean;changed integer;
begin
 if not smartbridge_private.is_admin(auth.uid()) then raise exception 'Administrator required' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('post','reply') or p_id is null or p_decision is null or p_decision not in ('remove','dismiss') or length(trim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Decision and reason required';end if;
 if p_kind='post' then select p.is_flagged,p.id into is_flagged_now,parent_id from public.forum_posts p where p.id=p_id and p.is_removed is not true for update;
 else select p.id into parent_id from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where c.id=p_id and c.is_removed is not true;
  if parent_id is not null then perform 1 from public.forum_posts p where p.id=parent_id for update;if found then select c.is_flagged into is_flagged_now from public.forum_comments c where c.id=p_id and c.post_id=parent_id::text and c.is_removed is not true for update;end if;end if;
 end if;
 if is_flagged_now is not true then raise exception 'Flag unavailable or already reviewed';end if;
 if p_decision='remove' then perform smartbridge_private.forum_item_action_v2(p_kind,p_id,'remove',trim(p_reason));return true;end if;
 if p_kind='post' then update public.forum_posts p set is_flagged=false where p.id=p_id;else update public.forum_comments c set is_flagged=false where c.id=p_id;end if;
 get diagnostics changed=row_count;if changed<>1 then raise exception 'Flag changed; review required';end if;
 insert into smartbridge_private.forum_item_action_audit(actor_id,kind,item_id,action,reason) values(auth.uid(),p_kind,p_id,'dismiss_legacy_flag',trim(p_reason));return true;
end;$$;
revoke all on function smartbridge_private.forum_resolve_legacy_flag_v2(text,uuid,text,text) from public,anon,authenticated;grant execute on function smartbridge_private.forum_resolve_legacy_flag_v2(text,uuid,text,text) to authenticated;
create function public.forum_resolve_legacy_flag_v2(p_kind text,p_id uuid,p_decision text,p_reason text) returns boolean language sql security invoker set search_path='' as $$select smartbridge_private.forum_resolve_legacy_flag_v2($1,$2,$3,$4)$$;
revoke all on function public.forum_resolve_legacy_flag_v2(text,uuid,text,text) from public,anon,authenticated;grant execute on function public.forum_resolve_legacy_flag_v2(text,uuid,text,text) to authenticated;
