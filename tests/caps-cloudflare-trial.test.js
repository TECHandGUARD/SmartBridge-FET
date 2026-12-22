import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gemmaTrialModel, gemmaTrialAlias, gemmaTrialConfig, gemmaTrialTransport } from '../scripts/lib/learner-cloudflare-trial-provider.mjs';
import { buildReviewPack } from '../scripts/pack-caps-model-review.mjs';
const accountId = '0123456789abcdef'.repeat(2);
const key = 'fixture-dedicated-token';
const url = 'https://api.groq.com/openai/v1/chat/completions';
const env = {SMARTBRIDGE_TRIAL_CONFIRMED_CLOUDFLARE_FREE:'yes', SMARTBRIDGE_TRIAL_CLOUDFLARE_TOKEN:key,
  SMARTBRIDGE_TRIAL_CLOUDFLARE_ACCOUNT_ID:accountId};
const base = {model:gemmaTrialAlias,max_tokens:2400,messages:[{role:'system',content:'Policy'},{role:'user',content:'[SOURCE 1: CAPS]'}]};
const options = (change={}) => ({method:'POST',headers:{authorization:'Bearer '+key},body:JSON.stringify({...base,...change})});

test('Gemma trial cannot use an unverified plan, a malformed account or an ambient token',()=>{
  assert.deepEqual(gemmaTrialConfig(env),{accountId,key});
  assert.throws(()=>gemmaTrialConfig({...env,SMARTBRIDGE_TRIAL_CONFIRMED_CLOUDFLARE_FREE:'no'}),/Workers Free/);
  assert.throws(()=>gemmaTrialConfig({...env,SMARTBRIDGE_TRIAL_CLOUDFLARE_ACCOUNT_ID:'../outside'}));
  assert.throws(()=>gemmaTrialConfig({...env,CLOUDFLARE_API_TOKEN:key}));
});
test('Gemma forwards only to the fixed Cloudflare account, without tools, redirects or retries',async()=>{
  const t=gemmaTrialTransport({accountId,key},async (target,opts)=>{
    assert.equal(target,'https://api.cloudflare.com/client/v4/accounts/'+accountId+'/ai/v1/chat/completions');
    assert.equal(opts.redirect,'error');
    assert.deepEqual(JSON.parse(opts.body),{model:gemmaTrialModel,messages:base.messages,max_tokens:2400,temperature:0.2,options:{rejectIfBusy:true}});
    return Response.json({choices:[]});
  });
  const once=t.forSubject();
  await assert.rejects(once(url,options({tools:[{}]})),/guard/);
  await assert.rejects(once('https://outside.test',options()),/guard/);
  await once(url,options());
  await assert.rejects(once(url,options()),/guard/);
  for(let i=0;i<3;i++) await t.forSubject()(url,options());
  await assert.rejects(t.forSubject()(url,options()),/guard/);
  const failed=gemmaTrialTransport({accountId,key},async()=>new Response('',{status:429}));
  await failed.forSubject()(url,options());
  assert.equal(failed.stopped,true);
  await assert.rejects(failed.forSubject()(url,options()),/guard/);
});
test('Gemma pilot produces blinded matched reviews while masking provider labels',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/private-practice-pilot.json',import.meta.url),'utf8'));
  const rows=fixture.map(({subject,topic})=>({subject,topic,grade:'Grade 10',requestFingerprint:'a'.repeat(64),httpStatus:422,shapeAndPageCheck:false}));
  const groq={model:'openai/gpt-oss-120b',mode:'real-indexed',results:rows};
  const gemma={model:gemmaTrialModel,mode:'cloudflare-indexed',results:structuredClone(rows)};
  const {cases,privateKey}=buildReviewPack(groq,gemma,()=>1);
  assert.equal(cases.length,8);
  assert.equal(privateKey[0].model,gemmaTrialModel);
  assert.ok(!JSON.stringify(cases).includes('gemma'));
  gemma.results[0].requestFingerprint='c'.repeat(64);
  assert.throws(()=>buildReviewPack(groq,gemma),/prompt mismatch/);
});
