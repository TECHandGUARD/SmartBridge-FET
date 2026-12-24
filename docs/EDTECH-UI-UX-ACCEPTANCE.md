# SmartBridge FET | EdTech design acceptance (24 December 2026)

Tech and Guard (Pty) Ltd — Anele Qamata, Founder, Director and Lead Developer.

## Testable design standard
- WCAG 2.2 AA is the accessibility target, not a conformance or legal certification. Reflow at 320 CSS px, 200% text sizing, focus visibility, logical keyboard order, accessible name/role/value, and contrast. Main mobile actions aim for 44 CSS px targets. Do not treat automated checks as proof of complete accessibility.
- Use CAST UDL 3.0 to support diverse means of engagement, representation and learner agency. Explain the next academic action; distinguish practice from assessed mastery; protect private data and provide actionable feedback.
- South African mobile-first design must account for limited data, interrupted connectivity and older devices. Keep queues bounded, recover from failed actions and avoid unnecessary media or dependencies.
- Separate action, evidence, approval and settlement in financial and privacy review workflows. An approval is not a payment. Usable error and recovery states must preserve authorization boundaries.
- Maintain original brand identity, restrained motion respecting user preferences, visual hierarchy, consistent text labels and surfaces, and responsive typography in both light and dark themes.

## Proof scope
This draft is a synthetic isolated QA proof, not a production migration or deployable release. It builds on the guarded privacy-review proof, which remains independent from the Yoco proof. Automated role tests exercise learner, parent, tutor, administrator, counselor and staff at 320, 390, 768 and 1440 CSS px. They verify primary nav labels, touch target size, notification control hit testing, normal and enlarged text reflow, and sample teacher journey. At 390px, axe checks complete dashboard states in both themes and reports unverified contrast results for manual review. Privacy fixture uses 25 synthetic requests; it verifies case review focus, scoped identity inspection and hide, checklist acknowledgement recovery, and no data deletion or provider action. The separate Yoco candidate is not included in this draft.

## Primary sources
- W3C [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- CAST [Universal Design for Learning 3.0](https://udlguidelines.cast.org/more/about-guidelines-3-0/)
- Statistics South Africa [General Household Survey 2025](https://www.statssa.gov.za/publications/P0318/P03182025.pdf)
- GOV.UK Service Manual [Form validation](https://design-system.service.gov.uk/patterns/validation/) and [multi-task completion](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/)
- [Core Web Vitals](https://web.dev/articles/vitals) and [axe-core testing limitations](https://github.com/dequelabs/axe-core)

Manual screen-reader, physical device, varied network and consented task observation remain necessary. Do not expand child data collection, account permissions, provider transfers or external communications during this QA.

## Manual comprehension and recovery gate
Use disposable synthetic requests with a consenting adult owner/operator on a separate test system. Do not show actual learner names, real finances or production credentials.
1. Ask the participant to review a pending synthetic refund/payout, approve it and say in their own words what happened and what remains. Pass only if they understand that approval authorizes a separate verified financial process, not a transfer.
2. Inject a committed decision with a lost acknowledgement. The screen must clear stale rows and reread current state before the user could retry. The participant should inspect refreshed pending and approved-not-settled views instead of assuming a missing request means money moved.
3. Ask the participant to review a synthetic account deletion request. They must explain that case review and checklist are not account deletion, and that a later authorized process is distinct.
4. Repeat with keyboard and a real screen reader; verify focus restoration, announcement clarity and code paste for MFA without weakening authentication. Test physical phone/tablet and constrained connection, without real users or provider actions.
Record independent observed completion, ambiguity, recovery steps and blockers. This protocol is not evidence that a human has already completed the test.
