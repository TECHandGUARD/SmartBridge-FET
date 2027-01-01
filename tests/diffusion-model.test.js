import test from 'node:test';import assert from 'node:assert/strict';import {diffusionStep,diffusionTrial,diffusionWorksheet,diffusionDirection,diffusionDotCounts} from '../src/lib/diffusion-model.js';
import {filterStemActivities} from '../src/lib/stem-lab.js';
test('equal-volume expected exchange conserves total and tends to equilibrium without directional bias',()=>{const a=diffusionTrial(90,0.2,1),b=diffusionTrial(90,0.2,12);assert.equal(a.left,74);assert.equal(a.right,26);assert.equal(a.lastFlux,16);assert.ok(b.left>50&&b.left<51);for(const r of b.history)assert.ok(Math.abs(r.left+r.right-100)<1e-10);const eq=diffusionTrial(50,.2,4);assert.equal(eq.left,50);assert.equal(eq.right,50);assert.equal(eq.lastFlux,0);assert.equal(eq.leftToRight,10);assert.equal(eq.rightToLeft,10);assert.equal(diffusionStep(10,90,.2).net,-16);assert.throws(()=>diffusionTrial(120,.2,1));});
test('worksheet and subject filter preserve conceptual limitation',()=>{const model=diffusionTrial(80,.1,4);assert.match(diffusionWorksheet([model]),/GENERATED MODEL VALUES, NOT PHYSICAL MEASUREMENTS/);assert.deepEqual(filterStemActivities('10','',undefined,'Life Sciences').map(r=>r.id),['grade-10-diffusion']);});

test('reverse concentration gradient reverses signed net flux and prediction',()=>{
 const forward=diffusionTrial(90,.2,4),reverse=diffusionTrial(10,.2,4);
 assert.equal(diffusionDirection(10),'toward-left');assert.equal(diffusionDirection(90),'toward-right');assert.equal(diffusionDirection(50),'no-net');
 assert.ok(Math.abs(reverse.left-forward.right)<1e-10);assert.ok(Math.abs(reverse.lastFlux+forward.lastFlux)<1e-10);
 assert.ok(reverse.lastFlux<0);assert.ok(reverse.leftToRight<reverse.rightToLeft);
 assert.match(diffusionWorksheet([reverse]),/10 \| 0.2 \| 4 \| 44.816 \| 55.184 \| -3.456/);
 for(const initial of [10,20,30,40,50,60,70,80,90])for(const exchange of [.05,.1,.2,.25])for(let steps=1;steps<=12;steps++){
 const t=diffusionTrial(initial,exchange,steps);
 assert.ok(Math.abs(t.left+t.right-100)<1e-9);
 assert.ok(Math.abs(t.left-50)<=Math.abs(initial-50)+1e-9);
 assert.equal(Math.sign(t.lastFlux),Math.sign(initial-50));
 }
});

test('symbol counts preserve exactly 100 dots across every frame',()=>{
 for(const initial of [10,20,30,40,50,60,70,80,90])for(const exchange of [.05,.1,.2,.25]){
 for(const frame of diffusionTrial(initial,exchange,12).history){
 const counts=diffusionDotCounts(frame);assert.equal(counts.left+counts.right,100);
 assert.ok(Math.abs(counts.left-frame.left)<=.5);assert.ok(Math.abs(counts.right-frame.right)<=.5);
 }
 }
});
