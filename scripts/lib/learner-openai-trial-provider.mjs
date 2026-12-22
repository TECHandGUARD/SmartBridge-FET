// Isolated evaluation only. Never use a production key, charge a card or enable tool calls.
export const lunaTrialModel = 'gpt-6-luna';
const upstream = 'https://api.groq.com/openai/v1/chat/completions';
const endpoint = 'https://api.openai.com/v1/chat/completions';

export function lunaTrialCredential(env) {
  if (env.SMARTBRIDGE_TRIAL_CONFIRMED_OPENAI_CREDIT_ONLY !== 'yes') {
    throw new Error('Verify unexpired promotional credit and no paid billing or auto-recharge on the isolated OpenAI organization before running.');
  }
  const key = env.SMARTBRIDGE_TRIAL_OPENAI_KEY?.trim();
  if (!key || [env.OPENAI_API_KEY,env.GROQ_API_KEY,env.SMARTBRIDGE_TRIAL_GROQ_KEY].some(candidate => candidate?.trim() === key)) {
    throw new Error('Set a dedicated isolated OpenAI test key, not an application or Groq key.');
  }
  return key;
}

export function lunaTrialTransport(key, httpFetch = fetch) {
  let calls = 0;
  let stopped = false;
  return { get calls(){return calls;}, get stopped(){return stopped;}, forSubject(){
    let attempted = false;
    return async (url, options) => {
      const body = JSON.parse(options?.body ?? 'null');
      const messages = body?.messages;
      if (String(url) !== upstream || options?.method !== 'POST' ||
          new Headers(options?.headers).get('authorization') !== 'Bearer '+key ||
          body?.model !== lunaTrialModel || body.tools || body.tool_choice || body.response_format ||
          !Array.isArray(messages) || messages.length !== 2 ||
          messages[0]?.role !== 'system' || typeof messages[0]?.content !== 'string' || messages[0].content.length > 1500 ||
          messages[1]?.role !== 'user' || typeof messages[1]?.content !== 'string' ||
          messages[1].content.length > 12000 || !messages[1].content.includes('[SOURCE 1:') ||
          body.max_tokens !== 2400 || attempted || stopped || calls >= 4) {
        throw new Error('OpenAI trial guard rejected the request before any provider call.');
      }
      attempted = true;
      calls++;
      try {
        const response = await httpFetch(endpoint, {
          method:'POST', headers:{'Content-Type':'application/json', authorization:'Bearer '+key},
          redirect:'error', signal: options.signal,
          body:JSON.stringify({model:lunaTrialModel,messages,max_completion_tokens:2400,reasoning_effort:'low',
            store:false,service_tier:'default'}),
        });
        if (!response.ok) stopped = true;
        return response;
      } catch (error) { stopped = true; throw error; }
    };
  }};
}
