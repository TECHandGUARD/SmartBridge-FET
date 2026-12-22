# R0, credential-free CAPS quiz rehearsal
     
This is an isolated diagnostic, not a recommendation to switch the live AI provider and not a release gate substitute. It tests whether a real model can use grade- and subject-filtered official CAPS excerpts supplied by the existing app pipeline. The fixtures exercise **Mathematics, Life Sciences, History and isiXhosa Home Language** in Grade 10. The index covers the 15 subjects across Grades 10–12. Coverage is not proof that each topic is supported or every question is correct.
     
## Reproduce
     
1. Use the locally verified DBE corpus listed in [the source manifest](dbe-fet-source-manifest.json) and installed repository development dependencies. No Supabase project or credentials are required.
2. Use the official [Qwen3-4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF/tree/bc640142c66e1fdd12af0bd68f40445458f3869b) Q4_K_M file and a verified [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b13604). The model SHA-256 is `7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5`. Download size approximately 2.5 GB.
3. Start a local CPU-only server. Do not expose the port beyond loopback:
     
   ```sh
   llama-server -m /path/to/Qwen3-4B-Q4_K_M.gguf --alias qwen3-4b-local \
     --host 127.0.0.1 --port 18727 --offline --no-ui --reasoning off -ngl 0 -c 4096 -np 1
   ```
     
4. From the repository root, use a **new private local** evidence filename:
     
   ```sh
   NODE_USE_ENV_PROXY=0 NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost \
     node scripts/check-dbe-knowledge-local.mjs /path/to/verified-dbe-pdfs \
       --local-model-indexed /path/to/new-private-evidence.json
   ```
     
The test uses the same quiz handler, validation rules, PostgreSQL search function and input prompts. The test transport targets loopback only, strips credentials, prohibits model fallback and remote tools, and permits one request per subject (maximum four). It allows more time for CPU inference, so its timings are not production benchmarks. The run writes no application records. Model output (including rejected output) is kept only in the local evidence file. Do not commit that file.
     
## How to read the result
     
- A **technical pass** means three structured questions, an independent short-answer task, and page references present in the retrieved source list. It does not prove that a reference supports the question or that the answer key is correct.
- Check each answer, explanation, citation match and grade/topic fit. Consider distractor plausibility and whether the final task actually checks the learner can apply the skill independently. Home Language needs first-language review as well as a curriculum check.
- A rejection is useful. Record whether the model returned nothing, insufficient evidence, malformed output, or a downstream failure. Never count a rejected response as a learner success.
- Separately verify the configured hosted model, official-DBE web fallback, test-account sign-in and subject-teacher moderation. This rehearsal is not permission to publish or merge.

## Observed failure to guard against

A generated Grade 10 factorisation question used `(x + 3)(x - 3)` as the correct answer and `(x - 3)(x + 3)` as an incorrect option. Both are the same product. The original shape and page checks accepted it. We added a regression test for that class of error and replayed the original model response through the stricter validator. This narrowly blocks permutations of simple parenthesised factors; it cannot verify every mathematical equivalence or question in other subjects. Do not enable the learner feature based on this check alone.

A Life Sciences question about diffusion selected option A while its own explanation named option B. It also reused its entire option list in another question. The new private-practice validation rejects repeated option banks, and the prompt explicitly asks that the explanation support the keyed answer. Replay of the exact original Maths and Life Sciences outputs through the revised endpoint returned HTTP 422 with no learner-facing items. This does not establish that every contradictory explanation will be caught. An independent content review is still required.

After these changes, 177 automated checks passed and the DBE fixture suite again passed for the 60 PDFs, 2,962 excerpts and 45 subject/grade pairs. Mock-provider fixture passes are not real-model quality passes.

## Four-case baseline, 22 December 2026

| Grade 10 subject | Result from the local Qwen model |
| --- | --- |
| Mathematics | Originally passed format and citation checks; human inspection found equivalent answers. The revised handler refuses the same draft. |
| Life Sciences | Originally passed format and citation checks; a question's answer key and explanation disagreed, and one answer list was reused. The revised handler refuses the same draft. |
| History | The existing handler rejected three repeated questions. The draft also referred to a practice source it did not supply. |
| isiXhosa Home Language | With a 4,096-token context, the retrieved prompt did not fit. An 8,192-token retry started inference but exceeded the local four-minute request limit. No usable draft or language-quality result. |

Run one subject at a time if the machine struggles with a serial four-case run: set `SMARTBRIDGE_LOCAL_TRIAL_SUBJECT` to the exact fixture subject name, restart the local server and use a new evidence filename. For the isiXhosa fixture, use at least `-c 8192 -b 256 -ub 128` to fit the prompt. A single-subject result covers only that case.

**Release decision:** Do not enable unrestricted private AI quiz generation on this evidence. The next quality gate is to run fresh scenarios with the updated prompts and the intended hosted provider in isolation, including source-based History, isiXhosa Home Language and the official DBE web fallback. A subject reviewer should solve each question independently, check the cited page and evaluate the independent final task. In the meantime, already-reviewed published quizzes remain the learner fallback. No production changes or paid model calls were used.
