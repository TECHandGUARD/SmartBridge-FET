import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateTutorBusiness, BUSINESS_DEFAULTS, validBusinessField } from '../src/lib/tutor-business-planner.js';
const sample={hourlyRate:'150',scheduledHours:'32',workBudgetHours:'48',fillPercent:'65',preparationMinutes:'20',monthlyCosts:'300',sessionCost:'10',deductionPercent:'10'};
test('private hypothetical scenario calculates costs and bounded capacity',()=>{
 const r=estimateTutorBusiness(sample);
 assert.equal(r.paidHours,20.8);assert.equal(r.gross,3120);assert.equal(r.variable,520);assert.equal(r.fixed,300);assert.equal(r.contribution,2300);assert.equal(r.totalTime,27.73);assert.equal(r.effectiveHourly,82.93);assert.equal(r.breakEvenHours,3);assert.equal(r.breakEvenStatus,'projected-met');assert.equal(r.maxWholePaidSessions,32);assert.deepEqual(r.warnings,[]);
});
test('rejects invalid input, non-decimal forms and impossible steps',()=>{
 for(const invalid of [BUSINESS_DEFAULTS,{...sample,fillPercent:101},{...sample,monthlyCosts:'NaN'},{...sample,hourlyRate:-1},{...sample,scheduledHours:745},{...sample,deductionPercent:Infinity},{...sample,preparationMinutes:181},{...sample,sessionCost:10001},{...sample,hourlyRate:'0x96'},{...sample,hourlyRate:'1e-320'},{...sample,hourlyRate:1e-320},{...sample,scheduledHours:0.000000000001},{...sample,scheduledHours:'1e-320'},{...sample,scheduledHours:'1.1'},{...sample,workBudgetHours:'1.1'},{...sample,monthlyCosts:'1.001'},{...sample,deductionPercent:'0.01'},{...sample,fillPercent:'1.5'}])assert.equal(estimateTutorBusiness(invalid),null);
 assert.equal(validBusinessField('hourlyRate','150.00'),true);
});
test('break-even distinguishes capacity, projected demand, margin and zero fixed costs',()=>{
 assert.equal(estimateTutorBusiness({...sample,scheduledHours:2,monthlyCosts:3000}).breakEvenStatus,'beyond-capacity');
 assert.equal(estimateTutorBusiness({...sample,fillPercent:0}).breakEvenStatus,'projected-shortfall');
 assert.equal(estimateTutorBusiness({...sample,monthlyCosts:0}).breakEvenStatus,'no-fixed-costs');
 assert.equal(estimateTutorBusiness({...sample,monthlyCosts:0,hourlyRate:0,sessionCost:0}).breakEvenStatus,'no-surplus');
 assert.equal(estimateTutorBusiness({...sample,monthlyCosts:0,hourlyRate:0,sessionCost:10}).breakEvenStatus,'zero-only');
 assert.equal(estimateTutorBusiness({...sample,deductionPercent:100}).breakEvenStatus,'not-achievable');
 const noHours=estimateTutorBusiness({...sample,scheduledHours:0});assert.equal(noHours.contribution,-300);assert.equal(noHours.effectiveHourly,null);
});
test('capacity never silently clips the scenario and warns about full demand',()=>{
 const extreme=estimateTutorBusiness({...sample,scheduledHours:744,workBudgetHours:744,fillPercent:100,preparationMinutes:180});
 assert.equal(extreme.totalTime,2976);assert.equal(extreme.maxWholePaidSessions,186);assert.equal(extreme.warnings.length,2);
 const partial=estimateTutorBusiness({...sample,workBudgetHours:30});assert.equal(partial.totalTime,27.73);assert.equal(partial.maxWholePaidSessions,22);assert.equal(partial.warnings.length,2);
 const exact=estimateTutorBusiness({...sample,scheduledHours:30,workBudgetHours:40,fillPercent:100,preparationMinutes:20});assert.equal(exact.maxWholePaidSessions,30);assert.deepEqual(exact.warnings,[]);
});
