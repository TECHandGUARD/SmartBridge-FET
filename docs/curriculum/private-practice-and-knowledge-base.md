# Private learner quizzes and the DBE knowledge base

## Source inventory and isolated verification

The [source manifest](dbe-fet-source-manifest.json) matches all 15 subjects currently offered by SmartBridge (45 exact grade/subject pairs). It records 15 FET CAPS references and 45 grade-specific annual teaching plans, including the revised Grade 11 Physical Sciences plan for 2027. It is not a claim that the app offers every subject in the national FET catalogue.

The entries were selected from the DBE's official FET CAPS and ATP indexes and checked against its 2027 retention circular. History uses the published English CAPS PDF, not the consultation draft. All 60 download links returned readable PDFs. Each manifest row records the source URL, page count and the fingerprint of the copy checked. Please review permitted use, whether a newer circular supersedes the document, and exact grade metadata before uploading to any hosted service.

The local test script checks the PDFs using pdftotext, creates a disposable PostgreSQL database, loads page-level excerpts, and verifies the application's existing grade/subject search function. It does not authenticate to a hosted database or upload files. The test keeps full multi-grade policy PDFs as unscoped umbrella references instead of making their Grade 11/12 pages eligible for a Grade 10 query. The grade-specific official teaching plans supply the exact-grade indexed evidence. Full CAPS policy page ranges must be reviewed and assigned to the relevant grades before offering those pages in exact-grade searches.

Run `node scripts/check-dbe-knowledge-local.mjs <verified-pdf-directory>`. Files must be named `<subject-code>-caps.pdf` and `<subject-code>-atp-<grade-number>.pdf` and match manifest fingerprints. The 60-document run produced 2,962 excerpts, verified 45 exact subject/grade pairs, found Grade 10 factorisation, and verified that grade mismatch and irrelevant search return no evidence.

## Learner experience

- A signed-in learner can start a private three-question quiz from Practice Quiz. It uses the learner's selected grade and subject and uses a topic named by the learner. The explanation appears after an answer, and the score is local to the session, not written to learner records or published.
- The generator uses indexed evidence first. If it cannot find suitable indexed curriculum material, it tries web research. For this quiz path, only structured citations from the official DBE website are accepted; a mixed or unverified source set is rejected. AI output is labelled as indexed- or web-assisted practice, not a CAPS-certified assessment. A quiz with insufficient evidence is not generated from general model knowledge. Published quizzes remain accessible.
- Tutor AI drafts remain a separate, unpublished review workflow. This change does not change the study assistant's existing broader web fallback. No learner name, profile or conversation history is sent with the private quiz search. The free-text topic can still contain personal information; the panel tells learners to enter the topic only, and the existing research sanitiser masks common contact details.
- Mocked browser and function tests verify source order, the DBE-only fallback, rejected unrelated sources, question-by-question explanations, scoring and no quiz result writes. They do not establish live provider availability, independent correctness of every answer or approval for formal assessment.

## Hosted import and acceptance gate

No isolated hosted SmartBridge branch was available in the inspected project. Keep the live app and storage unchanged. Once a verified R0 isolated project exists, use the existing admin CAPS upload and Learning Document Indexing tools. Preserve the official URL, permitted-use review and fingerprint separately from the storage URL. Store grade-specific ATPs with the exact supported subject name and grade; do not indiscriminately give all grades access to every page of a combined PDF. Confirm each batch finishes, verify the expected 45 grade/subject pairs, then test the real signed-in flow for indexed hit, official DBE web hit and no-evidence paths. Check a representative spread of answers and language varieties with subject teachers before publishing any formal content. No automatic deployment, live provider calls or paid resources were used for this change.
