import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedTrialTransport, groqFreeIntervalMs, pilotModel, trialCredential } from '../scripts/lib/learner-trial-provider.mjs';

const url = 'https://api.groq.com/openai/v1/chat/completions';
const config = {
  method: 'POST', headers: { authorization: 'Bearer isolated-fixture' },
  body: JSON.stringify({
    model: pilotModel, max_tokens: 2400,
    messages: [{role: 'system', content:'fixture'}, {role:'user',content:'[SOURCE 1: DBE Maths ATP, page 2]'}],
  }),
};

test('real learner trial is explicit and cannot reuse the app key', () => {
  assert.throws(() => trialCredential({SMARTBRIDGE_TRIAL_GROQ_KEY:'fixture'}), /Free-plan/);
  assert.throws(() => trialCredential({SMARTBRIDGE_TRIAL_CONFIRMED_FREE:'yes',GROQ_API_KEY:'fixture'}), /dedicated/);
  assert.throws(() => trialCredential({SMARTBRIDGE_TRIAL_CONFIRMED_FREE:'yes',SMARTBRIDGE_TRIAL_GROQ_KEY:'fixture',GROQ_API_KEY:'fixture'}), /dedicated/);
  assert.equal(trialCredential({SMARTBRIDGE_TRIAL_CONFIRMED_FREE:'yes',SMARTBRIDGE_TRIAL_GROQ_KEY:'isolated-fixture'}), 'isolated-fixture');
});

test('indexed trial forbids unapproved destinations, search, fallback model and unsourced prompts', async () => {
  const p = indexedTrialTransport('isolated-fixture', () => {throw new Error('Network should not be reached');});
  const call = p.forSubject();
  await assert.rejects(call('https://example.invalid/', config), /guard/);
  const body = JSON.parse(config.body);
  for (const change of [{tools:[{type:'browser_search'}]}, {model:'qwen/qwen3.8-27b'}, {messages:[{}, {content:'No references'}]}, {max_tokens:5000}]) {
    await assert.rejects(call(url, {...config,body:JSON.stringify({...body,...change})}), /guard/);
  }
  assert.equal(p.calls, 0);
});

test('trial is paced, caps the run at four requests, and stops after a provider error', async () => {
  let now=0, sent=0;
  const p = indexedTrialTransport('isolated-fixture', async (_url, options) => {
    assert.equal(options.redirect,'error');sent++;return new Response('{}');
  },()=>now);
  const first=p.forSubject();
  await first(url, config);
  now+=7000;
  await assert.rejects(p.forSubject()(url,config), /guard/);
  now+=groqFreeIntervalMs - 7000;
  await assert.rejects(first(url,config), /guard/);
  await p.forSubject()(url,config);
  await assert.rejects(p.forSubject()(url,config), /guard/);
  now+=groqFreeIntervalMs;await p.forSubject()(url,config);
  now+=groqFreeIntervalMs;await p.forSubject()(url,config);
  now+=groqFreeIntervalMs;await assert.rejects(p.forSubject()(url,config), /guard/);
  assert.equal(sent,4);
  const failing=indexedTrialTransport('isolated-fixture',async()=>new Response('{}',{status:429}),()=>now);
  await failing.forSubject()(url,config);
  now+=groqFreeIntervalMs;await assert.rejects(failing.forSubject()(url,config), /guard/);
  assert.equal(failing.calls,1);
  assert.equal(failing.stopped,true);
});
