-- Evaluate saved profile fields on each lookup so existing tutors qualify automatically.
create function smartbridge_private.tutor_listing_complete(
  photo text, biography text, rate numeric, teaching_subjects text[]
) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    photo ~* '^https://[^/@[:space:]?#]+([/?#][^[:space:]]*)?$'
    and biography ~ '[^[:space:]]'
    and rate >= 0 and rate < 'Infinity'::numeric
    and exists (
      select 1 from unnest(teaching_subjects) subject where subject ~ '[^[:space:]]'
    ), false);
$$;
revoke all on function smartbridge_private.tutor_listing_complete(text,text,numeric,text[])
  from public, anon, authenticated;

create or replace function smartbridge_private.verified_tutor_directory()
returns table(id uuid,user_id uuid,user_email text,full_name text,bio text,avatar_url text,subjects text[],grades text[],hourly_rate numeric,rating numeric,total_reviews integer,is_verified boolean,video_url text,subject_rates jsonb,offers_free_intro boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.users u where u.id=auth.uid() and u.is_active=true) then raise exception 'Active account required';end if;
 return query select t.id,t.user_id,t.user_email,t.full_name,t.bio,t.avatar_url,t.subjects,t.grades,coalesce(t.session_price_per_hour,t.hourly_rate),t.rating,t.total_reviews,t.is_verified,nullif(t.metadata->>'video_url',''),t.subject_rates,t.offers_free_intro
 from public.tutor_profiles t join public.users u on u.id=t.user_id where t.is_verified and coalesce(t.is_active,true) and u.is_active
   and smartbridge_private.tutor_listing_complete(t.avatar_url,t.bio,coalesce(t.session_price_per_hour,t.hourly_rate),t.subjects);
end;$$;

create or replace function public.public_tutors(p_id uuid default null) returns table(id uuid,full_name text,bio text,avatar_url text,subjects text[],grades text[],hourly_rate numeric,offers_free_intro boolean)
language sql stable security definer set search_path='' as $$
 select t.id,t.full_name,t.bio,t.avatar_url,t.subjects,t.grades,coalesce(t.session_price_per_hour,t.hourly_rate),t.offers_free_intro
 from public.tutor_profiles t join public.users u on u.id=t.user_id
 where t.is_verified and t.is_active and u.is_active and smartbridge_private.tutor_listing_complete(t.avatar_url,t.bio,coalesce(t.session_price_per_hour,t.hourly_rate),t.subjects)
   and (p_id is null or t.id=p_id)
 order by t.full_name,t.id limit 200;
$$;
