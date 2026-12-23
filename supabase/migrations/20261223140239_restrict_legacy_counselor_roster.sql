-- Legacy counselor rows contain full learner rosters, not just a counselor's contact details.
-- Learner-facing access uses the existing account-scoped get_counselor_sharing_requests RPC.
-- Preserve authorized counselor and administrator access to their legacy profile; no records removed.
drop policy if exists "Students can view counselor" on public.school_counselors;
create policy "Counselor or admin reads legacy counselor profile" on public.school_counselors
for select to authenticated
using (auth.uid() = counselor_id or public.is_admin(auth.uid()));
