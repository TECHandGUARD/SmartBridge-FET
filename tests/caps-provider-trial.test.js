import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildReviewPack } from '../scripts/pack-caps-model-review.mjs';
import {lunaTrialCredential,lunaTrialTransport,lunaTrialModel} from '../scripts/lib/learner-openai-trial-provider.mjs';

const endpoint = 'https://api.groq.com/openai/v1/chat/completions';
const options = {method:'POST',headers:{authorization:'Bearer dedicated-test-key'},body:JSON.stringify({
  model:lunaTrialModel,max_tokens:2400,messages:[{role:'system',content:'Policy'},{role:'user',content:'[SOURCE 1: CAPS]'}],
})};

test('OpenAI rehearsal requires verified isolated credit and rejects the application key',()=>{
  assert.throws(()=>lunaTrialCredential({}));
  const env={SMARTBRIDGE_TRIAL_CONFIRMED_OPENAI_CREDIT_ONLY:'yes', SMARTBRIDGE_TRIAL_OPENAI_KEY:'dedicated-test-key'};
  assert.equal(lunaTrialCredential(env), 'dedicated-test-key');
  assert.throws(()=>lunaTrialCredential({...env, OPENAI_API_KEY:'dedicated-test-key'}));
});
test('OpenAI adapter has one request per subject, four total, no tools or redirects',async()=>{
  const t=lunaTrialTransport('dedicated-test-key',async (url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/chat/completions');
    assert.equal(opts.redirect,'error');
    const body=JSON.parse(opts.body);
    assert.equal(body.store,false);
    assert.equal(body.max_completion_tokens,2400);
    assert.equal(body.tools,undefined);
    assert.equal(body.temperature,undefined);
    return Response.json({choices:[]});
  });
  const once=t.forSubject();
  await assert.rejects(once('https://outside.test',options),/guard/);
  await assert.rejects(once(endpoint,{...options,body:JSON.stringify({...JSON.parse(options.body),tools:[{}]})}),/guard/);
  await once(endpoint,options);
  await assert.rejects(once(endpoint,options),/guard/);
  for(let i=0;i<3;i++) await t.forSubject()(endpoint,options);
  await assert.rejects(t.forSubject()(endpoint,options),/guard/);
});
test('review packet masks providers and rejects mismatched excerpts or missing cases',()=>{
  const subjects=JSON.parse(readFileSync(new URL('./fixtures/private-practice-pilot.json',import.meta.url),'utf8'));
  const rows=subjects.map(({subject,topic})=>({subject,topic,grade:'Grade 10',requestFingerprint:'a'.repeat(64),httpStatus:422,shapeAndPageCheck:false}));
  const groq={model:'openai/gpt-oss-120b',mode:'real-indexed',results:rows};
  const luna={model:'gpt-6-luna',mode:'openai-indexed',results:structuredClone(rows)};
  const {cases,privateKey}=buildReviewPack(groq,luna,()=>1);
  assert.equal(cases.length,8);
  assert.equal(privateKey[0].model,lunaTrialModel);
  assert.ok(cases.every(row=>row.questions===null && !('model' in row)));
  luna.results[0].requestFingerprint='b'.repeat(64);
  assert.throws(()=>buildReviewPack(groq,luna),/prompt mismatch/);
  luna.results.pop();
  assert.throws(()=>buildReviewPack(groq,luna));
});
