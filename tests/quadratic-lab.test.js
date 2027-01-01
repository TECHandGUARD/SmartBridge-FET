import test from 'node:test';
import assert from 'node:assert/strict';
import {quadraticTrial,quadraticWorksheet,shiftQuadratic} from '../src/lib/quadratic-lab.js';
import {filterStemActivities,buildLabWorksheet} from '../src/lib/stem-lab.js';
test('all 54 supported equations produce correct points, symmetry, roots and turning points',()=>{
 for(const a of [-2,-1,-.5,.5,1,2])for(let q=-4;q<=4;q++){
 const t=quadraticTrial(a,q);assert.deepEqual(t.turningPoint,[0,q]);assert.equal(t.opening,a>0?'up':'down');
 for(const p of t.curve){assert.ok(Math.abs(p.y-(a*p.x*p.x+q))<1e-12);assert.ok(Math.abs(p.y-t.curve.find(v=>Math.abs(v.x+p.x)<1e-10).y)<1e-12);}
 assert.equal(t.roots.length,q===0?1:a*q>0?0:2);
 for(const r of t.roots)assert.ok(Math.abs(a*r*r+q)<1e-10);
 }
 assert.deepEqual(quadraticTrial(1,-4).roots,[-2,2]);
 assert.throws(()=>quadraticTrial(0,0));assert.throws(()=>quadraticTrial(1,10));
});
test('Maths activity is selectable and worksheet records original values without external simulation',()=>{
 const [activity]=filterStemActivities('10','parabola',undefined,'Mathematics');assert.equal(activity.id,'grade-10-quadratic-graphs');
 const doc=buildLabWorksheet(activity,'',false,quadraticWorksheet([quadraticTrial(1,-4)]));
 assert.match(doc,/SmartBridge Lab/);assert.match(doc,/ORIGINAL QUADRATIC MODEL VALUES/);assert.match(doc,/-2, 2/);assert.doesNotMatch(doc,/undefined/);
});

test('one-unit translation preserves shape and clamps at supported boundaries',()=>{
 for(const a of [-2,-1,-.5,.5,1,2])for(let q=-4;q<=4;q++)for(const delta of [-1,1]){
  const before=quadraticTrial(a,q),after=shiftQuadratic(a,q,delta),actual=Math.max(-4,Math.min(4,q+delta))-q;
  assert.equal(after.a,a);assert.equal(after.opening,before.opening);
  for(let i=0;i<before.curve.length;i++)assert.ok(Math.abs(after.curve[i].y-before.curve[i].y-actual)<1e-10);
 }
 const t=shiftQuadratic(1,shiftQuadratic(1,0,1).q,1);assert.deepEqual(t.turningPoint,[0,2]);assert.equal(t.a,1);assert.throws(()=>shiftQuadratic(1,0,2));
});
