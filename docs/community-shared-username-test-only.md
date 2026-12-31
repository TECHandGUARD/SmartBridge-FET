# SmartBridge FET — shared community username (test-only review)

Tech and Guard (Pty) Ltd • Lead developer and founder: Anele Qamata

**NOT A RELEASE OR PRODUCTION MIGRATION.** This draft is intentionally directed at an unhosted QA base, and its Amplify build fails before packaging. The SQL is under `db/prototypes`, not `supabase/migrations`. Never merge/deploy this draft to main; prepare a separately reviewed release after acceptance and owner approval.

## Approved design

- One explicitly chosen, unique case-insensitive community username across Forum and Study Rooms. No fabricated nickname, legal-name or email fallback. Existing contributions without a claimed handle are held from the new member view, not deleted. Historic stored identities are not rewritten.
- Preserve the current Study Room membership boundary. A parent can participate voluntarily in the signed-in Forum but does not thereby gain learner Study Room access.
- A member sees the author username and their own ownership flag. An assigned moderator receives the case item and a stable, opaque account reference; scope-specific staff permissions are separate. Only a full administrator with a presently verified Auth MFA session may reveal the minimum case identity (ID, name and email) with a recorded purpose and reason.
- Study room posts/replies publish immediately under eligibility, quota and membership rules. Images retain enabled-by-default private sharing, maximum three per contribution, each strictly less than 1 MB, and the audited financial lock/unlock. Locking stops new images/peer downloads, not text. No unconditional paid upgrade.
- A pseudonym is still linked personal information. It cannot redact contact details someone types or puts in an image; report/removal remains necessary. The legal basis for child participation, retention, support and safety exception process still need owner/Information Officer review.

## Test evidence and limitations

Isolated SQL passed against the reconstructed exact live history and repository baseline (the PGlite Auth catalog is synthetic). Local browser fixtures use a synthetic API; genuine local Auth/REST/Storage/MFA and old-tab cutover will run in a dedicated disposable CI job. No actual learner records, payments, email, provider AI, or production writes are part of these tests. The exact live session-check helper is mirrored into the disposable native fixture without changing the production MFA setting.

## Release sequencing (requires separate review)

1. Compare current migrations, ACLs, functions, publications, current Amplify application and Edge hashes. Reconcile migration history without replaying historical changes. Confirm operational moderation coverage and asset budgets; no signed-in production test accounts.
2. Add shared registry and safe APIs without prematurely revoking legacy reads. The existing clients and API cannot safely receive new username-only write behavior before a compatible release. Design a coordinated, short community-only maintenance/refresh window; verify old clients fail closed rather than restore raw identity access. The test-only additive phase demonstrates legacy Forum compatibility, not a zero-interruption Study Room release.
3. Verify the compatible frontend and Edge bundle in isolated services, including previously opened mobile tabs and account switches. Verify the same unchanged permissions on all other dashboards. Use exact least-privilege raw grants/realtime publication cutover only after separate approval. Old cached data cannot be recalled. Do not revert to an identity-revealing client or restore raw permissions.
4. Verify actual owner-approved cutover catalog and public static assets; report the real deployment status. Scope any legacy account deletion constraints and retention independently; do not silently destroy historical evidence, nor claim legal compliance until reviewed.

## Research references

- [OWASP Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- [Information Regulator guidance on children's information](https://www.inforegulator.org.za/wp-content/uploads/2020/07/GuidanceNote-Processing-PersonalInformation-Children-20210628-1.pdf)
- [Supabase database functions](https://supabase.com/docs/guides/database/functions)
- [Supabase Realtime Postgres changes](https://supabase.com/docs/guides/realtime/postgres-changes)
- [Amplify Hosting web previews](https://docs.aws.amazon.com/amplify/hosting/userguide/pr-previews.html)
