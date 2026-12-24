-- Disposable test-only; run after shared registry and adjusted Study Room prototypes.
-- Preserve existing room membership and each member's own pending/rejected content after claim.
create function smartbridge_private.study_post_page_v1(p_room text,p_type text default 'all',p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.can_read_study_room(p_room) then raise exception 'Room unavailable' using errcode='42501'; end if;
 if p_type not in ('all','Note','Question') or p_type is null or p_offset is null or p_offset not between 0 and 100000 then raise exception 'Invalid page';end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.is_pinned desc,x.created_at desc,x.id desc),'[]') from (
 select p.id,p.room_id,p.subject,i.username as author_name,p.type,p.title,p.body,p.is_pinned,p.is_locked,p.is_hidden,p.is_archived,
 (select count(*) from public.study_room_replies r join smartbridge_private.community_identity ri on ri.user_id=r.author_id and ri.username is not null where r.post_id=p.id and r.moderation_status='approved') as reply_count,
 p.upvotes,p.created_at,p.updated_at,p.moderation_status,p.author_id=auth.uid() as is_mine
 from public.study_room_posts p join smartbridge_private.community_identity i on i.user_id=p.author_id and i.username is not null
 where p.room_id=p_room and not p.is_archived and (p_type='all' or p.type=p_type)
 and (smartbridge_private.is_admin(auth.uid()) or p.author_id=auth.uid() or (p.moderation_status='approved' and not p.is_hidden))
 order by p.is_pinned desc,p.created_at desc,p.id desc limit 20 offset p_offset)x);
end;$$;
create function public.study_post_page_v1(p_room text,p_type text default 'all',p_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_post_page_v1($1,$2,$3)$$;
revoke all on function smartbridge_private.study_post_page_v1(text,text,integer),public.study_post_page_v1(text,text,integer) from public,anon,authenticated;
grant execute on function smartbridge_private.study_post_page_v1(text,text,integer),public.study_post_page_v1(text,text,integer) to authenticated;
create function smartbridge_private.study_reply_page_v1(p_post uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.study_room_posts p join smartbridge_private.community_identity i on i.user_id=p.author_id and i.username is not null where p.id=p_post and smartbridge_private.can_read_study_room(p.room_id) and not p.is_archived and (smartbridge_private.is_admin(auth.uid()) or p.author_id=auth.uid() or (p.moderation_status='approved' and not p.is_hidden))) then raise exception 'Post unavailable' using errcode='42501';end if;
 if p_offset is null or p_offset not between 0 and 100000 then raise exception 'Invalid page';end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at,x.id),'[]') from (
 select r.id,r.post_id,i.username as author_name,r.body,r.moderation_status,r.created_at,r.author_id=auth.uid() as is_mine
 from public.study_room_replies r join smartbridge_private.community_identity i on i.user_id=r.author_id and i.username is not null
 where r.post_id=p_post and (r.moderation_status='approved' or r.author_id=auth.uid() or smartbridge_private.is_admin(auth.uid()))
 order by r.created_at,r.id limit 50 offset p_offset)x);
end;$$;
create function public.study_reply_page_v1(p_post uuid,p_offset integer default 0) returns jsonb language sql stable security invoker set search_path='' as $$select smartbridge_private.study_reply_page_v1($1,$2)$$;
revoke all on function smartbridge_private.study_reply_page_v1(uuid,integer),public.study_reply_page_v1(uuid,integer) from public,anon,authenticated;
grant execute on function smartbridge_private.study_reply_page_v1(uuid,integer),public.study_reply_page_v1(uuid,integer) to authenticated;

-- Old reviewer clients must not leak stored historical legal names while compatibility is evaluated.
create or replace function smartbridge_private.study_moderation_queue() returns jsonb language plpgsql security definer set search_path='' as $$
declare queue jsonb;
begin
 queue:=smartbridge_private.study_control_centre(null,0);
 return jsonb_build_object('posts',queue->'posts','replies',queue->'replies','reports',queue->'reports');
end;$$;

create function smartbridge_private.reveal_study_report_identity_v1(p_report uuid,p_purpose text,p_justification text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reviewer uuid:=auth.uid();actor uuid;target public.users;
begin
 if not smartbridge_private.admin_role_matches(reviewer) or not smartbridge_private.verified_admin_session() then raise exception 'Verified full administrator required' using errcode='42501';end if;
 if p_purpose is null or p_purpose not in ('safeguarding','formal_complaint','security_incident','legal_request') or length(trim(coalesce(p_justification,''))) not between 10 and 250 then raise exception 'Recorded review purpose required';end if;
 select case when r.reply_id is null then p.author_id else e.author_id end into actor
 from smartbridge_private.study_room_reports r join public.study_room_posts p on p.id=r.post_id left join public.study_room_replies e on e.id=r.reply_id and e.post_id=p.id where r.id=p_report;
 if actor is null then raise exception 'Report identity unavailable' using errcode='42501';end if;
 select * into target from public.users u where u.id=actor;
 if target.id is null then raise exception 'Report identity unavailable' using errcode='42501';end if;
 insert into smartbridge_private.community_identity_reveal_events(scope,case_id,reviewer_id,target_id,purpose,justification) values('study',p_report,reviewer,target.id,p_purpose,trim(p_justification));
 return jsonb_build_object('account_id',target.id,'full_name',target.full_name,'email',target.email);
end;$$;
create function public.reveal_study_report_identity_v1(p_report uuid,p_purpose text,p_justification text) returns jsonb language sql security invoker set search_path='' as $$select smartbridge_private.reveal_study_report_identity_v1($1,$2,$3)$$;
revoke all on function smartbridge_private.reveal_study_report_identity_v1(uuid,text,text),public.reveal_study_report_identity_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function smartbridge_private.reveal_study_report_identity_v1(uuid,text,text),public.reveal_study_report_identity_v1(uuid,text,text) to authenticated;
