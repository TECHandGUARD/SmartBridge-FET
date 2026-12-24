import test from 'node:test';import assert from 'node:assert/strict';import {sastStudyDate,dateNumber,examDateLabel,buildPersonalStudyPlan} from '../src/lib/personal-study-planner.js';
test('SAST calendar differs from UTC at midnight and invalid dates rejected',()=>{
 assert.equal(sastStudyDate(new Date('2026-12-23T22:01:00Z')),'2026-12-24');assert.equal(dateNumber('2026-02-30'),null);assert.equal(examDateLabel('2026-12-23','2026-12-24'),'Past date');assert.equal(examDateLabel('2026-12-24','2026-12-24'),'Today');
});
test('local plan is grade-and-date scoped, rests, balances subjects, and never reads private notes',()=>{
 const exams=[{subject:'Mathematics',grade:'Grade 10',exam_date:'2027-01-06',notes:'PRIVATE FIXTURE'},{subject:'Physical Sciences',grade:'Grade 10',exam_date:'2027-01-08'},{subject:'Life Sciences',grade:'Grade 10',exam_date:'2027-01-04',is_completed:true},{subject:'History',grade:'Grade 11',exam_date:'2027-01-07'},{subject:'Geography',grade:'Grade 10',exam_date:'2026-12-30'},{subject:'English',grade:'Grade 10',exam_date:'2027-01-01'},{subject:'Economics',grade:'Grade 10',exam_date:'2027-03-01'}];
 const result=buildPersonalStudyPlan(exams,{today:'2027-01-01',grade:'Grade 10',blocksPerDay:2,startTime:'16:00',lightDay:4});
 assert.equal(result.days.length,7);assert.deepEqual(result.days[0].examsToday,['English']);assert.equal(result.days[4].sessions.length,0);assert.equal(result.days[4].light,true);
 const sessions=result.days.flatMap(d=>d.sessions.map(s=>({...s,date:d.date})));assert.ok(sessions.length>0);assert.ok(sessions.every(s=>['Mathematics','Physical Sciences'].includes(s.subject)&&s.duration===45));assert.ok(sessions.every(s=>s.subject!=='Mathematics'||s.date<'2027-01-06'));assert.ok(!JSON.stringify(result).includes('PRIVATE FIXTURE'));assert.equal(result.days[0].sessions[0].time,'16:00');assert.equal(result.days[0].sessions[1].time,'16:55');
});
test('reject late study times, non-FET scope and avoid making false recommendations when no exam',()=>{
 assert.throws(()=>buildPersonalStudyPlan([],{today:'2027-01-01',grade:'Grade 10',startTime:'21:30',blocksPerDay:2}));
 assert.throws(()=>buildPersonalStudyPlan([],{today:'2027-01-01',grade:'postschool'}));
 assert.equal(buildPersonalStudyPlan([],{today:'2027-01-01',grade:'Grade 12'}).totalSessions,0);
});
