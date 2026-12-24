-- TEST ONLY, disposable bucket and database. No legacy bucket changes, real files,
-- provider calls or production deployment. Reservation, insert policy, metadata finalize.
create table smartbridge_private.video_upload_intents(
 id uuid primary key default gen_random_uuid(),
 -- Preserve rolling reservation accounting after draft deletion. An orphan cannot be finalized.
 lesson_id uuid references public.video_lessons(id) on delete set null,
 owner_id uuid not null references public.users(id) on delete cascade,
 session_id uuid not null,
 object_name text not null unique,
 byte_size bigint not null check(byte_size between 1 and 50000000),
 mime_type text not null check(mime_type in ('video/mp4','video/webm')),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 consumed_at timestamptz,
 check(expires_at>created_at and expires_at<=created_at+interval '15 minutes'),
 check(consumed_at is null or consumed_at>=created_at)
);
alter table smartbridge_private.video_upload_intents enable row level security;
revoke all on smartbridge_private.video_upload_intents from public,anon,authenticated,service_role;
create index qa_video_intent_owner_expiry on smartbridge_private.video_upload_intents(owner_id,expires_at) where consumed_at is null;

-- Derive identity/session from authenticated request; recheck active tutor and feature access every operation.
create function smartbridge_private.require_video_upload_actor() returns uuid language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();sid uuid;allowed boolean;mail text;
begin
 if auth.jwt()->>'role' is distinct from 'authenticated' or actor is null then raise exception 'Video upload not available' using errcode='42501';end if;
 begin sid:=nullif(auth.jwt()->>'session_id','')::uuid;exception when invalid_text_representation then raise exception 'Video upload not available' using errcode='42501';end;
 if sid is null or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>now())) then raise exception 'Video upload not available' using errcode='42501';end if;
 select lower(trim(email)) into mail from auth.users where id=actor;
 if mail is null or not exists(select 1 from public.users u join public.tutor_profiles p on p.user_id=u.id
 where u.id=actor and u.is_active and u.onboarding_complete and u.is_verified and u.role in ('tutor','sace_tutor','student_tutor') and p.is_active and p.is_verified) then raise exception 'Video upload not available' using errcode='42501';end if;
 select case when exists(select 1 from unnest(f.disabled_for_emails) e where lower(trim(e))=mail) then false
 when exists(select 1 from unnest(f.enabled_for_emails) e where lower(trim(e))=mail) then true else coalesce(f.is_enabled,true) end
 into allowed from public.feature_toggles f where f.feature_key='video_lessons';
 if allowed is false then raise exception 'Video upload not available' using errcode='42501';end if;
 return sid;
end;$$;
revoke all on function smartbridge_private.require_video_upload_actor() from public,anon,authenticated,service_role;

create function smartbridge_private.reserve_video_upload_v1(p_lesson uuid,p_mime text,p_bytes bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();sid uuid;v public.video_lessons;i smartbridge_private.video_upload_intents;now_at timestamptz;
begin
 sid:=smartbridge_private.require_video_upload_actor();
 if p_lesson is null or p_mime is null or p_mime not in ('video/mp4','video/webm') or p_bytes is null or p_bytes not between 1 and 50000000 then raise exception 'Invalid video type or size' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,712041));
 select * into v from public.video_lessons x where x.id=p_lesson and x.tutor_id=actor and x.is_approved is not true for update;
 if v.id is null or exists(select 1 from smartbridge_private.video_asset_candidates a where a.lesson_id=v.id) then raise exception 'Draft not eligible for upload' using errcode='42501';end if;
 now_at:=clock_timestamp();
 -- Repeated lost acknowledgement returns the same intent, only in the same verified session.
 select * into i from smartbridge_private.video_upload_intents x where x.lesson_id=v.id and x.owner_id=actor and x.consumed_at is null and x.expires_at>now_at;
 if i.id is not null then
  if i.session_id<>sid or i.mime_type<>p_mime or i.byte_size<>p_bytes then raise exception 'Existing upload reservation must expire' using errcode='22023';end if;
 else
  if (select count(*) from smartbridge_private.video_upload_intents x where x.owner_id=actor and x.lesson_id is not null and x.consumed_at is null and x.expires_at>now_at)>=2 then raise exception 'Active reservation limit' using errcode='22023';end if;
  if (select count(*) from smartbridge_private.video_upload_intents x where x.owner_id=actor and x.created_at>=now_at-interval '24 hours')>=10 or (select coalesce(sum(x.byte_size),0) from smartbridge_private.video_upload_intents x where x.owner_id=actor and x.created_at>=now_at-interval '24 hours')+p_bytes>100000000 then raise exception 'Daily reservation limit' using errcode='22023';end if;
  insert into smartbridge_private.video_upload_intents(lesson_id,owner_id,session_id,object_name,byte_size,mime_type,created_at,expires_at)
  values(v.id,actor,sid,'video-lessons/'||actor::text||'/'||gen_random_uuid()::text||case p_mime when 'video/mp4' then '.mp4' else '.webm' end,p_bytes,p_mime,now_at,now_at+interval '15 minutes') returning * into i;
 end if;
 return jsonb_build_object('intent_id',i.id,'bucket','lesson-media-private-qa','object_name',i.object_name,'expires_at',i.expires_at);
end;$$;

