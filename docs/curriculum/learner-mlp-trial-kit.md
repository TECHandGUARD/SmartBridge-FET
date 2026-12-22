# SmartBridge FET learner MLP: reviewer and trial kit

**Status:** Ready to hand to approved reviewers as a rehearsal kit. No recruitment, hosted model verification, subject sign-off or learner outcomes yet. The four Grade 10 cases calibrate the pilot; all 15 supported subjects and Grades 10–12 remain in scope. Reuse the [existing release review](learner-mlp-release-review.md) and [source manifest](dbe-fet-source-manifest.json).

## Two short reviews before learners see the pilot

1. **Subject review (8–10 minutes per case).** Supply the selected grade/subject/topic, a copy of the generated prompt, four options, explanation, fresh task and accessed curriculum page. Hide the model answer key at first. Ask the reviewer to solve it independently, identify the best answer, inspect the source, then compare with the proposed answer and rubric. Review a normal indexed item and an official web-assisted item. No vote by the same person who authored the item counts as independent sign-off.
2. **Adult usability rehearsal (10–12 minutes).** Use dummy identities and paper or a local text field. An adult does a baseline problem unaided, uses one practice sequence and its feedback, then answers the paired problem *before* revealing the sample. Record usability and recovery; do not count adult results as FET learning evidence. Do not contact or enrol minors without the approved safeguarding, consent and data-handling process. Record an anonymous session ID only and avoid copying any personal free text.

### Reviewer decision card

| Field | Record |
| --- | --- |
| Case / grade / subject / topic / item version | |
| Indexed or official web fallback; source URL, date, page and supported skill | |
| Independent answer and reason; proposed key agrees? | |
| One clearly best option, distractors plausible but wrong, explanation fixes misconception? | |
| Fresh task demands comparable reasoning without reusing wording or leaking the answer? | |
| Language natural, meaning unchanged, screen-reader language correct where applicable? | |
| Decision: pass / revise / reject; one concrete change | |

Wrong answer, unsupported or off-grade source, misleading language, ambiguous key, answer leakage, or inaccessible required control: **do not release that item**. A passing card checks that item version only. Re-review material changes. A source URL alone is not a valid citation.

## Paired case cards for an unaided baseline and fresh task

Use one of A/B at baseline and the other after practice, counterbalancing across sessions. Don't show the worked answer before scoring. These are original draft question pairs, not DBE exam questions.

| Grade 10 case | A | B |
| --- | --- | --- |
| Mathematics: factorising monic trinomials | Factorise x² + 8x + 15. Explain why your factors work. | Factorise x² + 9x + 20. Explain why your factors work. |
| Life Sciences: diffusion | In still water, purple dye starts concentrated near the top. Explain how its distribution changes and why. | In still water, blue dye starts concentrated near the bottom. Explain how its distribution changes and why. |
| History: source-based inference | **Constructed practice source:** A visitor reports seeing three boats unload baskets at one landing. What can you infer about that landing, and what can this account not establish? | **Constructed practice source:** A visitor reports seeing several carts unload sacks at one market. What can you infer about that market, and what can this account not establish? |
| isiXhosa Home Language: inference from a short original passage | “USipho wabona umfundi omtsha ehleli yedwa. Wammema ukuba ahlale naye.” USipho ubonisa oluphi uphawu? Sebenzisa inkcukacha esesicatshulweni. | “ULindiwe wabona ukuba umhlobo wakhe akanapensile. Wamboleka eyakhe.” ULindiwe ubonisa oluphi uphawu? Sebenzisa inkcukacha esesicatshulweni. |

### Facilitator key — keep separate during the unaided attempt

- **Mathematics:** A (x + 3)(x + 5), B (x + 4)(x + 5). Full reasoning identifies the correct pair, explains the required sum and product or verifies by expansion.
- **Life Sciences:** In each case particles move randomly. Net movement is away from the starting region of higher concentration; distribution becomes more even over time. Do not require motion in one fixed direction.
- **History:** A supports that goods arrived or were handled at this landing by boat; B supports that goods were delivered or handled at this market by cart. Neither single observer establishes frequency, origin of all goods or wider trade patterns. Accept another reasoned inference supported by the text.
- **isiXhosa Home Language:** Accept a defensible trait such as kindness, supported by the actual action described: inviting the isolated learner or lending a pencil. A Home Language reviewer must check idiomatic phrasing and the range of acceptable answers. In the separate Life Sciences bilingual comparison, review the meaning of the language bridge before use and remove it for the fresh task.

Score each response **0** wrong/unsupported; **1** partly correct or right answer without adequate reasoning; **2** correct with the required working, explanation or evidence. Separately note time to the first task, recovery from a missing source, ability to identify where the explanation came from, and where the learner got stuck. Don't treat the difference between two scores in a small pilot as proof of impact; adjust for item difficulty and include a fresh delayed task later if measuring retention.

## Minimal hosted trial, after isolation and budget are verified

1. Identify the isolated app and Supabase project. Verify no live URLs, payment services, notification recipients, or credentials in the preview; use a synthetic learner and a subject-reviewer account. Confirm the provider's test allowance and spending limits before enabling the two private-quiz flags. Keep real API secrets in the environment, not chat or the repository.
2. Start with the **four scoped Grade 10 teaching plans**, not public bulk import. Verify their fingerprints using the source manifest. Upload them privately to the isolated project with exact subject and grade metadata and index them. For just those files, use the downloader below with the optional `--pilot` switch. Confirm useful excerpts with pages; do not assign every page of a combined FET CAPS PDF to every grade. No consumer-facing label should imply full formal coverage.
3. Run the same three cases in the preview: indexed hit; missing indexed material with supported official DBE fallback; no usable official evidence with a route back to same-grade/subject published practice. Run one retry after a timeout, check no duplicate records, and check learner attempts are not stored. A real provider check must not reuse the offline fixture as proof.
4. Get an independent decision card for each item version and a physical-phone check. The owner reviews that evidence and confirms the release scope before any merge, bulk import, or production rollout.

Local technical rehearsal:

```sh
node scripts/fetch-dbe-pilot-corpus.mjs /path/to/local-dbe-pdfs
node scripts/check-dbe-knowledge-local.mjs /path/to/local-dbe-pdfs
```

The second command connects the app's real local PostgreSQL retrieval function and quiz handler, using synthetic identities and simulated web/model responses. It does not establish hosted provider behavior.
