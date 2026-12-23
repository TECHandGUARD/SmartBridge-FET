-- Live peer study: publish new posts/replies immediately, with server-enforced participation restrictions.
-- Do not bulk-publish older pending content. Review exact migration before any rollout.
create table smartbridge_private.study_member_suspensions(
 user_id uuid primary key references public.users(id) on delete cascade,
 active boolean not null default true,
 reason text not null check(length(reason) between 1 and 500),
 changed_by uuid references public.users(id) on delete set null,
 changed_at timestamptz not null default now()
);
alter table smartbridge_private.study_member_suspensions enable row level security;
revoke all on smartbridge_private.study_member_suspensions from public,anon,authenticated;
grant all on smartbridge_private.study_member_suspensions to service_role;
create or replace function smartbridge_private.community_account_allowed(actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (($1=(select auth.uid())) or coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'role'='service_role') and exists(select 1 from public.users u where u.id=$1 and u.is_active=true and not exists(select 1 from smartbridge_private.study_member_suspensions s where s.user_id=u.id and s.active) and (u.is_super_admin=true or (u.onboarding_complete=true and (u.role='student' or (u.role in ('tutor','sace_tutor','student_tutor') and exists(select 1 from public.tutor_profiles t where t.user_id=u.id and t.is_verified=true))))));
$$;

-- Room-specific random token rather than a predictable hash of an account identifier.
-- The private lookup is not readable by clients, including ordinary moderators.
create table smartbridge_private.study_member_aliases(
 room_id text not null references public.study_rooms(id) on delete cascade,
 actor_id uuid not null references public.users(id) on delete cascade,
 alias text not null check(alias ~ '^Member [A-F0-9]{12}$'),
 primary key(room_id,actor_id),
 unique(room_id,alias)
);
alter table smartbridge_private.study_member_aliases enable row level security;
revoke all on smartbridge_private.study_member_aliases from public,anon,authenticated,service_role;
create function smartbridge_private.study_member_alias(chosen_room text,actor uuid) returns text
language plpgsql volatile security definer set search_path='' as $$
declare result text; candidate text;attempt integer;
begin
 if $2 is null or not exists(select 1 from public.users u where u.id=$2) or not exists(select 1 from public.study_rooms r where r.id=$1) then return 'Member';end if;
 for attempt in 1..5 loop
   select a.alias into result from smartbridge_private.study_member_aliases a where a.room_id=$1 and a.actor_id=$2;
   if result is not null then return result;end if;
   candidate:='Member '||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
   insert into smartbridge_private.study_member_aliases(room_id,actor_id,alias) values($1,$2,candidate) on conflict do nothing;
 end loop;
 select a.alias into result from smartbridge_private.study_member_aliases a where a.room_id=$1 and a.actor_id=$2;
 if result is null then raise exception 'Could not allocate room alias';end if;
 return result;
end;$$;
revoke all on function smartbridge_private.study_member_alias(text,uuid) from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.study_member_alias(text,uuid) to service_role;
update public.study_room_posts set author_name=smartbridge_private.study_member_alias(room_id,author_id);
update public.study_room_replies r set author_name=smartbridge_private.study_member_alias(p.room_id,r.author_id) from public.study_room_posts p where p.id=r.post_id;
revoke select(author_id) on public.study_room_posts,public.study_room_replies from authenticated;

-- Only current-account ownership for the visible page, never other participants' user IDs.
create function smartbridge_private.my_study_content(chosen_room text,post_ids uuid[],reply_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.can_read_study_room(chosen_room) or coalesce(cardinality(post_ids),0)>100 or coalesce(cardinality(reply_ids),0)>100 then raise exception 'Room unavailable';end if;
 return jsonb_build_object('posts',(select coalesce(jsonb_agg(id),'[]'::jsonb) from public.study_room_posts where room_id=chosen_room and author_id=auth.uid() and id=any(post_ids) and not is_archived),
 'replies',(select coalesce(jsonb_agg(r.id),'[]'::jsonb) from public.study_room_replies r join public.study_room_posts p on p.id=r.post_id where p.room_id=chosen_room and r.author_id=auth.uid() and r.id=any(reply_ids) and not p.is_archived));
end;$$;
create function public.my_study_content(chosen_room text,post_ids uuid[],reply_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.my_study_content($1,$2,$3);$$;
revoke all on function smartbridge_private.my_study_content(text,uuid[],uuid[]),public.my_study_content(text,uuid[],uuid[]) from public,anon;
grant execute on function smartbridge_private.my_study_content(text,uuid[],uuid[]),public.my_study_content(text,uuid[],uuid[]) to authenticated;
alter table smartbridge_private.study_room_reports add column reply_id uuid references public.study_room_replies(id) on delete cascade;
alter table smartbridge_private.study_room_reports drop constraint study_room_reports_post_id_reported_by_key;
create unique index study_report_post_once on smartbridge_private.study_room_reports(post_id,reported_by) where reply_id is null;
create unique index study_report_reply_once on smartbridge_private.study_room_reports(reply_id,reported_by) where reply_id is not null;
create or replace function public.submit_study_content(actor_id uuid,action_name text,payload jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare account public.users%rowtype;post public.study_room_posts%rowtype;reply public.study_room_replies%rowtype;chosen_room text;request_key uuid;result_id uuid;existing_status text;quota jsonb;chosen_body text;chosen_title text;chosen_reason text;chosen_reply uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('study-member:'||actor_id::text,0));
 if action_name not in ('posts','replies','reports') or not smartbridge_private.community_account_allowed(actor_id) then raise exception 'Eligible active account required';end if;
 select * into account from public.users where id=actor_id;
 if action_name='posts' then
  chosen_room:=payload->>'room_id';request_key:=(payload->>'request_id')::uuid;
  chosen_body:=btrim(payload->>'body');chosen_title:=nullif(btrim(payload->>'title'),'');
  if request_key is null or chosen_body is null or length(chosen_body) not between 1 and 10000 or length(coalesce(chosen_title,''))>200 or coalesce(payload->>'type','') not in ('Note','Question') then raise exception 'Invalid post';end if;
 else
  select * into post from public.study_room_posts where id=(payload->>'post_id')::uuid for update;
  if not found or post.moderation_status<>'approved' or post.is_hidden=true or post.is_archived=true then raise exception 'Post unavailable';end if;
  chosen_room:=post.room_id;
  if action_name='replies' then
   if post.is_locked=true then raise exception 'Replies are locked';end if;
   request_key:=(payload->>'request_id')::uuid;chosen_body:=btrim(payload->>'body');
   if request_key is null or chosen_body is null or length(chosen_body) not between 1 and 5000 then raise exception 'Invalid reply';end if;
  else
   chosen_reason:=payload->>'reason';
   if chosen_reason not in ('spam','harassment','hate_speech','inappropriate','false_info','privacy','other') or chosen_reason is null or length(coalesce(payload->>'comment',''))>1000 then raise exception 'Invalid report';end if;
   chosen_reply:=nullif(payload->>'reply_id','')::uuid;
   if chosen_reply is not null then
    select * into reply from public.study_room_replies where id=chosen_reply and post_id=post.id and moderation_status='approved';
    if not found or reply.author_id=actor_id then raise exception 'Reply unavailable for reporting';end if;
   elsif post.author_id=actor_id then raise exception 'Cannot report own post';end if;
  end if;
 end if;
 if not exists(select 1 from public.study_rooms where id=chosen_room and is_active=true) or not (account.is_super_admin=true or exists(select 1 from public.study_room_memberships where room_id=chosen_room and user_id=actor_id)) then raise exception 'Study room membership required';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor_id::text||action_name,0));
 if action_name='posts' then select id,moderation_status into result_id,existing_status from public.study_room_posts where author_id=actor_id and request_id=request_key;
 elsif action_name='replies' then select id,moderation_status into result_id,existing_status from public.study_room_replies where author_id=actor_id and request_id=request_key;
 else select id,'received' into result_id,existing_status from smartbridge_private.study_room_reports where post_id=post.id and reported_by=actor_id and reply_id is not distinct from chosen_reply;end if;
 if result_id is not null then
  if action_name='posts' and not exists(select 1 from public.study_room_posts p where p.id=result_id and p.room_id=chosen_room and p.body=chosen_body and p.title is not distinct from chosen_title and p.type=payload->>'type') then raise exception 'Request key already used for different content';end if;
  if action_name='replies' and not exists(select 1 from public.study_room_replies r where r.id=result_id and r.post_id=post.id and r.body=chosen_body) then raise exception 'Request key already used for different content';end if;
  return jsonb_build_object('id',result_id,'status',existing_status,'approved',existing_status in ('approved','received'),'reason',case when existing_status='pending' then 'queued' else existing_status end);end if;
 quota:=public.study_room_quota_status(actor_id,action_name);
 if not (quota->>'allowed')::boolean then raise exception 'Study action limit reached';end if;
 insert into smartbridge_private.community_usage values(actor_id,action_name,date_trunc('minute',now()),1) on conflict on constraint community_usage_pkey do update set calls=community_usage.calls+1;
 delete from smartbridge_private.community_usage where bucket<now()-interval '2 days';
 if action_name='posts' then
  insert into public.study_room_posts(room_id,subject,room_name,author_id,author_email,author_name,type,title,body,request_id,moderation_status,is_hidden,is_archived) select chosen_room,name,name,account.id,account.email,smartbridge_private.study_member_alias(chosen_room,account.id),payload->>'type',chosen_title,chosen_body,request_key,'approved',false,false from public.study_rooms where id=chosen_room returning id into result_id;
 elsif action_name='replies' then
  insert into public.study_room_replies(post_id,author_id,author_name,body,request_id,moderation_status) values(post.id,account.id,smartbridge_private.study_member_alias(chosen_room,account.id),chosen_body,request_key,'approved') returning id into result_id;
  update public.study_room_posts set reply_count=coalesce(reply_count,0)+1,last_reply_at=now() where id=post.id;
 else
  insert into smartbridge_private.study_room_reports(post_id,reply_id,reported_by,reason,comment) values(post.id,chosen_reply,account.id,chosen_reason,nullif(btrim(payload->>'comment'),'')) returning id into result_id;
 end if;
 return jsonb_build_object('id',result_id,'status',case when action_name='reports' then 'received' else 'approved' end,'approved',true,'reason',case when action_name='reports' then 'received' else 'published' end);
end;$$;

-- Full administrators alone restrict or reinstate study participation. Staff retain content moderation.
create function smartbridge_private.set_study_member_restriction(target_kind text,target uuid,restricted boolean,reason text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid;clean_reason text;
begin
 if auth.uid() is null or not smartbridge_private.is_admin(auth.uid()) then raise exception 'Full administrator required';end if;
 clean_reason:=btrim(reason);
 if restricted is null or clean_reason is null or length(clean_reason) not between 1 and 500 then raise exception 'A reason is required';end if;
 if target_kind='post' and restricted then select author_id into actor from public.study_room_posts where id=target;
 elsif target_kind='reply' and restricted then select author_id into actor from public.study_room_replies where id=target;
 elsif target_kind='member' and not restricted then select user_id into actor from smartbridge_private.study_member_suspensions where user_id=target and active;
 else raise exception 'Invalid restriction target';end if;
 if actor is null or actor=auth.uid() or exists(select 1 from public.users u where u.id=actor and (u.is_super_admin=true or u.role='admin')) then raise exception 'Member cannot be restricted';end if;
 perform pg_advisory_xact_lock(hashtextextended('study-member:'||actor::text,0));
 insert into smartbridge_private.study_member_suspensions(user_id,active,reason,changed_by,changed_at) values(actor,restricted,clean_reason,auth.uid(),now())
 on conflict(user_id) do update set active=excluded.active,reason=excluded.reason,changed_by=excluded.changed_by,changed_at=excluded.changed_at;
 insert into smartbridge_private.staff_audit(actor_id,target_id,area,action,detail) values(auth.uid(),actor::text,'study_room',case when restricted then 'suspended' else 'restored' end,jsonb_build_object('reason',clean_reason));
 return true;
end;$$;
create function public.set_study_member_restriction(target_kind text,target uuid,restricted boolean,reason text) returns boolean language sql security invoker set search_path='' as $$select smartbridge_private.set_study_member_restriction($1,$2,$3,$4);$$;
revoke all on function smartbridge_private.set_study_member_restriction(text,uuid,boolean,text),public.set_study_member_restriction(text,uuid,boolean,text) from public,anon;
grant execute on function smartbridge_private.set_study_member_restriction(text,uuid,boolean,text),public.set_study_member_restriction(text,uuid,boolean,text) to authenticated;

create function smartbridge_private.study_control_centre(chosen_room text,report_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not smartbridge_private.has_staff_permission('study_moderation') then raise exception 'Study moderation permission required';end if;
 if report_offset is null or report_offset<0 or report_offset>100000 then raise exception 'Invalid page';end if;
 if chosen_room is not null and not exists(select 1 from public.study_rooms where id=chosen_room) then raise exception 'Invalid room';end if;
 return jsonb_build_object(
 'rooms',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select id,name from public.study_rooms order by name)x),
 'posts',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select id,room_id,author_name,title,body,created_at from public.study_room_posts where moderation_status='pending' and not is_archived and (chosen_room is null or room_id=chosen_room) order by created_at,id limit 50)x),
 'replies',(select coalesce(jsonb_agg(x),'[]'::jsonb) from (select r.id,r.post_id,r.author_name,r.body,r.created_at,p.room_id from public.study_room_replies r join public.study_room_posts p on p.id=r.post_id where r.moderation_status='pending' and (chosen_room is null or p.room_id=chosen_room) order by r.created_at,r.id limit 50)x),
 'reports',(select coalesce(jsonb_agg(x order by x.priority desc,x.created_at,x.id),'[]'::jsonb) from (select r.id,r.post_id,r.reply_id,r.reason,r.comment,r.created_at,p.room_id,p.title,case when r.reply_id is null then p.body else e.body end as body,r.reason in ('privacy','harassment','hate_speech','inappropriate') as priority from smartbridge_private.study_room_reports r join public.study_room_posts p on p.id=r.post_id left join public.study_room_replies e on e.id=r.reply_id where r.status='open' and (chosen_room is null or p.room_id=chosen_room) order by (r.reason in ('privacy','harassment','hate_speech','inappropriate')) desc,r.created_at,r.id limit 50 offset report_offset)x),
 'recent',(select coalesce(jsonb_agg(x order by x.created_at desc,x.id desc),'[]'::jsonb) from (select * from (
   select p.id,'post'::text as kind,p.room_id,p.author_name,p.title,p.body,p.created_at from public.study_room_posts p where p.moderation_status='approved' and not p.is_hidden and not p.is_archived and (chosen_room is null or p.room_id=chosen_room)
   union all
   select r.id,'reply'::text,p.room_id,r.author_name,p.title,r.body,r.created_at from public.study_room_replies r join public.study_room_posts p on p.id=r.post_id where r.moderation_status='approved' and p.moderation_status='approved' and not p.is_hidden and not p.is_archived and (chosen_room is null or p.room_id=chosen_room)
 ) activity order by created_at desc,id desc limit 50)x),
 'report_total',(select count(*) from smartbridge_private.study_room_reports r join public.study_room_posts p on p.id=r.post_id where r.status='open' and (chosen_room is null or p.room_id=chosen_room)),
 'oldest_report',(select min(r.created_at) from smartbridge_private.study_room_reports r join public.study_room_posts p on p.id=r.post_id where r.status='open' and (chosen_room is null or p.room_id=chosen_room)),
 'can_restrict',smartbridge_private.is_admin(auth.uid()),
 'restrictions',case when smartbridge_private.is_admin(auth.uid()) then (select coalesce(jsonb_agg(x),'[]'::jsonb) from (select s.user_id,u.full_name,s.reason,s.changed_at from smartbridge_private.study_member_suspensions s join public.users u on u.id=s.user_id where s.active order by s.changed_at desc limit 100)x) else '[]'::jsonb end
 );
end;$$;
create function public.study_control_centre(chosen_room text,report_offset integer) returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_control_centre($1,$2);$$;
revoke all on function smartbridge_private.study_control_centre(text,integer),public.study_control_centre(text,integer) from public,anon;
grant execute on function smartbridge_private.study_control_centre(text,integer),public.study_control_centre(text,integer) to authenticated;

create function smartbridge_private.study_participation_status() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('restricted',exists(select 1 from smartbridge_private.study_member_suspensions where user_id=auth.uid() and active));
$$;
create function public.study_participation_status() returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_participation_status();$$;
revoke all on function smartbridge_private.study_participation_status(),public.study_participation_status() from public,anon;
grant execute on function smartbridge_private.study_participation_status(),public.study_participation_status() to authenticated;
