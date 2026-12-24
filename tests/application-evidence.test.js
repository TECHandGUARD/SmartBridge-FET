import test from 'node:test';import assert from 'node:assert/strict';import {summarizeApplications,daysUntilSast} from '../src/lib/application-evidence.js';
test('application stage summaries are self-recorded, include rejected submissions, do not infer probability',()=>{
 const rows=['Saved','Started','Submitted','Pending NBT','Accepted','Rejected','Waitlisted','unexpected'].map((stage,i)=>({id:i,stage,deadline:'2026-12-24'}));
 const result=summarizeApplications(rows,'2026-12-24');assert.equal(result.total,8);assert.equal(result.submitted,5);assert.equal(result.accepted,1);assert.equal(result.awaiting,3);assert.equal(result.byStage.Unknown,1);assert.equal(result.upcoming.length,2);assert.equal(result.overdue.length,0);assert.equal(daysUntilSast('2026-12-24','2026-12-24'),0);assert.equal(summarizeApplications(rows,'2026-12-25').overdue.length,2);
});
