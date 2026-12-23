-- Retire direct client access to unused legacy discussion tables.
-- The active forum uses forum_posts/forum_comments; no rows are deleted.
revoke all privileges on table public.discussion_posts, public.discussion_answers from public, anon, authenticated;
create policy "No direct client access to legacy discussions"
on public.discussion_posts as restrictive for all to anon, authenticated
using (false) with check (false);
create policy "No direct client access to legacy discussion answers"
on public.discussion_answers as restrictive for all to anon, authenticated
using (false) with check (false);
