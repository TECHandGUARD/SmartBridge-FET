# SmartBridge FET: R0 Groq vs Gemma 4 quiz trial

This local tool compares Groq GPT‑OSS 120B with Gemma 4 on Cloudflare Workers AI. The OpenAI API comparison remains parked. Gemma 4 is not the Gemini API. Neither candidate is enabled for live learners.

The pilot sends the same Grade 10 prompts and official DBE excerpts for Mathematics, Life Sciences, History and isiXhosa Home Language. It uses synthetic test identities. No web search, learner data, bookings, production records, AI Gateway, automatic retries or paid subscriptions. There are at most four inference requests per provider, one per case. Groq requests are spaced at least 61 seconds apart to avoid sharing one Free token window; existing unrelated account usage can still cause an error. These are test settings, not production safeguards.

## Verify access at R0 first

1. For Groq, verify a dedicated project on the [Groq Free plan](https://console.groq.com/docs/rate-limits). In the test environment, store its key as `SMARTBRIDGE_TRIAL_GROQ_KEY`.
2. For Cloudflare, check [Workers Free and current quota](https://developers.cloudflare.com/workers-ai/platform/pricing/) and that the [Gemma 4 model](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) is available in your account. Use the [Workers AI REST API setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) to obtain the test account ID and a dedicated Workers AI token restricted to that account. Store them as `SMARTBRIDGE_TRIAL_CLOUDFLARE_ACCOUNT_ID` and `SMARTBRIDGE_TRIAL_CLOUDFLARE_TOKEN` in the isolated test environment.
3. Do not add a payment method, upgrade, enable a paid gateway, share credentials through chat, or reuse production secrets. The flags below are operator attestations, not checks of the account's billing state. Stop if Free access cannot be verified. If a quota or capacity limit is reached, reschedule instead of upgrading. Do not send provider credentials or review evidence to GitHub.

## Run and mask the results

From the repository root, with the verified DBE PDFs and new local output paths:

```sh
SMARTBRIDGE_TRIAL_CONFIRMED_FREE=yes \
  node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
    --real-indexed /path/to/groq.json
SMARTBRIDGE_TRIAL_CONFIRMED_CLOUDFLARE_FREE=yes \
  node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
    --cloudflare-indexed /path/to/gemma.json

node scripts/pack-caps-model-review.mjs /path/to/groq.json /path/to/gemma.json \
  /path/to/blind-review.json /path/to/private-provider-key.json
```

For an offline rehearsal without credentials, use `--prepare-comparison` with a new local output path. It checks retrieval and produces the four matched prompts without any provider call.

The review pack rejects mismatched prompt fingerprints, checks all four cases are represented, and keeps the provider mapping separate. Share only the blind packet with authorised reviewers, not the provider key. Count refusals, timeouts, malformed outputs and ambiguous questions against the number of planned cases. Require one correct answer per question, correct explanations, page-level curriculum support, a genuinely fresh task, and natural Home Language use. Four cases can expose problems; they cannot establish overall CAPS accuracy or readiness for children. Keep learner practice on the reviewed question bank until release checks pass.

Both transports use prompted JSON and the same validator; neither forces a provider-specific JSON schema. Treat provider timeouts, parsing or format rejections, and a teacher finding a wrong answer as separate results.
