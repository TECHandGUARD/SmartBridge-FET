import test from 'node:test';
import assert from 'node:assert/strict';
import {currentTutorProPrice,estimateTutorPlanComparison} from '../src/lib/tutor-plan-comparison.js';
test('current price requires successful available catalogue; never use stale error/loading or config fallback',()=>{
 const data=[{product:'tutor_pro',amount_cents:15000}];
 assert.deepEqual(currentTutorProPrice({data,isError:true}),{state:'unavailable',cents:null});
 for(const flag of ['isLoading','isPending','isFetching'])assert.deepEqual(currentTutorProPrice({data,[flag]:true}),{state:'checking',cents:null});
 assert.deepEqual(currentTutorProPrice({data}),{state:'ready',cents:15000});
 for(const amount_cents of [null,-1,0,99,100.5,Infinity,'15000',2147483648])assert.deepEqual(currentTutorProPrice({data:[{product:'tutor_pro',amount_cents}]}),{state:'unavailable',cents:null});
});
test('exact hypothetical Standard formula, capped per booking and whole count; Pro conditional cost only',()=>{
 assert.deepEqual(estimateTutorPlanComparison('150','10',15000),{feePerSession:3500,standardCents:35000,proCents:15000,difference:20000,outcome:'conditional-pro-lower'});
 assert.equal(estimateTutorPlanComparison('15','2',15000).feePerSession,1500);
 assert.equal(estimateTutorPlanComparison('0','2',15000).standardCents,0);
 assert.equal(estimateTutorPlanComparison('150','0',15000).outcome,'standard-lower');
 assert.equal(estimateTutorPlanComparison('100','5',15000).outcome,'equal');
 assert.equal(estimateTutorPlanComparison('100.05','1',15000).feePerSession,3001);
 for(const [rate,n,c] of [['','2',15000],['-1','2',15000],['1.123','2',15000],['10001','2',15000],['10','2.5',15000],['10','745',15000],['10','-1',15000],['10','2',null],['10','2',0]])assert.equal(estimateTutorPlanComparison(rate,n,c),null);
});
