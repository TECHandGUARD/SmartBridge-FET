-- Only in isolated disposable integration fixture. Production cutover requires approved coordinated release.
revoke all on table public.forum_posts, public.forum_comments from anon,authenticated;
revoke execute on function public.submit_forum_comment(uuid,text,uuid), smartbridge_private.submit_forum_comment(uuid,text,uuid) from public,anon,authenticated;

-- In the later cutover only, stop raw forum WAL publication (never touch other tables/pubs).
do $$declare r record;begin
 for r in select schemaname,tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('forum_posts','forum_comments') loop
  execute format('alter publication supabase_realtime drop table %I.%I',r.schemaname,r.tablename);
 end loop;
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('forum_posts','forum_comments')) then raise exception 'Raw forum publication remains';end if;
end$$;
