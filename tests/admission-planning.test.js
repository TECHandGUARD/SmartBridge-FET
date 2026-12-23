import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nscAchievement,sixSubjectPlan,sameUniversity,universityIdentity,safeHttps} from '../src/lib/admission-planning.js';
test('NSC scale uses all seven bands including entered zero; refuses incomplete or invalid marks',()=>{
 assert.deepEqual([0,29,30,39,40,49,50,59,60,69,70,79,80,100].map(nscAchievement),[1,1,2,2,3,3,4,4,5,5,6,6,7,7]);
 for(const invalid of [null,undefined,-1,101,NaN,'0'])assert.equal(nscAchievement(invalid),null);
 assert.equal(sixSubjectPlan([80,70,60,50,40]),null);
 assert.equal(sixSubjectPlan([80,70,60,50,40,null]),null);
 assert.deepEqual(sixSubjectPlan([80,70,60,50,40,0]),{points:26,percentageTotal:300,average:50});
 assert.deepEqual(sixSubjectPlan([100,100,100,100,100,100]),{points:42,percentageTotal:600,average:100});
});
test('institution aliases match exact identity and cannot confuse similarly named universities',()=>{
 assert.ok(sameUniversity('UCT','University of Cape Town'));
 assert.ok(sameUniversity('University of the Witwatersrand (Wits)','Wits'));
 assert.ok(sameUniversity('North-West University','NWU'));
 assert.ok(!sameUniversity('University of Pretoria','University of Cape Town'));
 assert.ok(!sameUniversity('University of the Western Cape','University of Cape Town'));
 assert.ok(!sameUniversity('Cape Peninsula University of Technology','University of Cape Town'));
 assert.ok(!sameUniversity('University','University of Cape Town'));
 assert.ok(!sameUniversity('',''));
 assert.equal(universityIdentity('University of South Africa'),'unisa');
 assert.equal(safeHttps('javascript:alert(1)'),null);
 assert.equal(safeHttps('http://example.com'),null);
 assert.equal(safeHttps('https://user:secret@example.com'),null);
});
