import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sastDate,studyActivity,shiftDate,toStudyCSV} from '../src/lib/learner-study-activity.js';

test('uses South African midnight, distinct study dates and all 24 hours',()=>{
 const now=new Date('2026-12-22T22:01:00Z');
 assert.equal(sastDate(now),'2026-12-23');
 const rows=[{date:'2026-12-23',hour:0},{date:'2026-12-23',hour:23},{date:'2026-12-22',hour:23},{date:'2026-12-21',hour:5},{date:'2026-12-19',hour:8},{date:'2026-11-12',hour:4},{date:'2026-12-24',hour:3}];
 const activity=studyActivity(rows,now);
 assert.equal(activity.start,'2026-11-24');
 assert.equal(activity.completedLogs,5);assert.equal(activity.studyDays,4);assert.equal(activity.streak,3);
 assert.equal(activity.heatmap['2-0'],1);assert.equal(activity.heatmap['2-23'],1);
 assert.equal(studyActivity(rows.filter(r=>r.date!=='2026-12-23'),now).streak,2);
 assert.equal(studyActivity([{date:'2026-12-19',hour:8}],now).streak,0);
 assert.equal(shiftDate('2027-01-01',-1),'2026-12-31');
});
test('CSV is private activity only and escapes formula and quoted text',()=>{
 const csv=toStudyCSV([{date:'2026-12-23',hour:0,subject:'=SUM(1,2)'},{date:'2026-12-23',hour:23,subject:'English "HL"'}]);
 assert.ok(csv.includes('"\'=SUM(1,2)"'));
 assert.ok(csv.includes('"English ""HL"""'));
 assert.ok(!csv.includes('Grade'));assert.ok(!csv.includes('Notes'));
});
