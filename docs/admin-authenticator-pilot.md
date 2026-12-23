# Administrator authenticator pilot

This candidate adds a role-protected setup page; it does **not** enforce privileged API access at assurance level 2 yet. It must not be described as mandatory MFA or certified security.

## Owner enrollment and recovery acceptance
1. Use the SmartBridge administrator account, not the Supabase dashboard account. Keep all TOTP setup keys and one-time codes private. Enroll a primary and independent backup authenticator.
2. From a fresh sign-in, verify each device independently. A second copy on the same phone is not independent recovery. Do not use a screenshot or share a secret with support.
3. Rehearse recovery while the primary is unavailable: verify the backup, enroll a replacement, verify the replacement from fresh sign-in, and retire the lost factor. Do not remove the last verified factor. If both devices are lost, use a separately reviewed, owner-controlled incident process; no password-only or support bypass is provided.
4. Complete server-side authorization audit and staging tests before required enforcement. Authenticator enrollment alone does not protect existing database functions or privileged endpoints. The server must check both current role and AAL2 where required. Service credentials remain isolated; a learner with AAL2 is not an admin. Revoked staff may not regain privileges with MFA.

## Release gate for mandatory enforcement
- Inventory privileged table/RLS boundaries, fixed-permission functions, storage, Edge handlers, feature toggles, staff delegation and moderation. Use verified JWT/session claims, not client metadata or UI status. Preserve ordinary learner and tutor journeys. Scope staff permissions independently.
- Verify fresh password/recovery sessions cannot exercise the protected action, verified current authorized sessions can, unprivileged sessions with MFA cannot, and revocation takes effect.
- Validate recovery and rollback with disposable data; schedule owner enrollment only after the pilot itself passes. No automatic production enrollment or enforcement.

Official references: [Supabase app TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp), [MFA enforcement](https://supabase.com/docs/guides/auth/auth-mfa), [OWASP MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).
