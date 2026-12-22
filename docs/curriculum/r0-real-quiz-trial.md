# R0 indexed real-model trial without production or hosted Supabase

The isolated PostgreSQL database can already search genuine DBE documents for all 45 grade/subject pairs. The private quiz handler can be run directly against it. This lets the team test a real model on indexed evidence **before** obtaining hosted test infrastructure. It does not validate the deployed auth, hosted storage/indexing, or the provider's browser-search path.

## Cost and data conditions

- Groq lists GPT-OSS 120B under its [Free Plan limits](https://console.groq.com/docs/rate-limits). Check the actual trial organisation's plan and current usage limits first; advertised limits are not an account guarantee. Do not upgrade or run against a billed project. Don't reuse a SmartBridge production credential.
- The runner accepts a dedicated key only when the operator explicitly confirms the Groq project was verified as Free. It sends no real accounts, names, grades linked to people or learner responses: only four fixed subject/topic cases and public DBE excerpts. A temporary PostgreSQL database and synthetic learner identity stay local. The transport permits a single attempt per subject and a maximum of four requests, spaced at least seven seconds apart; it stops after a provider HTTP or network error. It does not use internet search, even if the normal application would.
- The evidence JSON is local, newly created with owner-only permissions, and contains draft model questions, explanations and citations only for cases which meet the technical checks. It does not copy the key or raw provider failures. Do not publish it or treat it as moderated content. Keep normal CI offline.

## Run when the approved Free key is available

From a trusted local shell in the checkout, download the reviewed public DBE corpus and run the offline suite:

    node scripts/fetch-dbe-pilot-corpus.mjs /path/to/local-dbe-pdfs
    node scripts/check-dbe-knowledge-local.mjs /path/to/local-dbe-pdfs

Create a dedicated key in the verified Free organisation. Store it in the isolated environment's approved secret mechanism (never GitHub, chat or command history). In bash, an operator running this on their computer can supply a temporary secret via a hidden terminal prompt:

    read -r -s -p 'Dedicated Groq Free trial key: ' SMARTBRIDGE_TRIAL_GROQ_KEY
    printf '\n'
    export SMARTBRIDGE_TRIAL_GROQ_KEY
    SMARTBRIDGE_TRIAL_CONFIRMED_FREE=yes node scripts/check-dbe-knowledge-local.mjs /path/to/local-dbe-pdfs --real-indexed /path/to/new-local-review-evidence.json
    unset SMARTBRIDGE_TRIAL_GROQ_KEY

A technical pass requires the exact private mode, three questions, a fresh transfer task, and matching indexed source pages. A failed response is not retried or re-labelled as a successful quiz. A subject teacher must independently check every draft and cited page before it informs release readiness.

## Still required before release

- Run the real indexed-only pilot first, in Mathematics, Life Sciences, History and isiXhosa HL. Use the [teacher kit](learner-mlp-trial-kit.md) and bilingual review.
- Verify [Groq browser search](https://console.groq.com/docs/tool-use/built-in-tools/browser-search) availability and cost in an isolated account before any real web-assisted request. Continue testing that path with simulated responses until that check passes.
- Use a verified isolated hosted environment and synthetic accounts to test deployed authentication, the indexed and web fallback paths, and learner usability. These checks cannot be replaced by the local run. Do not merge, release flags or deploy until the agreed evidence gate is met. All 15 subjects remain in scope.
