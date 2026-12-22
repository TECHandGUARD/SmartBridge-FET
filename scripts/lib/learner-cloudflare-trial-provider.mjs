// Test-only Cloudflare Workers AI transport. Keep this out of application runtime.
const upstream = 'https://api.groq.com/openai/v1/chat/completions';
export const gemmaTrialModel = '@cf/google/gemma-4-26b-a4b-it';
export const gemmaTrialAlias = 'cloudflare-gemma-4';
const accountPattern = /^[0-9a-f]{32}$/i;

export function gemmaTrialConfig(env) {
  const accountId = env.SMARTBRIDGE_TRIAL_CLOUDFLARE_ACCOUNT_ID?.trim();
  const key = env.SMARTBRIDGE_TRIAL_CLOUDFLARE_TOKEN?.trim();
  if (env.SMARTBRIDGE_TRIAL_CONFIRMED_CLOUDFLARE_FREE !== 'yes') {
    throw new Error('Verify Workers Free on the isolated Cloudflare account and no paid inference gateway before running.');
  }
  if (!accountPattern.test(accountId ?? '') || !key ||
      [env.CLOUDFLARE_API_TOKEN,env.CF_API_TOKEN,env.SMARTBRIDGE_TRIAL_GROQ_KEY]
        .some(candidate => candidate?.trim() === key)) {
    throw new Error('Provide the isolated account ID and a dedicated Workers AI token, not an existing application key.');
  }
  return {accountId,key};
}

export function gemmaTrialTransport({accountId,key}, httpFetch = fetch) {
  if (!accountPattern.test(accountId ?? '') || !key) throw new Error('Invalid Cloudflare trial configuration.');
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/'+accountId+'/ai/v1/chat/completions';
  let calls = 0;
  let stopped = false;
  return {get calls(){return calls;}, get stopped(){return stopped;}, forSubject(){
    let attempted = false;
    return async (url, options) => {
      const body = JSON.parse(options?.body ?? 'null');
      const messages = body?.messages;
      if (String(url) !== upstream || options?.method !== 'POST' ||
          new Headers(options?.headers).get('authorization') !== 'Bearer '+key ||
          body?.model !== gemmaTrialAlias || body.tools || body.tool_choice || body.response_format ||
          !Array.isArray(messages) || messages.length !== 2 ||
          messages[0]?.role !== 'system' || typeof messages[0]?.content !== 'string' || messages[0].content.length > 1500 ||
          messages[1]?.role !== 'user' || typeof messages[1]?.content !== 'string' ||
          messages[1].content.length > 12000 || !messages[1].content.includes('[SOURCE 1:') ||
          body.max_tokens !== 2400 || attempted || stopped || calls >= 4) {
        throw new Error('Cloudflare trial guard rejected the request before any provider call.');
      }
      attempted = true;
      calls++;
      try {
        const response = await httpFetch(endpoint, {
          method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+key},
          redirect:'error',signal:options.signal,
          body:JSON.stringify({model:gemmaTrialModel,messages,max_tokens:2400,
            temperature:0.2,options:{rejectIfBusy:true}}),
        });
        if (!response.ok) stopped = true;
        return response;
      } catch (error) { stopped = true; throw error; }
    };
  }};
}
