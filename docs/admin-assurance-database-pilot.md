# Database second-factor pilot

This is a draft, isolated experiment. The database requirement is off by default; do not enable or deploy it simply because the setup page or the tests pass.

## Boundaries tested

- A request must belong to the current, enabled administrator before it can obtain the full administrator capability. When the owner-controlled requirement is on, the verified Auth assurance claim must also be level 2.
- Password-only and password-recovery sessions can read their own administrator assurance status for the setup workflow, but cannot exercise the tested protected database capabilities. User-editable metadata cannot grant assurance.
- A scoped staff account retains only its assigned capabilities; a promoted administrator cannot fall back to an old staff assignment to get around the second-factor gate.
- Financial configuration functions use the same central gate. Tests change only synthetic values in disposable services; no payment, live gateway or production billing is touched.
- An ordinary learner who has MFA does not acquire administrator privileges.
- A prior verified session does not override a disabled account.

The production migration contains no client-callable setter for the enforcement requirement. The service-only test toggle is injected solely into the disposable test database. It must not appear in a production migration.

## Before enforcement

1. Reconcile deployed database objects and migration history against reviewed source. Inventory every privileged policy, function, storage operation, and Edge handler, including code that checks the role directly instead of calling the central helper.
2. Complete the server/Edge assurance boundary and UI navigation to the authenticator challenge. A visual gate alone is not a security boundary.
3. Verify ordinary learner/tutor/parent and assigned staff workflows; decide whether separate staff MFA is required before staff receive sensitive access.
4. Enroll the administrator's independent primary and backup factors. Rehearse recovery from a fresh sign-in before activating the requirement.
5. Activate only through an explicit reviewed owner-controlled change, with a tested recovery and rollback plan. Keep operational release evidence separate from public source.

Neither this draft nor the optional authenticator setup page constitutes complete mandatory administrator MFA.
