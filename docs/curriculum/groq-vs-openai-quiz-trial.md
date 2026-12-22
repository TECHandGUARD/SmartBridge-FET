# SmartBridge FET: blinded Groq/OpenAI CAPS trial
     
**Scope:** Grade 10 Mathematics, Life Sciences, History and isiXhosa Home Language; the same retrieved CAPS excerpts, handler, instructions and output cap for both models. Test software only; no learner records, external web search, automatic publication, app writes or deployment. This is a small first comparison, not approval for all 15 subjects.
     
## What is being connected
     
The test runs [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) through SmartBridge's server-side API path in a local rehearsal. SmartBridge keeps its own sign-in; learners would not need a ChatGPT account for a server-side API integration, and the API key stays out of client code. A [ChatGPT plugin](https://developers.openai.com/plugins/deploy/connect-chatgpt) or [Sign in with ChatGPT](https://developers.openai.com/siwc/quickstart) is a separate integration, not a way to assume the company’s existing subscription covers its serving costs.
     
## R0 preflight
     
- Use local, fingerprinted official PDFs and synthetic test identities only. Do not enable data-sharing incentives, connect a live Supabase app, or use real learner records.
- Groq: verify the [Free plan](https://console.groq.com/docs/rate-limits) for a dedicated trial key. OpenAI: check [API billing](https://platform.openai.com/settings/organization/billing/overview) for active promotional credits in an isolated organization with no paid billing or auto-recharge. [Eligible plans may provide credits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions). If the credit-only arrangement cannot be verified, do not run OpenAI in R0 mode. The confirmation variables below are operator attestations; the runner does not independently verify billing.
- Use a secret environment, not chat, Git, shell arguments or a repository file, to provide the dedicated keys. No more than four attempted requests per provider and no retries or fallback models. A provider error stops further calls.
     
Use new local filenames. These artifacts are private evidence, not repository files or learner content:
     
```sh
node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
  --prepare-comparison /path/to/new-prompts.json
# The above makes no model calls.
     
SMARTBRIDGE_TRIAL_CONFIRMED_FREE=yes \
  node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
  --real-indexed /path/to/new-groq.json
SMARTBRIDGE_TRIAL_CONFIRMED_OPENAI_CREDIT_ONLY=yes \
  node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
  --openai-indexed /path/to/new-luna.json
     
node scripts/pack-caps-model-review.mjs /path/to/new-groq.json /path/to/new-luna.json \
  /path/to/new-review.json /path/to/new-model-key.json
```
     
The comparison tool requires all four rows from each model and verifies that the exact message fingerprints match. Missing drafts stay in the comparison, not silently excluded. If an upstream error prevents the full run, report the missing cases rather than declaring a winner. Provider sampling differs: both use low reasoning effort, OpenAI uses its supported default temperature, and Groq uses the application's existing temperature. Record raw usage and billed totals separately from the reviewer packet. Share only the reviewer packet with approved reviewers; keep the mapping and usage private until decisions are locked.
     
## What counts as a win
     
Have each reviewer solve the questions before looking at their keys. They should confirm exactly one correct answer, sound explanations, grade/topic fit, page-level support, and whether the final task tests the same skill in a new way. First-language fluency is independently checked for isiXhosa Home Language. Reject any quiz with a wrong key, misleading content, unsupported curriculum claim or a missing prerequisite source. Failures and retries belong in the cost numerator; only approved quizzes count in the denominator. With zero approvals, report “no viable result,” not a price.
     
Compare approved quizzes per planned attempt and **cost per approved quiz** (actual billed spend, and projected paid usage valued at standard rates even if the pilot is free). Keep scoring blind, record disagreements, and compare separately by subject. Four matched cases are a diagnostic; do not conclude either model is better overall or enable learner-facing generation from this trial alone.
