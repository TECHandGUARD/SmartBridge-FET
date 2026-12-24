-- Only in isolated disposable integration fixture. Production cutover requires approved coordinated release.
revoke all on table public.forum_posts, public.forum_comments from anon,authenticated;
revoke execute on function public.submit_forum_comment(uuid,text,uuid), smartbridge_private.submit_forum_comment(uuid,text,uuid) from public,anon,authenticated;
