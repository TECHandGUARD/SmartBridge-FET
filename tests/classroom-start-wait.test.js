import test from 'node:test';
import assert from 'node:assert/strict';
import { createSignInAttemptGate, isSignInRateLimited, SIGN_IN_WAIT_MS, SIGN_IN_WAIT_MESSAGE } from '../src/lib/sign-in-wait.js';

// Small deterministic classroom-start simulation: no network, real accounts or auth service.
test('fictional shared-school start counts every journey and respects canned busy responses', async () => {
  let now=0;
  const journeys=Array.from({length:8},(_,id)=>({id,gate:createSignInAttemptGate(()=>now),calls:0,state:'not-started'}));
  const attempts=journeys.slice(0,7).map(async learner=>{
    assert.equal(learner.gate.begin(),true);
    learner.state='started';
    learner.calls++;
    assert.equal(learner.gate.begin(),false,'Duplicate click suppressed during own request');
    await Promise.resolve();
    const outcome=learner.id<4?{owner:learner.id}: {error:{status:429,code:'over_request_rate_limit'}};
    const until=learner.gate.finish(outcome.error);
    if(outcome.error){
      learner.state='failed';
      assert.equal(until,SIGN_IN_WAIT_MS);
      assert.equal(learner.gate.begin(),false,'No immediate resubmission');
      assert.match(SIGN_IN_WAIT_MESSAGE,/wait a few minutes/);
      assert.match(SIGN_IN_WAIT_MESSAGE,/contact SmartBridge support/i);
    }else{
      learner.state='completed';
      assert.equal(outcome.owner,learner.id);
    }
  });
  await Promise.all(attempts);
  const counts={offered:journeys.length,started:journeys.filter(x=>x.calls>0).length,completed:journeys.filter(x=>x.state==='completed').length,failed:journeys.filter(x=>x.state==='failed').length,notStarted:journeys.filter(x=>x.state==='not-started').length,manualCalls:journeys.reduce((sum,x)=>sum+x.calls,0)};
  assert.deepEqual(counts,{offered:8,started:7,completed:4,failed:3,notStarted:1,manualCalls:7});
  assert.equal(counts.offered,counts.completed+counts.failed+counts.notStarted);
  now=SIGN_IN_WAIT_MS+1;
  assert.equal(journeys.reduce((sum,x)=>sum+x.calls,0),7,'Time passage must not auto-retry');
  assert.equal(journeys[4].gate.begin(),true,'A learner may manually try again after the UI wait');
  journeys[4].gate.finish({status:429});
  assert.equal(journeys[4].gate.begin(),false,'A later busy response must still be respected');
  console.log(JSON.stringify(counts));
});
test('typed busy errors are classified without reading message text or changing provider policy',()=>{
  assert.equal(isSignInRateLimited({status:429}),true);
  assert.equal(isSignInRateLimited({code:'over_request_rate_limit'}),true);
  assert.equal(isSignInRateLimited({status:400,code:'invalid_credentials'}),false);
  const gate=createSignInAttemptGate(()=>0);
  assert.ok(gate.begin());
  assert.equal(gate.finish({status:400}),0);
  assert.ok(gate.begin(),'Other errors do not impose the temporary busy wait');
});
