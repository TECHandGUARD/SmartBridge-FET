# SmartBridge FET security hardening evidence — 23 December 2026

## Research
Enforce authorization in the API and database, not only hidden buttons; deny by default, least privilege, object- and field-level controls, positive and negative tests. See [OWASP access control](https://top10proactive.owasp.org/the-top-10/c1-accesscontrol/), [OWASP developer checklist](https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/), [Supabase API exposure](https://supabase.com/docs/guides/api/securing-your-api), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [function permissions](https://supabase.com/docs/guides/database/functions) and [column privileges](https://supabase.com/docs/guides/database/postgres/column-level-security). South Africa's [Information Regulator children’s information guidance](https://www.inforegulator.org.za/wp-content/uploads/2020/07/GuidanceNote-Processing-PersonalInformation-Children-20210628-1.pdf) and [security compromise factsheet](https://inforegulator.org.za/2025/08/19/fact-sheet-handling-of-security-compromises/) support risk-based, continually improved safeguards. Engineering analysis, not certified legal compliance.

## Verified live metadata (no individual records accessed)
- 104 public tables, none accessible by anon/authenticated without RLS. This does not mean every RLS rule is safe.
- Four older discussion/review/rating tables permit public SELECT including email/name/identity fields. Aggregate counts all zero. Latent exposure, not evidence of disclosure.
- Current CommunityForum uses forum_posts/forum_comments. Search found the old DiscussionBoard/AnswerThread components but no active caller. No production DB function or view references the old discussion tables. Retire direct client access, preserve trusted service access; do not delete records. Verify active forum works.
- Ratings/reviews have active callers, so blanket revocation would break them. Next candidate: owner-scoped ratings, safe public anonymous review projection and aggregate star summaries, verified booking ownership, server-derived identities/authorization, moderation flags not editable by clients, authorized admin/tutor views, negative tests. Do not display learner name/email publicly.
- Legacy counselor roster is empty, broad policy remains. #151 frontend live, separately reviewed DB change confirmation cancelled, no production schema change claimed.
- Study rooms have no anon reads and membership RLS, but peer-visible author ID/name; #143 scoped aliases/images require coordinated cutover.
- Users table owner/admin RLS and existing privilege-protection trigger defend role, super-admin, premium, verified/active status, linked learner, email/id. Keep testing this boundary.
- Supabase Advisor: 34 RLS-no-policy informational notices (may be intentional private storage); one extension placement warning; one anon-callable elevated RPC (public_tutors), 28 authenticated-callable elevated RPCs; leaked-password protection warning. Callable does not establish exploitation: audit function authorization, fixed search_path, grants and returned fields, including admin RPC denial from ordinary users. See [advisor guidance](https://supabase.com/docs/guides/observability/advisors). Do not upgrade plans without founder approval.

## Release gates
1. Synthetic learner A/B, parent linked/unlinked, tutor, assigned/unassigned/revoked staff, administrator and anonymous role test matrix. Verify direct API bypass denial and legitimate task completion.
2. Minimize learner data; scope consent, sharing and storage; test image visibility, type/size limits, recipient revocation and moderation.
3. Privileged accounts: MFA and recovery, distinct staff duties, no shared accounts, audited privilege grants and session revocation. Verify first; do not lock founder out.
4. Dependency, secret, and configuration review; document abuse limits, backup/restore drill and incident response; no paid changes or real records used for tests.
5. Fresh combined CI; review exact migration, production preflight, and explicit approval if prompted. Verify live authorization metadata after deployment, reconcile actual migration version; never bulk push or assume source merge applied database changes.

This candidate only disables legacy discussion API access, not active forum, ratings/reviews, counselor or Study Rooms migrations. No production mutation.
