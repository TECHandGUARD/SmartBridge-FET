import test from 'node:test';
import assert from 'node:assert/strict';
import {daysToSastDeadline,counselorEvidence,evidenceForLearner} from '../src/lib/counselor-evidence.js';
test('counselor deadlines are date-only school calendar values in SAST',()=>{
 const instant=new Date('2026-12-23T22:00:00Z');
 assert.equal(daysToSastDeadline('2026-12-24',instant),0);
 assert.equal(daysToSastDeadline('2026-12-25',instant),1);
 assert.equal(daysToSastDeadline('2026-02-31',instant),null);
});
test('counselor document and application evidence follows verified learner UUID and matching application',()=>{
 const students=[{id:'a',email:'same@example.invalid'},{id:'b',email:'same@example.invalid'}];
 const applications=[{id:'app-a',student_id:'a',student_email:students[0].email},{id:'app-b',student_id:'b',student_email:students[1].email}];
 const documents=[{id:'doc-a',application_id:'app-a',student_email:students[0].email},{id:'doc-b',application_id:'app-b',student_email:students[1].email}];
 const data={students,applications,documents};
 assert.equal(counselorEvidence(data),data);
 assert.deepEqual(evidenceForLearner(students[0],applications,documents),{apps:[applications[0]],docs:[documents[0]]});
 assert.throws(()=>counselorEvidence({...data,applications:[{...applications[0],student_id:'unknown'}]}));
 assert.throws(()=>counselorEvidence({...data,documents:[{...documents[0],application_id:'unknown'}]}));
 assert.throws(()=>counselorEvidence({students:null,applications:[],documents:[]}));
});
