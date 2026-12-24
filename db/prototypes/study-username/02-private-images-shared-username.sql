-- Private, bounded Study Room image attachments. Only the service handler uploads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('study-room-images','study-room-images',false,999999,array['image/jpeg']);
create table smartbridge_private.study_image_uploads(
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references public.users(id) on delete set null,
 request_id uuid not null,
 action text not null check(action in ('posts','replies')),
 room_id text not null references public.study_rooms(id),
 target_post uuid references public.study_room_posts(id) on delete set null,
 position smallint not null check(position between 1 and 3),
 byte_size integer not null check(byte_size between 1 and 999999),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 object_name text not null unique default(gen_random_uuid()::text||'.jpg'),
 linked_post uuid references public.study_room_posts(id) on delete set null,
 linked_reply uuid references public.study_room_replies(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(actor_id,request_id,position),
 check(not (linked_post is not null and linked_reply is not null))
);
alter table smartbridge_private.study_image_uploads enable row level security;
revoke all on smartbridge_private.study_image_uploads from public,anon,authenticated;
grant all on smartbridge_private.study_image_uploads to service_role;
create index study_image_uploads_post on smartbridge_private.study_image_uploads(linked_post) where linked_post is not null;
create index study_image_uploads_reply on smartbridge_private.study_image_uploads(linked_reply) where linked_reply is not null;

-- Administrator controls permit emergency image-only restrictions without disabling text or deleting evidence.
create table smartbridge_private.study_image_controls(
 singleton boolean primary key default true check(singleton),
 uploads_enabled boolean not null default true,
 peer_reads_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into smartbridge_private.study_image_controls(singleton) values(true);
alter table smartbridge_private.study_image_controls enable row level security;
revoke all on smartbridge_private.study_image_controls from public,anon,authenticated;
grant select on smartbridge_private.study_image_controls to service_role;

create function smartbridge_private.study_image_mode() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not (smartbridge_private.community_account_allowed(auth.uid()) or smartbridge_private.has_staff_permission('study_moderation')) then raise exception 'Study access required';end if;
 select jsonb_build_object('uploads_enabled',uploads_enabled,'peer_reads_enabled',peer_reads_enabled,'updated_at',updated_at) into result from smartbridge_private.study_image_controls where singleton;
 if smartbridge_private.is_admin(auth.uid()) then
  result:=result||(select jsonb_build_object('reserved_bytes',coalesce(sum(byte_size),0),'linked_bytes',coalesce(sum(byte_size) filter(where linked_post is not null or linked_reply is not null),0),'reserved_count',count(*)) from smartbridge_private.study_image_uploads);
 end if;
 return result;
end;$$;
create function public.study_image_mode() returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_image_mode();$$;
revoke all on function smartbridge_private.study_image_mode(),public.study_image_mode() from public,anon;
grant execute on function smartbridge_private.study_image_mode(),public.study_image_mode() to authenticated;

create function smartbridge_private.set_study_image_controls(allow_uploads boolean,allow_peer_reads boolean,reason text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not smartbridge_private.is_admin(auth.uid()) then raise exception 'Full administrator required';end if;
 if allow_uploads is null or allow_peer_reads is null or reason is null or length(btrim(reason)) not between 1 and 500 then raise exception 'A reason is required';end if;
 perform pg_advisory_xact_lock(hashtextextended('study-image-admission',0));
 update smartbridge_private.study_image_controls set uploads_enabled=allow_uploads,peer_reads_enabled=allow_peer_reads,updated_at=now() where singleton;
 insert into smartbridge_private.staff_audit(actor_id,target_id,area,action,detail) values(auth.uid(),'study-room-images','study_room','image_controls',jsonb_build_object('uploads_enabled',allow_uploads,'peer_reads_enabled',allow_peer_reads,'reason',btrim(reason)));
 return true;
end;$$;
create function public.set_study_image_controls(allow_uploads boolean,allow_peer_reads boolean,reason text) returns boolean language sql security invoker set search_path='' as $$select smartbridge_private.set_study_image_controls($1,$2,$3);$$;
revoke all on function smartbridge_private.set_study_image_controls(boolean,boolean,text),public.set_study_image_controls(boolean,boolean,text) from public,anon;
grant execute on function smartbridge_private.set_study_image_controls(boolean,boolean,text),public.set_study_image_controls(boolean,boolean,text) to authenticated;

create function public.reserve_study_images(actor uuid, request_key uuid, action_name text, chosen_room text, chosen_post uuid, manifest jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare room_key text;item jsonb;idx integer:=0;total bigint:=0;recorded jsonb;bytes integer;digest text;prior integer;
begin
 if actor is null or request_key is null or action_name not in ('posts','replies') or not smartbridge_private.community_account_allowed(actor) or smartbridge_private.community_username_for(actor) is null then raise exception 'Study image access denied';end if;
 if action_name='posts' then room_key:=chosen_room;
 else select room_id into room_key from public.study_room_posts where id=chosen_post and moderation_status='approved' and not is_hidden and not is_archived and not is_locked and smartbridge_private.community_username_for(author_id) is not null;end if;
 if room_key is null or not exists(select 1 from public.study_rooms where id=room_key and is_active) or not exists(select 1 from public.study_room_memberships where room_id=room_key and user_id=actor) then raise exception 'Study room membership required';end if;
 if jsonb_typeof(manifest) is distinct from 'array' or jsonb_array_length(manifest) not between 1 and 3 then raise exception 'Choose one to three images';end if;
 for item in select value from jsonb_array_elements(manifest) loop
  if jsonb_typeof(item->'size') is distinct from 'number' or coalesce(item->>'size','') !~ '^[0-9]+$' or length(item->>'size')>6 or coalesce(item->>'sha256','') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid image';end if;
  bytes:=(item->>'size')::integer;if bytes not between 1 and 999999 then raise exception 'Images must be below 1 MB';end if;
  total:=total+bytes;
 end loop;
 -- Serialize the pilot allocation and count even abandoned uploads until audited cleanup.
 perform pg_advisory_xact_lock(hashtextextended('study-image-request:'||actor::text||':'||request_key::text,0));
 select count(*),coalesce(jsonb_agg(jsonb_build_object('size',byte_size,'sha256',sha256) order by position),'[]'::jsonb) into prior,recorded from smartbridge_private.study_image_uploads where actor_id=actor and request_id=request_key;
 perform pg_advisory_xact_lock(hashtextextended('study-image-admission',0));
 if not coalesce((select uploads_enabled from smartbridge_private.study_image_controls where singleton),false) and (prior=0 or exists(select 1 from smartbridge_private.study_image_uploads where actor_id=actor and request_id=request_key and linked_post is null and linked_reply is null)) then raise exception 'New Study Room images are paused';end if;
 if prior>0 then
  if recorded<>manifest or exists(select 1 from smartbridge_private.study_image_uploads where actor_id=actor and request_id=request_key and (action<>action_name or room_id<>room_key or target_post is distinct from chosen_post)) then raise exception 'Image request changed';end if;
 else
  perform pg_advisory_xact_lock(hashtextextended('study-image-budget',0));
  if exists(select 1 from public.study_room_posts where author_id=actor and request_id=request_key) or exists(select 1 from public.study_room_replies where author_id=actor and request_id=request_key) then raise exception 'Existing contribution cannot acquire new images';end if;
  if not (public.study_room_quota_status(actor,action_name)->>'allowed')::boolean then raise exception 'Study action limit reached';end if;
  if (select coalesce(sum(byte_size),0) from smartbridge_private.study_image_uploads)+total>100000000 or (select coalesce(sum(byte_size),0) from smartbridge_private.study_image_uploads where actor_id=actor and created_at>=now()-interval '1 day')+total>10000000 then raise exception 'Study image capacity reached';end if;
  for item in select value from jsonb_array_elements(manifest) loop
   idx:=idx+1;
   insert into smartbridge_private.study_image_uploads(actor_id,request_id,action,room_id,target_post,position,byte_size,sha256)
   values(actor,request_key,action_name,room_key,chosen_post,idx,(item->>'size')::integer,item->>'sha256');
  end loop;
 end if;
 return (select jsonb_agg(jsonb_build_object('name',object_name,'size',byte_size,'sha256',sha256) order by position) from smartbridge_private.study_image_uploads where actor_id=actor and request_id=request_key);
end;$$;
revoke all on function public.reserve_study_images(uuid,uuid,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_study_images(uuid,uuid,text,text,uuid,jsonb) to service_role;

-- Keep the existing audited moderation/write contract, with attachment linking in the same transaction.
alter function public.submit_study_content(uuid,text,jsonb) rename to submit_study_content_without_images;
create function public.submit_study_content(actor_id uuid,action_name text,payload jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare key_id uuid;manifest jsonb;recorded jsonb;result jsonb;target uuid;reserved integer;
begin
 if action_name not in ('posts','replies') then return public.submit_study_content_without_images(actor_id,action_name,payload);end if;
 key_id:=(payload->>'request_id')::uuid;
 manifest:=coalesce(payload->'images','[]'::jsonb);
 if jsonb_typeof(manifest) is distinct from 'array' or jsonb_array_length(manifest)>3 then raise exception 'Maximum three images';end if;
 perform pg_advisory_xact_lock(hashtextextended('study-image-request:'||actor_id::text||':'||key_id::text,0));
 select count(*),coalesce(jsonb_agg(jsonb_build_object('size',byte_size,'sha256',sha256) order by position),'[]'::jsonb) into reserved,recorded from smartbridge_private.study_image_uploads u where u.actor_id=$1 and request_id=key_id;
 if manifest<>recorded then raise exception 'Image reservation mismatch';end if;
 if reserved>0 then
  perform pg_advisory_xact_lock(hashtextextended('study-image-admission',0));
  if not coalesce((select uploads_enabled from smartbridge_private.study_image_controls where singleton),false) and exists(select 1 from smartbridge_private.study_image_uploads u where u.actor_id=$1 and request_id=key_id and linked_post is null and linked_reply is null) then raise exception 'New Study Room images are paused';end if;
 end if;
 if exists(select 1 from smartbridge_private.study_image_uploads u where u.actor_id=$1 and u.request_id=key_id and (u.action<>$2 or ($2='posts' and u.room_id is distinct from payload->>'room_id') or ($2='replies' and u.target_post is distinct from (payload->>'post_id')::uuid))) then raise exception 'Image target mismatch';end if;
 if reserved>0 and exists(select 1 from smartbridge_private.study_image_uploads u where u.actor_id=$1 and u.request_id=key_id and not exists(select 1 from storage.objects o where o.bucket_id='study-room-images' and o.name=u.object_name and o.metadata->>'size'=u.byte_size::text and o.metadata->>'mimetype'='image/jpeg')) then raise exception 'Image upload incomplete';end if;
 result:=public.submit_study_content_without_images(actor_id,action_name,payload);
 target:=(result->>'id')::uuid;
 if result->>'status'='approved' and reserved>0 then
  if exists(select 1 from smartbridge_private.study_image_uploads u where u.actor_id=$1 and request_id=key_id and (u.linked_post is not null and u.linked_post<>target or u.linked_reply is not null and u.linked_reply<>target)) then raise exception 'Image attachment mismatch';end if;
  if action_name='posts' then update smartbridge_private.study_image_uploads u set linked_post=target where u.actor_id=$1 and request_id=key_id;
  else update smartbridge_private.study_image_uploads u set linked_reply=target where u.actor_id=$1 and request_id=key_id;end if;
 end if;
 return result;
end;$$;
revoke all on function public.submit_study_content(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_study_content(uuid,text,jsonb) to service_role;

-- Image visibility follows the parent contribution, including room suspension and moderation.
create function smartbridge_private.can_read_study_image(object_key text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from smartbridge_private.study_image_uploads u
 left join public.study_room_replies r on r.id=u.linked_reply
 join public.study_room_posts p on p.id=coalesce(u.linked_post,r.post_id)
 where u.object_name=object_key and (
 smartbridge_private.has_staff_permission('study_moderation')
 or (coalesce((select peer_reads_enabled from smartbridge_private.study_image_controls where singleton),false) and smartbridge_private.can_read_study_room(p.room_id) and p.moderation_status='approved' and not p.is_hidden and not p.is_archived and smartbridge_private.community_username_for(p.author_id) is not null and (u.linked_reply is null or (r.moderation_status='approved' and smartbridge_private.community_username_for(r.author_id) is not null)))
 ));
$$;
revoke all on function smartbridge_private.can_read_study_image(text) from public,anon;
grant execute on function smartbridge_private.can_read_study_image(text) to authenticated;
create policy "Study image authorized delivery" on storage.objects for select to authenticated using(bucket_id='study-room-images' and smartbridge_private.can_read_study_image(name));
-- Existing broad storage policies must not grant this bucket uploads or bypass the read gate.
create policy "Study image restrictive reads" on storage.objects as restrictive for select to authenticated using(bucket_id<>'study-room-images' or smartbridge_private.can_read_study_image(name));
create policy "Study image no direct insert" on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id<>'study-room-images');
create policy "Study image no direct update" on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'study-room-images') with check(bucket_id<>'study-room-images');
create policy "Study image no direct delete" on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'study-room-images');
create policy "Study images not anonymous" on storage.objects as restrictive for select to anon using(bucket_id<>'study-room-images');

create function smartbridge_private.study_image_paths(post_ids uuid[],reply_ids uuid[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(cardinality(post_ids),0)>100 or coalesce(cardinality(reply_ids),0)>100 then raise exception 'Invalid image list';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('post_id',u.linked_post,'reply_id',u.linked_reply,'name',u.object_name,'position',u.position) order by u.position),'[]'::jsonb) from smartbridge_private.study_image_uploads u where (u.linked_post=any(post_ids) or u.linked_reply=any(reply_ids)) and smartbridge_private.can_read_study_image(u.object_name));
end;$$;
create function public.study_image_paths(post_ids uuid[],reply_ids uuid[]) returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_image_paths($1,$2);$$;
revoke all on function smartbridge_private.study_image_paths(uuid[],uuid[]),public.study_image_paths(uuid[],uuid[]) from public,anon;
grant execute on function smartbridge_private.study_image_paths(uuid[],uuid[]),public.study_image_paths(uuid[],uuid[]) to authenticated;
