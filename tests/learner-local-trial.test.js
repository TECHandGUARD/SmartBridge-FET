import test from 'node:test';
import assert from 'node:assert/strict';
import { localTrialTransport, localTrialModel, localTrialCredential } from '../scripts/lib/learner-local-trial-provider.mjs';

const upstream = 'https://api.groq.com/openai/v1/chat/completions';
function request(overrides = {}, key = localTrialCredential) {
  return {method:'POST', headers:{authorization:'Bearer ' + key}, body:JSON.stringify({
    model:localTrialModel, messages:[{role:'system',content:'Practice policy'},{role:'user',content:'[SOURCE 1: Approved CAPS]'}],
    max_tokens:2400, ...overrides,
  })};
}

test('local-model trial connects to fixed loopback without forwarding credentials or tool definitions', async () => {
  const t = localTrialTransport(async (url, opts) => {
    assert.equal(url, 'http://127.0.0.1:18727/v1/chat/completions');
    assert.equal(opts.redirect, 'error');
    assert.deepEqual(opts.headers, {'Content-Type':'application/json'});
    assert.equal(JSON.parse(opts.body).max_tokens, 2400);
    return Response.json({choices:[]});
  });
  const isolated = t.forSubject();
  await assert.rejects(isolated(upstream, request({tools:[{}]})), /guard/);
  await assert.rejects(isolated(upstream, request({}, 'real-key-must-not-be-forwarded')), /guard/);
  await assert.rejects(isolated('https://outside.example', request()), /guard/);
  await assert.rejects(isolated(upstream, request({max_tokens:2401})), /guard/);
  await isolated(upstream, request());
  await assert.rejects(isolated(upstream, request()), /guard/);
  assert.equal(t.calls, 1);
  for (let i=0;i<3;i++) await t.forSubject()(upstream, request());
  await assert.rejects(t.forSubject()(upstream, request()), /guard/);
  assert.equal(t.calls, 4);
});
