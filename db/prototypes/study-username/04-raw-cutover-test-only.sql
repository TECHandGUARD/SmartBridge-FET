revoke select(author_id,author_name,subject,type,title,body,is_pinned,is_locked,reply_count,upvotes,created_at,updated_at) on public.study_room_posts from authenticated;
revoke select(id,post_id,author_id,author_name,body,moderation_status,created_at) on public.study_room_replies from authenticated;
do $$declare rel text;begin
 foreach rel in array array['study_room_posts','study_room_replies'] loop
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=rel) then execute format('alter publication supabase_realtime drop table public.%I',rel);end if;
 end loop;
end$$;
