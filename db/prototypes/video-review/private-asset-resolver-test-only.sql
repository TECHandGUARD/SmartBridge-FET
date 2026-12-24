-- TEST ONLY staging model; this bucket is disposable and never in production.
-- There is NO upload/review/signing endpoint, no media access, no legacy URL migration.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('lesson-media-private-qa','lesson-media-private-qa',false,50000000,array['video/mp4','video/webm']);
-- Prevent any client Storage operation on this isolated service-managed bucket,
-- even if a pre-existing permissive policy would otherwise match.
create policy "QA lesson bucket client read denied" on storage.objects as restrictive for select to anon,authenticated using(bucket_id is distinct from 'lesson-media-private-qa');
create policy "QA lesson bucket client insert denied" on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id is distinct from 'lesson-media-private-qa');
create policy "QA lesson bucket client update denied" on storage.objects as restrictive for update to anon,authenticated using(bucket_id is distinct from 'lesson-media-private-qa') with check(bucket_id is distinct from 'lesson-media-private-qa');
create policy "QA lesson bucket client delete denied" on storage.objects as restrictive for delete to anon,authenticated using(bucket_id is distinct from 'lesson-media-private-qa');

create table smartbridge_private.video_asset_candidates(
 lesson_id uuid primary key references public.video_lessons(id) on delete cascade,
 owner_id uuid not null references public.users(id),
 storage_object_id uuid not null unique,
 object_name text not null unique,
 object_version text not null check(length(object_version) between 1 and 200),
 byte_size bigint not null check(byte_size between 1 and 50000000),
 mime_type text not null check(mime_type in ('video/mp4','video/webm')),
 review_state text not null default 'pending' check(review_state in ('pending','approved')),
 reviewed_by uuid references public.users(id) on delete set null,
 reviewed_at timestamptz,
 check((review_state='pending' and reviewed_by is null and reviewed_at is null) or
 (review_state='approved' and reviewed_at is not null)),
 check(reviewed_by is null or reviewed_by<>owner_id),
 check(split_part(object_name,'/',1)='video-lessons' and split_part(object_name,'/',2)=owner_id::text
   and object_name ~ '^video-lessons/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm)$'
   and ((mime_type='video/mp4' and object_name like '%.mp4') or (mime_type='video/webm' and object_name like '%.webm')))
);
alter table smartbridge_private.video_asset_candidates enable row level security;
revoke all on smartbridge_private.video_asset_candidates from public,anon,authenticated,service_role;

-- Service-only resolver. Caller must use trusted server verified Auth.getUser(token),
-- verified JWT session_id and user id, never accept caller-provided identity/path/TTL.
-- Re-check a current session and current business eligibility at resolution.
create function smartbridge_private.resolve_video_asset_v1(p_actor uuid,p_session uuid,p_lesson uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u public.users;s auth.sessions;v public.video_lessons;a smartbridge_private.video_asset_candidates;
 login_email text;r text;admin_verified boolean;feature_on boolean;premium boolean;storage_ok boolean;purpose text;
begin
 if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'Server signer only' using errcode='42501';end if;
 if p_actor is null or p_session is null or p_lesson is null then raise exception 'Asset unavailable' using errcode='42501';end if;
 select * into s from auth.sessions x where x.id=p_session and x.user_id=p_actor and (x.not_after is null or x.not_after>now());
 if s.id is null then raise exception 'Asset unavailable' using errcode='42501';end if;
 select * into u from public.users x where x.id=p_actor and x.is_active and (x.onboarding_complete is true or x.is_super_admin is true);
 select lower(trim(x.email)) into login_email from auth.users x where x.id=p_actor;
 if u.id is null or login_email is null then raise exception 'Asset unavailable' using errcode='42501';end if;
 admin_verified:=s.aal::text='aal2' and exists(select 1 from auth.mfa_factors f where f.id=s.factor_id and f.user_id=p_actor and f.status::text='verified');
 if (u.role='admin' or u.is_super_admin is true) and (not smartbridge_private.admin_step_up_required() or admin_verified) then r:='admin';
 elsif u.role in ('student','parent') then r:=u.role;
 elsif u.role in ('tutor','sace_tutor','student_tutor') and u.is_verified is true and exists(select 1 from public.tutor_profiles p where p.user_id=p_actor and p.is_verified is true and p.is_active is true) then r:='verified_tutor';end if;
 if r is null then raise exception 'Asset unavailable' using errcode='42501';end if;
 select case when exists(select 1 from unnest(f.disabled_for_emails) e where lower(trim(e))=login_email) then false
 when exists(select 1 from unnest(f.enabled_for_emails) e where lower(trim(e))=login_email) then true else coalesce(f.is_enabled,true) end
 into feature_on from public.feature_toggles f where f.feature_key='video_lessons';
 if r<>'admin' and feature_on is false then raise exception 'Asset unavailable' using errcode='42501';end if;
 premium:=r in ('admin','verified_tutor') or (u.trial_started_at<=now() and u.trial_started_at+interval '72 hours'>now())
 or exists(select 1 from public.subscriptions p where p.user_id=p_actor and p.plan='premium' and p.status='active'
 and (now() at time zone 'Africa/Johannesburg')::date between p.start_date and p.end_date);
 select * into v from public.video_lessons x where x.id=p_lesson;
 select * into a from smartbridge_private.video_asset_candidates x where x.lesson_id=p_lesson;
 if v.id is null or a.lesson_id is null or v.tutor_id is distinct from a.owner_id then raise exception 'Asset unavailable' using errcode='42501';end if;
 if v.is_approved is true and a.review_state='approved' and a.reviewed_by is not null and a.reviewed_by<>a.owner_id then
  if v.is_premium is true and not coalesce(premium,false) then raise exception 'Asset unavailable' using errcode='42501';end if;
  purpose:='approved_playback';
 elsif r='verified_tutor' and a.owner_id=p_actor then purpose:='owner_draft';
 elsif r='admin' and admin_verified then purpose:='admin_review';
 else raise exception 'Asset unavailable' using errcode='42501';end if;
 -- Both exact object ID and object version must match the reviewed candidate.
 -- Never derive a path from video_url or caller arguments; reject public/mismatched bucket or metadata.
 storage_ok:=exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
  where o.id=a.storage_object_id and o.bucket_id='lesson-media-private-qa' and b.public is false
   and b.file_size_limit<=50000000 and o.name=a.object_name and o.version=a.object_version and o.owner_id=a.owner_id::text
   and o.metadata->>'mimetype'=a.mime_type
   and case when coalesce(o.metadata->>'size','') ~ '^[0-9]{1,8}$' then (o.metadata->>'size')::bigint=a.byte_size else false end);
 if not storage_ok then raise exception 'Asset unavailable' using errcode='42501';end if;
 return jsonb_build_object('bucket','lesson-media-private-qa','object_name',a.object_name,'ttl_seconds',180,'purpose',purpose);
end;$$;
revoke all on function smartbridge_private.resolve_video_asset_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.resolve_video_asset_v1(uuid,uuid,uuid) to service_role;
create function public.resolve_video_asset_v1(p_actor uuid,p_session uuid,p_lesson uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select smartbridge_private.resolve_video_asset_v1($1,$2,$3)$$;
revoke all on function public.resolve_video_asset_v1(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.resolve_video_asset_v1(uuid,uuid,uuid) to service_role;
