-- TEST ONLY: read-only aggregate inventory of a disposable bucket.
-- This is NOT a deletion plan, a complete provider-billing reconciliation, or an API for browsers.
create function smartbridge_private.video_upload_inventory_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.jwt()->>'role' is distinct from 'service_role' then
  raise exception 'Server inventory only' using errcode='42501';
 end if;
 with objects as (
  select o.*,case when coalesce(o.metadata->>'size','') ~ '^[0-9]{1,18}$'
                   then (o.metadata->>'size')::numeric else null end as recorded_bytes
  from storage.objects o where o.bucket_id='lesson-media-private-qa'
 ), classified as (
  select o.recorded_bytes,
   case
    when exists(select 1 from smartbridge_private.video_asset_candidates a
                where a.storage_object_id=o.id or a.object_name=o.name)
    then case when exists(select 1 from smartbridge_private.video_asset_candidates a
                join public.video_lessons v on v.id=a.lesson_id and v.tutor_id=a.owner_id
                where a.storage_object_id=o.id and a.object_name=o.name and a.object_version=o.version
                  and a.owner_id::text=o.owner_id and a.byte_size=o.recorded_bytes
                  and a.mime_type=o.metadata->>'mimetype')
         then 'mapped_asset' else 'mapped_mismatch_protect' end
    when exists(select 1 from smartbridge_private.video_upload_intents i where i.object_name=o.name)
    then case when exists(select 1 from smartbridge_private.video_upload_intents i
                 join public.video_lessons v on v.id=i.lesson_id and v.tutor_id=i.owner_id
                 where i.object_name=o.name and i.owner_id::text=o.owner_id
                 and i.consumed_at is null and i.expires_at>now() and v.is_approved is not true
                 and i.byte_size=o.recorded_bytes and i.mime_type=o.metadata->>'mimetype'
                 and o.version is not null)
          then 'active_reservation' else 'reservation_needs_review' end
    else 'untracked_protect' end as review_state
  from objects o
 ), counts as (
  select review_state,count(*) as object_count,coalesce(sum(recorded_bytes),0) as recorded_bytes,
    count(*) filter(where recorded_bytes is null) as unknown_size_count
  from classified group by review_state
 )
 select jsonb_build_object(
   'scope','disposable_bucket_metadata_only','not_a_deletion_decision',true,
   'counts',coalesce((select jsonb_object_agg(review_state,
       jsonb_build_object('objects',object_count,'recorded_bytes',recorded_bytes::text,
                          'unknown_size_objects',unknown_size_count)) from counts),'{}'::jsonb),
   'missing_mapped_object_count',(select count(*) from smartbridge_private.video_asset_candidates a
       where not exists(select 1 from objects o where o.id=a.storage_object_id and o.name=a.object_name)),
   'bucket_configuration_review_required',not exists(select 1 from storage.buckets b
       where b.id='lesson-media-private-qa' and b.public is false and b.file_size_limit between 1 and 50000000
       and b.allowed_mime_types <@ array['video/mp4','video/webm']::text[]
       and cardinality(b.allowed_mime_types)>0)
 ) into result;
 return result;
end;$$;
revoke all on function smartbridge_private.video_upload_inventory_v1() from public,anon,authenticated,service_role;
grant execute on function smartbridge_private.video_upload_inventory_v1() to service_role;
