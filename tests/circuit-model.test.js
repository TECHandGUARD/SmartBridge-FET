import test from 'node:test';import assert from 'node:assert/strict';
import {circuitModel,RESISTANCES,VOLTAGES,CIRCUIT_MODELS,appendCircuitTrial,comparableTrialSeries,circuitWorksheet} from '../src/lib/circuit-model.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('ideal Ohm law, zero voltage and controlled variables',()=>{
 const a=circuitModel({voltage:6,resistance1:500});close(a.current,.012);close(a.equivalent,500);close(a.voltage1,6);
 const b=circuitModel({voltage:12,resistance1:500});close(b.current,2*a.current);
 const zero=circuitModel({voltage:0,resistance1:500});close(zero.current,0);
 const larger=circuitModel({voltage:6,resistance1:1000});close(larger.current,a.current/2);
 for(const params of [{voltage:6,resistance1:0},{voltage:13,resistance1:500},{voltage:6,resistance1:500,mode:'bad'}])assert.throws(()=>circuitModel(params));
});
test('series and parallel obey equivalent resistance and Kirchhoff conservation',()=>{
 const series=circuitModel({voltage:6,resistance1:200,resistance2:400,mode:'series'});close(series.equivalent,600);close(series.current,.01);close(series.current1,series.current2);close(series.voltage1+series.voltage2,6);
 const parallel=circuitModel({voltage:6,resistance1:200,resistance2:400,mode:'parallel'});close(parallel.equivalent,400/3);close(parallel.current,.045);close(parallel.current1+parallel.current2,parallel.current);close(parallel.voltage1,6);close(parallel.voltage2,6);
});
test('comparison isolates arrangement and resistance, bounded trials, worksheet labels model not measurement',()=>{
 const a=circuitModel({voltage:2,resistance1:500}),b=circuitModel({voltage:4,resistance1:500}),c=circuitModel({voltage:4,resistance1:400});
 let trials=appendCircuitTrial([],a);assert.equal(appendCircuitTrial(trials,a),trials);trials=appendCircuitTrial(appendCircuitTrial(trials,c),b);assert.deepEqual(comparableTrialSeries(trials,a),[a,b]);assert.match(circuitWorksheet(trials),/GENERATED VALUES, NOT PHYSICAL MEASUREMENTS/);assert.match(circuitWorksheet(trials),/0.004/);
});

test('all 3900 supported circuit settings preserve current and voltage relationships',()=>{
 for(const voltage of VOLTAGES)for(const resistance1 of RESISTANCES)for(const resistance2 of RESISTANCES)for(const mode of CIRCUIT_MODELS){
  const t=circuitModel({voltage,resistance1,resistance2,mode});close(t.current*t.equivalent,voltage);
  assert.ok(t.current>=0&&t.current1>=0&&t.current1<=t.current+1e-10);
  if(mode==='series'){close(t.current1,t.current2);close(t.voltage1+t.voltage2,voltage);}
  if(mode==='parallel'){close(t.current1+t.current2,t.current);close(t.voltage1,voltage);close(t.voltage2,voltage);}
  if(voltage===0){close(t.current,0);close(t.current1,0);}
 }
});

test('open switch has zero current and load voltage, source remains live; probes return signed difference',async()=>{
 const {circuitBench,probeVoltage}=await import('../src/lib/circuit-model.js');
 for(const voltage of VOLTAGES)for(const resistance1 of RESISTANCES)for(const resistance2 of RESISTANCES)for(const mode of CIRCUIT_MODELS){
  const model=circuitModel({voltage,resistance1,resistance2,mode}),on=circuitBench(model,true),off=circuitBench(model,false);
  close(probeVoltage(on,'positive','negative'),voltage);close(probeVoltage(off,'positive','negative'),voltage);
  close(probeVoltage(on,'r1In','r1Out'),model.voltage1);close(probeVoltage(on,'r1Out','r1In'),-model.voltage1);
  close(probeVoltage(off,'r1In','r1Out'),0);close(off.current,0);
  if(mode!=='single'){close(probeVoltage(on,'r2In','r2Out'),model.voltage2);close(probeVoltage(off,'r2In','r2Out'),0);}
  else assert.equal(probeVoltage(on,'r2In','r2Out'),null);
 }
});
test('resistance slope comparison uses shared axes across recorded series',async()=>{
 const {circuitGraphScale}=await import('../src/lib/circuit-model.js');
 const rows=[500,1000].flatMap(resistance1=>[3,6].map(voltage=>circuitModel({voltage,resistance1})));
 close(circuitGraphScale(rows,rows[0]),circuitGraphScale(rows,rows[2]));
 close((rows[1].current-rows[0].current)*1000/3,2);close((rows[3].current-rows[2].current)*1000/3,1);
});
