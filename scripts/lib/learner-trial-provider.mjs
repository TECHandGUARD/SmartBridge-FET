// An opt-in, indexed-only Groq transport for an isolated curriculum rehearsal.
// Never use the production GROQ_API_KEY, browser search, unreviewed inputs, or retries here.
const url = 'https://api.groq.com/openai/v1/chat/completions';
export const groqFreeIntervalMs = 61000;
export const pilotModel = 'openai/gpt-oss-120b';

export function trialCredential(env) {
  if (env.SMARTBRIDGE_TRIAL_CONFIRMED_FREE !== 'yes') {
    throw new Error('Real trials require a separately verified Groq Free-plan project and SMARTBRIDGE_TRIAL_CONFIRMED_FREE=yes.');
  }
  const key = env.SMARTBRIDGE_TRIAL_GROQ_KEY?.trim();
  if (!key || key === env.GROQ_API_KEY?.trim()) {
    throw new Error('Set a dedicated SMARTBRIDGE_TRIAL_GROQ_KEY for the isolated trial, not the app’s existing key.');
  }
  return key;
}

export function indexedTrialTransport(key, httpFetch = fetch, time = Date.now) {
  let calls = 0;
  let stopped = false;
  let last = -Infinity;
  return {
    get calls() { return calls; },
    get stopped() { return stopped; },
    forSubject() {
      let attempted = false;
      return async (target, options) => {
        const body = JSON.parse(options?.body ?? 'null');
        const headers = new Headers(options?.headers);
        if (String(target) !== url || options?.method !== 'POST' || body?.model !== pilotModel ||
            body.tools || body.tool_choice || headers.get('authorization') !== 'Bearer ' + key ||
            !Array.isArray(body.messages) || body.messages.length !== 2 ||
            typeof body.messages[1]?.content !== 'string' || !body.messages[1].content.includes('[SOURCE 1:') ||
            !Number.isInteger(body.max_tokens) || body.max_tokens > 2400 ||
            stopped || attempted || calls >= 4 || time() - last < groqFreeIntervalMs) {
          throw new Error('Network call stopped by the indexed trial guard.');
        }
        attempted = true;
        calls++;
        last = time();
        let response;
        try { response = await httpFetch(url, { ...options, redirect: 'error' }); }
        catch (error) { stopped = true; throw error; }
        if (!response.ok) stopped = true;
        return response;
      };
    },
  };
}
