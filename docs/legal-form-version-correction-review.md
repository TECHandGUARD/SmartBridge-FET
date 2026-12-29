# Four signature form version corrections — legal reviewer decision required

**Review-only files. Do not merge, publish, apply or activate.** These are separate candidate records and are deliberately not placed in the canonical published catalogue or regenerated public PDFs.

Source `488aa7c556fc91abf129aa8be559a9455a7705f6` and historical `38f32265f697e752491a45f2a7b86b89615ab14b` contain identical content for all four v2.1 templates. Each header says 2.1 but its signing record says 2.0. Proposed new version **2.2** corrects the disagreement consistently and avoids mutating previously accepted v2.1 versions.

## Exact redline for each form (two line changes only)

```diff
-Version 2.1 | Terms effective 17 October 2026 | Contact details corrected 23 December 2026
+Version 2.2 | Terms effective 17 October 2026 | Contact details corrected 23 December 2026
-- Version read: 2.0
+- Version read: 2.2
```

No changes to effective-date statement, party, rights, obligations, risk notice, scope, signer capacity, competent-person fields, role audience or document applicability. The candidate metadata records 2.2 while historical acceptance records and original document bytes remain untouched. A corrected *version identifier* does not prove legal review, signing capability, or reacceptance. The legal reviewer must determine the actual effective/publication date and any new notice/reacceptance requirements before publication; the existing effective-date wording is retained solely for an accurate minimal comparison, not to assert retroactive effectiveness.

## Exact content fingerprints (UTF-8 SHA-256, no file attachment)

| Document key | Audience | v2.1 source SHA-256 | v2.2 candidate SHA-256 |
|---|---|---|---|
| guardian_consent | parent | `bd6d26be74d26d647a1032a6e34a120e66306fed555a268a55f9a9775a83406c` | `234c0ec50481fc0fca8070a4602a4ba786c746a6f58e9a11498401dc50af8b17` |
| indemnity_parent | parent | `3a42bbf7ede76463010c7ad7567f3035a1755af3b6fe48fb52ba349c4724aa4e` | `e218cdfada23e9dee16aa0341f5cc7c46d707422cb2e00b4ca4516101a75babc` |
| indemnity_student | student | `0fa8a066858324019e67dd88b019c0c4d0b4fdfe9dbf4a0a84fd2076ce4ef9c3` | `892607885a6fcdcd5465b4e7c039a8ea14cb89b4aa9dd6cc76cc42406e549ca5` |
| indemnity_tutor | tutor | `61df9f04bee14648ebc9e95085d854eb462e98e3554ae46308465c641ed6c39e` | `05d7ae37d9fa9e7c94c587afa0eef2711388c8c43f9585878b59350e22ec479a` |

The machine-readable candidate is `legal/review/2026-12-28-signature-version-correction.json`. These are source text hashes; the hosted catalog includes an optional attachment hash in its digest and must be independently verified before approval. Never attach a different PDF or claim equality unless hashes, exact rendered text, and version are checked.

## Review decisions

- Approve or reject each exact v2.2 document/hash and its minimal redline individually.
- Confirm the corrected effective/publication dates, current approved text, rights and obligations, and whether/when an existing v2.1 signatory or acceptor must review v2.2. Do not silently migrate acceptance or signature evidence.
- Confirm the legally sufficient signature method and capacity/identity safeguards (including any statutory advanced-signature requirement). Adult tutor signing draft #243 cannot establish adulthood/identity merely using self-declaration and confirmed email; minor/guardian/parent activation remains outside that draft.
- Confirm disclosure, retention, deletion/legal hold and download access policies. Verify all physical-device rendering and downloadable copy equivalence. Generate and separately approve actual PDFs if intended, then calculate exact attachment-inclusive database hashes.
- Only after distinct reviewer approval of exact content and owner-controlled deployment authorization should a new, explicitly scoped migration publish versions. Existing supplied consent and name review remain separate from signing. No production changes authorized by this draft.

Primary authority: [Electronic Communications and Transactions Act](https://www.gov.za/sites/default/files/gcis_document/201409/a25-02.pdf) (ss13,15–16), [POPIA](https://www.justice.gov.za/legislation/acts/2013-004.pdf) (retention/security/capacity), and applicable CPA disclosures. This is not independent legal advice or approval.
