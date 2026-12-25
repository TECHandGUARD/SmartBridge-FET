import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateTutorBusiness, BUSINESS_DEFAULTS } from '../src/lib/tutor-business-planner.js';
const sample={hourlyRate:'150',scheduledHours:'32',fillPercent:'65',preparationMinutes:'20',monthlyCosts:'300',sessionCost:'10',deductionPercent:'10'};
test('hypothetical business scenario calculates gross, costs, time and break-even without account data',()=>{
 const r=estimateTutorBusiness(sample);
 assert.deepEqual(r,{paidHours:20.8,gross:3120,variable:520,fixed:300,contribution:2300,totalTime:27.73,effectiveHourly:82.93,breakEvenHours:3});
});
test('empty, invalid and extreme scenarios never generate a misleading projection',()=>{
 for(const invalid of [BUSINESS_DEFAULTS,{...sample,fillPercent:101},{...sample,monthlyCosts:'NaN'},{...sample,hourlyRate:-1},{...sample,scheduledHours:745},{...sample,deductionPercent:Infinity},{...sample,preparationMinutes:181},{...sample,sessionCost:10001}])assert.equal(estimateTutorBusiness(invalid),null);
 const noHours=estimateTutorBusiness({...sample,scheduledHours:0});assert.equal(noHours.contribution,-300);assert.equal(noHours.effectiveHourly,null);
 const noMargin=estimateTutorBusiness({...sample,deductionPercent:100});assert.equal(noMargin.breakEvenHours,null);assert.ok(noMargin.contribution<0);
});
