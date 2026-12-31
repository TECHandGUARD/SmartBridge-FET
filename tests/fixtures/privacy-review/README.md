# Super-admin account request review — fictional prototype

For review of SmartBridge FET current-main d37063b52904dcae601cd27017f927223fd0985e, informed by draft #212's explicit partial inventory and accessible review concepts. Not a production feature and not connected to the application routes, auth, RPCs or storage. This fixture is deliberately under tests and does not belong in a deployed build.

One fictitious case, DEMO-014. All displayed counts, evidence, selections and checks are made-up. No real user identity, data or execution. Completing the mock checklist produces only a review receipt with executionAuthorized false; no account can be deleted, deactivated or inspected through this fixture. Reset discards all temporary state. Do not interpret this mock as an authorization check or evidence of actual erasure.

Prerequisites before any app integration: approved identity and authority handling, policy/retention matrix, full linked record and provider scope, role-based server authorization; independent safety review and exact synthetic integration tests. Port the established review-only panel concepts on fresh main rather than merging the old QA-only #212. Keep the existing user request intake intact. Any actual account/data fulfilment is a distinct authorized service with independent verification and auditable outcomes, not browser-side database deletion. Payments stay untouched. No deployment, account changes or store submission.

Checks from repository root after applying this fixture-only patch:
- node --test tests/fixtures/privacy-review/model.test.mjs
- node_modules/.bin/esbuild tests/fixtures/privacy-review/render.test.jsx --bundle --platform=node --format=cjs --outfile=/tmp/smartbridge-privacy-review-render.cjs
- node /tmp/smartbridge-privacy-review-render.cjs

Actual runs: 14/14 pure model tests and synthetic static React markup checks passed. Real browser interactivity and device accessibility, server authorization, retention, and fulfilment remain unverified. Existing browser installation lacks its Chromium executable; do not infer an end-to-end pass. This fixture is deliberately not included in the ordinary test script.

Browser harness: `node tests/fixtures/privacy-review/browser.test.cjs`. Uses isolated, localhost-only bundled fictional React view, generated Tailwind CSS (external font import omitted), no app routing or API endpoints. Playwright Chromium at 320, 390 and 1440 checks blocked review, unknown vs zero, wrong reference and missing retention evidence, cancellation/reset, successful keyboard submission, receipt and reset focus, no overflow, empty browser storage, no external requests or write requests. Browser binary unavailable locally. Bundle/CSS generated successfully; actual browser assertions remain pending.
