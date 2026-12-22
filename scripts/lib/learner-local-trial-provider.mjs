// CPU-only rehearsal. This transport is test tooling, not an application provider.
export const localTrialModel = 'qwen3-4b-local';
export const localTrialCredential = 'local-rehearsal-not-a-secret';

export function localTrialTransport(httpFetch = fetch, timeout = 240000) {
  let calls = 0;
  return {
    get calls() { return calls; },
    stopped: false,
    forSubject() {
      let attempted = false;
      return async (target, options) => {
        const body = JSON.parse(options?.body ?? 'null');
        const headers = new Headers(options?.headers);
        if (String(target) !== 'https://api.groq.com/openai/v1/chat/completions' ||
            options?.method !== 'POST' || body?.model !== localTrialModel ||
            headers.get('authorization') !== 'Bearer ' + localTrialCredential ||
            body.tools || body.tool_choice || attempted || calls >= 4 ||
            body.messages?.length !== 2 || body.messages[0]?.role !== 'system' ||
            body.messages[1]?.role !== 'user' ||
            typeof body.messages[1]?.content !== 'string' || !body.messages[1].content.includes('[SOURCE 1:') ||
            !Number.isInteger(body.max_tokens) || body.max_tokens < 1 || body.max_tokens > 2400) {
          throw new Error('Local trial guard rejected the request before any model call.');
        }
        attempted = true;
        calls++;
        // Do not forward authorization, incoming timeouts or an operator-supplied URL.
        return httpFetch('http://127.0.0.1:18727/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: localTrialModel, messages: body.messages, temperature: 0.2,
            max_tokens: body.max_tokens, seed: 20261222,
          }),
          redirect: 'error', signal: AbortSignal.timeout(timeout),
        });
      };
    },
  };
}
