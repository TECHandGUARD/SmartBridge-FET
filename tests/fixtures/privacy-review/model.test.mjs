import {test} from 'node:test';
import assert from 'node:assert/strict';
import {caseRef, categories, newReview, prepareReview, reviewIssues} from './model.mjs';
function ready() {
 const state = newReview();
 for (const k of ['identity','authority','inventory','communication','holdResolved']) state[k]=true;
 state.reason='Fictional review reason'; state.confirmedRef=caseRef;
 for(const row of categories) state.decisions[row.id]={disposition:'eligible', reviewNote:'Fictional supporting evidence',unknownResolved:true};
 return state;
}
test('empty review stays blocked',()=>assert.equal(prepareReview(newReview()).status,'reviewing'));
test('complete review produces non-executable receipt',()=>assert.deepEqual(prepareReview(ready()).receipt,{caseRef, revision:1,outcome:'Review pack prepared',executionAuthorized:false}));
for(const k of ['identity','authority','inventory','communication','holdResolved']){
 test('missing '+k+' blocks pack',()=>{const s=ready();s[k]=false;assert.equal(prepareReview(s).status,'reviewing');});
}
test('unresolved category blocks',()=>{const s=ready();s.decisions.files.disposition='follow-up';assert.equal(prepareReview(s).status,'reviewing')});
test('retention with no evidence blocks',()=>{const s=ready();s.decisions.files={disposition:'retained',reviewNote:''};assert.equal(prepareReview(s).status,'reviewing')});
test('wrong case blocks',()=>{const s=ready();s.confirmedRef='OTHER';assert.equal(prepareReview(s).status,'reviewing')});
test('blank reason blocks',()=>{const s=ready();s.reason='';assert.equal(prepareReview(s).status,'reviewing')});
test('unreconciled unknown indicator blocks',()=>{const s=ready();s.decisions.processors.unknownResolved=false;assert.equal(prepareReview(s).status,'reviewing')});
test('unknown indicator remains explicit',()=>assert.equal(categories.find(c=>c.id==='processors').count,null));
test('retained justified mock review has no execution',()=>{const s=ready();s.decisions.files={disposition:'retained',reviewNote:'Fictional approved retention decision'};assert.equal(reviewIssues(s).length,0);assert.equal(prepareReview(s).receipt.executionAuthorized,false)});
