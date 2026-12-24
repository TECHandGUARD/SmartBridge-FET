import test from 'node:test';import assert from 'node:assert/strict';
import {acidModel,waveModel,waveDisplacement,waveCrest,appendModelTrial,acidWorksheet,waveWorksheet} from '../src/lib/science-models.js';
const close=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} != ${b}`);
test('transverse wave respects velocity, period, phase and amplitude controls',()=>{
 const a=waveModel(2,3,.3),b=waveModel(4,3,.3),c=waveModel(2,3,.5);close(a.wavelength,1.5);close(a.period,.5);close(b.wavelength,a.wavelength/2);close(b.period,.25);close(c.wavelength,a.wavelength);
 close(waveDisplacement(a,0,0),0);close(waveDisplacement(a,a.wavelength/4,0),a.amplitude);close(waveDisplacement(a,a.wavelength*3/4,0),-a.amplitude);
 for(const step of [0,.25,.5,.75,1]){const t=step*a.period;close(waveDisplacement(a,waveCrest(a,t),t),a.amplitude);}
 close(waveDisplacement(a,a.wavelength/2,a.period),0);assert.throws(()=>waveModel(0,3,.3));
});
test('hypothetical weak monoprotic acid satisfies mass balance and lower ionised fraction than strong at same C',()=>{
 const strong=acidModel('strong',.01),weak=acidModel('weak',.01),diluted=acidModel('weak',.001);
 close(strong.ph,2);close(strong.ionisedPercent,100);assert.ok(weak.ph>strong.ph&&weak.ionisedPercent<100);close(weak.h*weak.h/(weak.concentration-weak.h),1e-5,1e-12);
 assert.ok(diluted.ph>weak.ph&&diluted.ionisedPercent>weak.ionisedPercent);
 assert.equal(acidModel('strong',.0001).ph,4);assert.throws(()=>acidModel('weak',0));
});
test('model trials deduplicate exact settings and visibly separate generated values from measurement',()=>{
 const a=waveModel(2,3,.3);const x=appendModelTrial([],a,['frequency','speed','amplitude']);assert.equal(appendModelTrial(x,a,['frequency','speed','amplitude']),x);
 assert.match(waveWorksheet(x),/GENERATED VALUES, NOT PHYSICAL MEASUREMENTS/);assert.match(acidWorksheet([acidModel('weak',.01)]),/No physical handling/);
});
