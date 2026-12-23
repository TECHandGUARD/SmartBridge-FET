-- Verified session feedback with private written comments and aggregate-only public reviews.
revoke all privileges on table public.tutor_reviews from public, anon, authenticated;
create policy "No direct tutor review client access" on public.tutor_reviews
as restrictive for all to anon, authenticated using (false) with check (false);
create unique index tutor_reviews_verified_booking_unique on public.tutor_reviews(booking_uuid)
where booking_uuid is not null;

create function public.submit_verified_tutor_review(p_booking_id uuid,p_rating integer,p_comment text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); b public.tutor_bookings%rowtype; t public.tutor_profiles%rowtype; actor_email text;
begin
 if actor is null or not smartbridge_private.enabled_account() then
  raise exception 'Active account required' using errcode='42501';
 end if;
 if p_rating is null or p_rating not between 1 and 5 or char_length(coalesce(p_comment,''))>500 then
  raise exception 'Invalid review' using errcode='22023';
 end if;
 select * into b from public.tutor_bookings where id=p_booking_id and student_id=actor and status='completed' for update;
 if not found then raise exception 'Completed booking required' using errcode='42501'; end if;
 select * into t from public.tutor_profiles where id=b.tutor_profile_id and user_id=b.tutor_id;
 if not found then raise exception 'Booking tutor unavailable' using errcode='42501'; end if;
 if exists(select 1 from public.tutor_reviews r where r.booking_uuid=b.id or r.booking_id=b.id::text) then return false; end if;
 select u.email into actor_email from public.users u where u.id=actor and u.is_active;
 if actor_email is null then raise exception 'Active account required' using errcode='42501'; end if;
 insert into public.tutor_reviews(booking_id,booking_uuid,student_id,student_email,tutor_id,tutor_profile_id,tutor_email,tutor_name,
     subject,rating,comment,is_verified)
 values(b.id::text,b.id,actor,actor_email,t.user_id,t.id,t.user_email,t.full_name,b.subject,p_rating,nullif(btrim(p_comment),''),true);
 return true;
end $$;

create function public.public_tutor_review_summary(p_profile_ids uuid[])
returns table(profile_id uuid,review_count bigint,average numeric)
language sql stable security definer set search_path='' as $$
 select t.id,count(r.id),avg(r.rating)
 from public.tutor_profiles t join public.users u on u.id=t.user_id
 left join public.tutor_reviews r on r.tutor_profile_id=t.id and r.is_verified
  and not coalesce(r.is_hidden,false) and not coalesce(r.is_flagged,false)
 where t.id=any(p_profile_ids) and cardinality(p_profile_ids)<=200 and t.is_verified and t.is_active and u.is_active
  and smartbridge_private.tutor_listing_complete(t.avatar_url,t.bio,coalesce(t.session_price_per_hour,t.hourly_rate),t.subjects)
 group by t.id
$$;

create function public.private_tutor_feedback()
returns table(id uuid,rating numeric,comment text,subject text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not smartbridge_private.enabled_account()
  or not exists(select 1 from public.tutor_profiles t where t.user_id=auth.uid() and t.is_verified and t.is_active) then
  raise exception 'Verified tutor account required' using errcode='42501';
 end if;
 return query select r.id,r.rating,r.comment,r.subject,r.created_at from public.tutor_reviews r
 where r.tutor_id=auth.uid() and r.is_verified and not coalesce(r.is_hidden,false) and not coalesce(r.is_flagged,false)
 order by r.created_at desc nulls last,r.id limit 20;
end $$;

create function public.admin_tutor_feedback()
returns table(id uuid,tutor_profile_id uuid,rating numeric,comment text,subject text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not smartbridge_private.enabled_account() or not public.is_admin(auth.uid()) then
  raise exception 'Administrator access required' using errcode='42501';
 end if;
 return query select r.id,r.tutor_profile_id,r.rating,r.comment,r.subject,r.created_at from public.tutor_reviews r
 order by r.created_at desc nulls last,r.id limit 500;
end $$;

revoke all on function public.submit_verified_tutor_review(uuid,integer,text),public.public_tutor_review_summary(uuid[]),public.private_tutor_feedback(),public.admin_tutor_feedback() from public,anon,authenticated;
grant execute on function public.submit_verified_tutor_review(uuid,integer,text),public.private_tutor_feedback(),public.admin_tutor_feedback() to authenticated;
grant execute on function public.public_tutor_review_summary(uuid[]) to anon,authenticated;