-- Policy helper exposes only boolean for the exact reserved upload. No catalog list/read granted.
create function smartbridge_private.video_upload_insert_allowed(p_name text,p_owner text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();sid uuid;
begin
 sid:=smartbridge_private.require_video_upload_actor();
 if p_owner is distinct from actor::text then return false;end if;
 return exists(select 1 from smartbridge_private.video_upload_intents i join public.video_lessons v on v.id=i.lesson_id
 where i.owner_id=actor and i.session_id=sid and i.object_name=p_name and i.expires_at>now() and i.consumed_at is null and v.tutor_id=actor and v.is_approved is not true
 and not exists(select 1 from smartbridge_private.video_asset_candidates a where a.lesson_id=v.id));
exception when insufficient_privilege then return false;
end;$$;

-- Replace the earlier restrictive insert deny ONLY for this disposable bucket.
-- Direct ordinary JWT upload only. An INSERT grant can otherwise authorize signed-upload URL issuance,
-- copy and other operations. No resumable/signed upload until separately proven on the actual version.
drop policy "QA lesson bucket client insert denied" on storage.objects;
create policy "QA lesson bucket exact reserved insert only" on storage.objects as restrictive for insert to anon,authenticated with check(
 bucket_id is distinct from 'lesson-media-private-qa' or (storage.allow_any_operation(array['storage.object.upload']) and smartbridge_private.video_upload_insert_allowed(name,owner_id)));
create policy "QA lesson bucket reserved insert grant" on storage.objects for insert to authenticated with check(
 bucket_id='lesson-media-private-qa' and storage.allow_any_operation(array['storage.object.upload']) and smartbridge_private.video_upload_insert_allowed(name,owner_id));
revoke all on function smartbridge_private.video_upload_insert_allowed(text,text) from public,anon,authenticated,service_role;
-- Anon needs helper execute for restrictive-policy evaluation, but the role gate returns false.
grant execute on function smartbridge_private.video_upload_insert_allowed(text,text) to anon,authenticated;

create function smartbridge_private.finalize_video_upload_v1(p_intent uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();sid uuid;i smartbridge_private.video_upload_intents;v public.video_lessons;o storage.objects;a smartbridge_private.video_asset_candidates;
begin
 sid:=smartbridge_private.require_video_upload_actor();
 select * into i from smartbridge_private.video_upload_intents x where x.id=p_intent and x.owner_id=actor and x.session_id=sid for update;
 if i.id is null then raise exception 'Upload unavailable' using errcode='42501';end if;
 select * into v from public.video_lessons x where x.id=i.lesson_id and x.tutor_id=actor and x.is_approved is not true for update;
 if v.id is null then raise exception 'Upload unavailable' using errcode='42501';end if;
 if (select count(*) from storage.objects x where x.bucket_id='lesson-media-private-qa' and x.name=i.object_name)<>1 then raise exception 'Stored object not confirmed' using errcode='22023';end if;
 select * into o from storage.objects x where x.bucket_id='lesson-media-private-qa' and x.name=i.object_name and x.owner_id=actor::text;
 if o.id is null or o.version is null or o.metadata->>'mimetype' is distinct from i.mime_type
  or not coalesce(case when o.metadata->>'size' ~ '^[0-9]{1,8}$' then (o.metadata->>'size')::bigint=i.byte_size else false end,false) then raise exception 'Stored object not confirmed' using errcode='22023';end if;
 if i.consumed_at is not null then
  select * into a from smartbridge_private.video_asset_candidates x where x.lesson_id=i.lesson_id and x.owner_id=actor and x.storage_object_id=o.id and x.object_version=o.version and x.review_state='pending';
  if a.lesson_id is null then raise exception 'Finalized asset no longer matches' using errcode='42501';end if;
  return jsonb_build_object('lesson_id',a.lesson_id,'review_state','pending','already_finalized',true);
 end if;
 if i.expires_at<=clock_timestamp() then raise exception 'Upload reservation expired' using errcode='42501';end if;
 insert into smartbridge_private.video_asset_candidates(lesson_id,owner_id,storage_object_id,object_name,object_version,byte_size,mime_type)
 values(i.lesson_id,actor,o.id,i.object_name,o.version,i.byte_size,i.mime_type);
 update smartbridge_private.video_upload_intents set consumed_at=clock_timestamp() where id=i.id;
 return jsonb_build_object('lesson_id',i.lesson_id,'review_state','pending','already_finalized',false);
end;$$;

revoke all on function smartbridge_private.reserve_video_upload_v1(uuid,text,bigint) from public,anon,authenticated,service_role;
revoke all on function smartbridge_private.finalize_video_upload_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.reserve_video_upload_v1(uuid,text,bigint) to authenticated;
grant execute on function smartbridge_private.finalize_video_upload_v1(uuid) to authenticated;
create function public.reserve_video_upload_v1(p_lesson uuid,p_mime text,p_bytes bigint) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.reserve_video_upload_v1($1,$2,$3)$$;
create function public.finalize_video_upload_v1(p_intent uuid) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.finalize_video_upload_v1($1)$$;
revoke all on function public.reserve_video_upload_v1(uuid,text,bigint) from public,anon,authenticated,service_role;
revoke all on function public.finalize_video_upload_v1(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reserve_video_upload_v1(uuid,text,bigint) to authenticated;
grant execute on function public.finalize_video_upload_v1(uuid) to authenticated;
