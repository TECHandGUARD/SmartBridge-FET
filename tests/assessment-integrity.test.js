import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessmentAnswers,assessmentDraftReceipt,sameAnswers,sastInput,formatAssessmentDate} from '../src/lib/assessment-integrity.js';
test('SAST input never depends on device timezone and rejects impossible date',()=>{assert.equal(sastInput('2026-12-24T08:30'),'2026-12-24T06:30:00.000Z');assert.throws(()=>sastInput('2026-02-30T10:00'));assert.match(formatAssessmentDate('2026-12-24T06:30:00Z'),/SAST/);});
test('draft receipt canonical equality and validation',()=>{assert.equal(sameAnswers({'1':'B','0':'A'},{'0':'A','1':'B'}),true);assert.equal(sameAnswers({'0':'X'},{'0':'Y'}),false);assert.throws(()=>assessmentAnswers({'0':{secret:'x'}}));assert.throws(()=>assessmentDraftReceipt({revision:-1}));assert.equal(assessmentDraftReceipt({revision:2,answers:{'0':'A'},deadline:'2026-12-24T06:30:00Z',started_at:'2026-12-24T05:30:00Z',server_now:'2026-12-24T05:35:00Z'}).revision,2);});
test('learner list and started detail never retain arbitrary teacher keys',async()=>{const {learnerAssessmentMetadata,learnerAssessmentDetail}=await import('../src/lib/assessment-integrity.js');const row={id:'fixture',title:'Assessment',subject:'Mathematics',opens_at:'2026-12-23T08:00:00Z',due_at:'2026-12-24T08:00:00Z',max_marks:5,status:'published',submission_status:'in_progress',questions:[{type:'mcq',prompt:'Fixture question',marks:5,options:['a','b','c','d'],correct_index:2,teacher_only:'private'}]};assert.equal(learnerAssessmentMetadata(row).questions,undefined);assert.deepEqual(Object.keys(learnerAssessmentDetail(row,'fixture').questions[0]).sort(),['marks','options','prompt','type']);assert.throws(()=>learnerAssessmentDetail({...row,submission_status:null},'fixture'));});
test('lab assignment links only known catalogue experiments matching subject/grade and written evidence',async()=>{
 const {labAssignmentActivity,labEvidenceQuestion,linkedLabAssignment}=await import('../src/lib/lab-assignment.js');
 const {STEM_ACTIVITIES}=await import('../src/lib/stem-lab.js');
 for(const a of STEM_ACTIVITIES){
  const question=labEvidenceQuestion(a.id,{type:'written',prompt:'Record and explain your evidence.',marks:5});
  const row={kind:'assignment',grade:a.grade,subject:a.subject,questions:[question]};
  assert.equal(linkedLabAssignment(row).path,'/stem-lab/'+a.id);
  assert.equal(question.prompt,'Record and explain your evidence.');
  assert.equal(linkedLabAssignment({...row,grade:a.grade===10?11:10}),null);
  assert.equal(linkedLabAssignment({...row,subject:'History'}),null);
  assert.equal(linkedLabAssignment({...row,kind:'test'}),null);
  assert.equal(linkedLabAssignment({...row,questions:[{...question,type:'mcq'}]}),null);
 }
 assert.equal(labAssignmentActivity('https://untrusted.invalid'),null);
 assert.equal(linkedLabAssignment({kind:'assignment',grade:10,subject:'Mathematics',questions:[{type:'written',prompt:'Go',lab_experiment_id:'../../admin'}]}),null);
 assert.throws(()=>labEvidenceQuestion('unknown',{type:'written',prompt:'Record evidence'}));
 assert.throws(()=>labEvidenceQuestion(STEM_ACTIVITIES[0].id,{type:'mcq',prompt:'Go'}));
});
