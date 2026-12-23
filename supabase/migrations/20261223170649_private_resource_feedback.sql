-- Resource feedback: aggregate-only peer access, private feedback and server-owned writes.
-- The client no longer reads or writes raw rating rows.
revoke all privileges on table public.resource_ratings from public, anon, authenticated;
create policy "No direct resource rating client access" on public.resource_ratings
as restrictive for all to anon, authenticated using (false) with check (false);

create unique index resource_ratings_owner_resource_unique
on public.resource_ratings (resource_id,user_id) where user_id is not null;

create function public.resource_rating_summary(p_resource_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result jsonb; mine jsonb;
begin
 if actor is null or not smartbridge_private.enabled_account() then
  raise exception 'Active account required' using errcode='42501';
 end if;
 if not (exists(select 1 from public.resources r where r.id=p_resource_id and r.is_approved)
      or exists(select 1 from public.caps_documents c where c.id=p_resource_id and c.is_active)) then
  raise exception 'Resource unavailable' using errcode='42501';
 end if;
 select pg_catalog.jsonb_build_object('count',count(*),'average',coalesce(avg(r.rating),0))
 into result from public.resource_ratings r where r.resource_id=p_resource_id::text
  and not coalesce(r.is_hidden,false) and not coalesce(r.is_flagged,false);
 select pg_catalog.jsonb_build_object('rating',r.rating,'comment',r.comment) into mine
 from public.resource_ratings r where r.resource_id=p_resource_id::text and r.user_id=actor;
 return result || pg_catalog.jsonb_build_object('mine',mine);
end $$;

create function public.save_resource_feedback(p_resource_id uuid,p_rating integer,p_comment text default null,p_update_comment boolean default false)
returns boolean language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); actor_email text; resource_key uuid;
begin
 if actor is null or not smartbridge_private.enabled_account() then
  raise exception 'Active account required' using errcode='42501';
 end if;
 if p_rating is null or p_rating not between 1 and 5 or char_length(coalesce(p_comment,''))>1000 then
  raise exception 'Invalid feedback' using errcode='22023';
 end if;
 select u.email into actor_email from public.users u where u.id=actor and u.is_active;
 if actor_email is null then raise exception 'Active account required' using errcode='42501'; end if;
 select r.id into resource_key from public.resources r where r.id=p_resource_id and r.is_approved;
 if resource_key is null and not exists(select 1 from public.caps_documents c where c.id=p_resource_id and c.is_active) then
  raise exception 'Resource unavailable' using errcode='42501';
 end if;
 insert into public.resource_ratings(resource_id,resource_uuid,user_id,user_email,rating,comment)
 values(p_resource_id::text,resource_key,actor,actor_email,p_rating,
   case when p_update_comment then nullif(btrim(p_comment),'') else null end)
 on conflict(resource_id,user_id) where user_id is not null do update
  set rating=excluded.rating,
      comment=case when p_update_comment then excluded.comment else public.resource_ratings.comment end,
      updated_at=now();
 return true;
end $$;

create function public.admin_resource_feedback()
returns table(id uuid,resource_id text,rating numeric,comment text,created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not smartbridge_private.enabled_account() or not public.is_admin(auth.uid()) then
  raise exception 'Administrator access required' using errcode='42501';
 end if;
 return query select r.id,r.resource_id,r.rating,r.comment,r.created_at
 from public.resource_ratings r order by r.created_at desc nulls last,r.id limit 500;
end $$;

revoke all on function public.resource_rating_summary(uuid),public.save_resource_feedback(uuid,integer,text,boolean),public.admin_resource_feedback() from public,anon,authenticated;
grant execute on function public.resource_rating_summary(uuid),public.save_resource_feedback(uuid,integer,text,boolean),public.admin_resource_feedback() to authenticated;
