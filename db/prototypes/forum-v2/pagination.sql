-- Disposable-only experiment; not a production migration.
-- All cursor components are derived from the same total, descending order.
-- Legacy null timestamps are sorted by a fixed timestamp rather than omitted.
create function smartbridge_private.forum_page_v2(
 p_category text default null,p_search text default null,p_limit integer default 40,
 p_before_pin boolean default null,p_before_at timestamptz default null,p_before_id uuid default null,p_post uuid default null
) returns table(id uuid,title text,body text,category text,university_tag text,author_name text,created_at timestamptz,comment_count bigint,likes bigint,viewer_liked boolean,is_mine boolean,is_pinned boolean,is_answered boolean,sort_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 51 or length(coalesce(p_search,''))>120 or
 not ((p_before_pin is null and p_before_at is null and p_before_id is null) or (p_before_pin is not null and p_before_at is not null and p_before_id is not null)) then raise exception 'Invalid forum page';end if;
 return query select p.id,p.title,p.body,p.category,p.university_tag,smartbridge_private.forum_member_name(p.author_id),p.created_at,
 (select count(*) from public.forum_comments c where c.post_id=p.id::text and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(c.author_id)),
 coalesce(p.likes,0)::bigint,coalesce((select u.email=any(p.liked_by) from public.users u where u.id=auth.uid()),false),
 coalesce(p.author_id=auth.uid(),false),coalesce(p.is_pinned,false),(coalesce(p.is_solved,false) and exists(select 1 from public.forum_comments answer where answer.id=p.solved_comment_id and answer.post_id=p.id::text and answer.is_removed is not true and answer.is_hidden is not true and smartbridge_private.forum_named_author(answer.author_id))),coalesce(p.created_at,'1970-01-01T00:00:00Z'::timestamptz)
 from public.forum_posts p where p.is_removed is false and p.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and
 (p_post is null or p.id=p_post) and
 (p_category is null or p.category=p_category) and (p_search is null or position(lower(p_search) in lower(p.title||' '||p.body))>0)
 and (p_before_id is null or (coalesce(p.is_pinned,false),coalesce(p.created_at,'1970-01-01T00:00:00Z'::timestamptz),p.id)<(p_before_pin,p_before_at,p_before_id))
 order by coalesce(p.is_pinned,false) desc,coalesce(p.created_at,'1970-01-01T00:00:00Z'::timestamptz) desc,p.id desc limit p_limit;
end;$$;
revoke all on function smartbridge_private.forum_page_v2(text,text,integer,boolean,timestamptz,uuid,uuid) from public,anon,authenticated;
grant execute on function smartbridge_private.forum_page_v2(text,text,integer,boolean,timestamptz,uuid,uuid) to authenticated;
create function public.forum_page_v2(p_category text default null,p_search text default null,p_limit integer default 40,p_before_pin boolean default null,p_before_at timestamptz default null,p_before_id uuid default null,p_post uuid default null)
returns table(id uuid,title text,body text,category text,university_tag text,author_name text,created_at timestamptz,comment_count bigint,likes bigint,viewer_liked boolean,is_mine boolean,is_pinned boolean,is_answered boolean,sort_at timestamptz)
language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_page_v2($1,$2,$3,$4,$5,$6,$7)$$;
revoke all on function public.forum_page_v2(text,text,integer,boolean,timestamptz,uuid,uuid) from public,anon,authenticated;
grant execute on function public.forum_page_v2(text,text,integer,boolean,timestamptz,uuid,uuid) to authenticated;

create function smartbridge_private.forum_reply_page_v2(p_post uuid,p_limit integer default 51,p_before_at timestamptz default null,p_before_id uuid default null)
returns table(id uuid,body text,author_name text,created_at timestamptz,is_best_answer boolean,likes bigint,viewer_liked boolean,is_mine boolean,sort_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not smartbridge_private.forum_member_allowed(auth.uid()) then raise exception 'Active forum member required' using errcode='42501';end if;
 if p_post is null or p_limit is null or p_limit not between 1 and 101 or (p_before_at is null)<>(p_before_id is null) then raise exception 'Invalid reply page';end if;
 return query select c.id,c.body,smartbridge_private.forum_member_name(c.author_id),c.created_at,coalesce(c.is_best_answer,false),coalesce(c.likes,0)::bigint,
 coalesce((select u.email=any(c.liked_by) from public.users u where u.id=auth.uid()),false),coalesce(c.author_id=auth.uid(),false),coalesce(c.created_at,'1970-01-01T00:00:00Z'::timestamptz)
 from public.forum_comments c join public.forum_posts p on p.id::text=c.post_id where p.id=p_post and p.is_removed is false and p.is_hidden is not true and c.is_removed is not true and c.is_hidden is not true and smartbridge_private.forum_named_author(p.author_id) and smartbridge_private.forum_named_author(c.author_id)
 and (p_before_id is null or (coalesce(c.created_at,'1970-01-01T00:00:00Z'::timestamptz),c.id)<(p_before_at,p_before_id))
 order by coalesce(c.created_at,'1970-01-01T00:00:00Z'::timestamptz) desc,c.id desc limit p_limit;
end;$$;
revoke all on function smartbridge_private.forum_reply_page_v2(uuid,integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function smartbridge_private.forum_reply_page_v2(uuid,integer,timestamptz,uuid) to authenticated;
create function public.forum_reply_page_v2(p_post uuid,p_limit integer default 51,p_before_at timestamptz default null,p_before_id uuid default null)
returns table(id uuid,body text,author_name text,created_at timestamptz,is_best_answer boolean,likes bigint,viewer_liked boolean,is_mine boolean,sort_at timestamptz)
language sql stable security invoker set search_path='' as $$select * from smartbridge_private.forum_reply_page_v2($1,$2,$3,$4)$$;
revoke all on function public.forum_reply_page_v2(uuid,integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.forum_reply_page_v2(uuid,integer,timestamptz,uuid) to authenticated;
