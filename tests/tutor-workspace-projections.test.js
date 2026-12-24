import test from 'node:test';
import assert from 'node:assert/strict';
import {TUTOR_PROFILE_EDITOR_FIELDS,TUTOR_RESOURCE_FIELDS,TUTOR_RESOURCE_LIMIT,isOwnTutorProfile,ownTutorResourceSample} from '../src/lib/tutor-workspace-projections.js';
test('profile and resource projections exclude raw background, banking and unrelated identity columns',()=>{
 for(const list of [TUTOR_PROFILE_EDITOR_FIELDS,TUTOR_RESOURCE_FIELDS]){
  assert.doesNotMatch(list,/\*|clearance_certificate|background_check|user_email|tutor_email|bank_|approved_by|rejected_by|payment_reference/);
 }
 assert.ok(TUTOR_PROFILE_EDITOR_FIELDS.split(',').includes('user_id'));
 assert.ok(TUTOR_RESOURCE_FIELDS.split(',').includes('tutor_id'));
});
test('profile and readback require the intended owner and record',()=>{
 const row={id:'profile-a',user_id:'tutor-a'};
 assert.equal(isOwnTutorProfile(row,'tutor-a','profile-a'),true);
 for(const owner of ['tutor-b','',null])assert.equal(isOwnTutorProfile(row,owner),false);
 assert.equal(isOwnTutorProfile(row,'tutor-a','different'),false);
 assert.equal(isOwnTutorProfile({user_id:'tutor-a'},'tutor-a'),false);
});
test('resource pagination distinguishes bounded sample from complete loaded page and denies foreign or duplicate rows',()=>{
 const rows=Array.from({length:TUTOR_RESOURCE_LIMIT+1},(_,i)=>({id:'resource-'+i,tutor_id:'tutor-a'}));
 const sample=ownTutorResourceSample(rows,'tutor-a');assert.equal(sample.capped,true);assert.equal(sample.rows.length,TUTOR_RESOURCE_LIMIT);
 assert.equal(ownTutorResourceSample(rows.slice(0,1),'tutor-a').capped,false);
 assert.throws(()=>ownTutorResourceSample([...rows,rows[0]],'tutor-a'));
 assert.throws(()=>ownTutorResourceSample([{id:'foreign',tutor_id:'other'}],'tutor-a'));
 assert.throws(()=>ownTutorResourceSample([rows[0],rows[0]],'tutor-a'));
});
