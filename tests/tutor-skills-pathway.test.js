import test from 'node:test';
import assert from 'node:assert/strict';
import {PRACTICE_STAGES,buildPracticeSummary} from '../src/lib/tutor-skills-pathway.js';
test('three linked fictional stages each include four distinct self-checks',()=>{
 assert.deepEqual(PRACTICE_STAGES.map(s=>s.stage),['Acquire','Deepen','Create']);
 for(const stage of PRACTICE_STAGES){assert.equal(stage.checks.length,4);assert.equal(new Set(stage.checks).size,4);assert.ok(stage.example&&stage.evidence);}
});
test('summary only exports fixed self-assessment criteria and rejects arbitrary content',()=>{
 assert.equal(buildPracticeSummary({}),null);assert.equal(buildPracticeSummary({foo:{0:true},'verify-ai':{0:'true'}}),null);
 const summary=buildPracticeSummary({'verify-ai':{0:true,4:'PRIVATE CANARY'},foo:{0:true}});
 assert.match(summary,/\[x\] CAPS source and objective recorded/);assert.match(summary,/Fictional\/self-assessed/);assert.doesNotMatch(summary,/PRIVATE CANARY|foo/);
});
