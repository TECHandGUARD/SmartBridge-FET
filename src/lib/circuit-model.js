// Original ideal resistor model. DBE Physical Sciences CAPS printed p.88, and circular S19 of 2026, 7.1.
// No physical experiment or electrical hardware is required. Ideal DC source, zero lead/internal resistance.
export const RESISTANCES=[100,200,300,400,500,600,700,800,900,1000];
export const VOLTAGES=[0,1,2,3,4,5,6,7,8,9,10,11,12];
export const CIRCUIT_MODELS=['single','series','parallel'];
export function circuitModel({voltage,resistance1,resistance2=500,mode='single'}){
 if(!VOLTAGES.includes(voltage)||!RESISTANCES.includes(resistance1)||!RESISTANCES.includes(resistance2)||!CIRCUIT_MODELS.includes(mode))throw Error('Choose a valid model setting.');
 const equivalent=mode==='single'?resistance1:mode==='series'?resistance1+resistance2:1/(1/resistance1+1/resistance2);
 const current=voltage/equivalent;
 const current1=mode==='parallel'?voltage/resistance1:current;
 const current2=mode==='single'?null:mode==='parallel'?voltage/resistance2:current;
 const voltage1=mode==='parallel'?voltage:current1*resistance1;
 const voltage2=mode==='single'?null:mode==='parallel'?voltage:current2*resistance2;
 return {voltage,resistance1,resistance2,mode,equivalent,current,current1,current2,voltage1,voltage2};
}
export function formatModelValue(n){return n==null?'—':Number(n.toFixed(4)).toString();}
export function trialSignature(trial){return [trial.mode,trial.voltage,trial.resistance1,trial.mode==='single'?0:trial.resistance2].join(':');}
export function appendCircuitTrial(previous,trial){if(previous.some(t=>trialSignature(t)===trialSignature(trial))||previous.length>=12)return previous;return [...previous,trial];}
export function comparableTrialSeries(trials,model){return trials.filter(t=>t.mode===model.mode&&t.resistance1===model.resistance1&&(model.mode==='single'||t.resistance2===model.resistance2)).sort((a,b)=>a.voltage-b.voltage);}
export function circuitWorksheet(trials=[]){if(!trials.length)return '';return ['SMARTBRIDGE FET ORIGINAL IDEAL CIRCUIT MODEL — GENERATED VALUES, NOT PHYSICAL MEASUREMENTS','Model | Voltage (V) | R1 (ohms) | R2 (ohms) | Equivalent R (ohms) | Total current (A) | R1 current (A) | R2 current (A) | R1 voltage (V) | R2 voltage (V)',...trials.map(t=>[t.mode,t.voltage,t.resistance1,t.mode==='single'?'—':t.resistance2,formatModelValue(t.equivalent),formatModelValue(t.current),formatModelValue(t.current1),formatModelValue(t.current2),formatModelValue(t.voltage1),formatModelValue(t.voltage2)].join(' | ')),'Assumptions: ideal voltage source, ideal ohmic resistors at constant temperature; no internal resistance. Compare only trials with the same resistor arrangement and resistances for the current-versus-voltage relationship.'].join('\n');}

// Reference nodes are named by physical terminal, not screen coordinates.
// The source is ideal, the switch is on the positive supply lead. No floating
// disconnected branches: opening the switch leaves the load connected to return.
export function circuitBench(model,closed){
 if(typeof closed!=='boolean')throw Error('Invalid switch state');
 const m=closed?model:{...model,current:0,current1:0,current2:model.mode==='single'?null:0,voltage1:0,voltage2:model.mode==='single'?null:0};
 const potentials={positive:model.voltage,negative:0,r1In:closed?model.voltage:0,r1Out:model.mode==='series'?m.voltage2:0};
 if(model.mode==='series'){potentials.r2In=m.voltage2;potentials.r2Out=0;}
 if(model.mode==='parallel'){potentials.r2In=potentials.r1In;potentials.r2Out=0;}
 return {...m,potentials,closed};
}
export function probeVoltage(bench,red,black){
 if(!Object.hasOwn(bench.potentials,red)||!Object.hasOwn(bench.potentials,black))return null;
 return bench.potentials[red]-bench.potentials[black];
}
export function circuitGraphScale(trials,model){
 // Common domain for all recorded closed ideal trials and selected setting.
 // Once recorded, a larger-current run keeps the scale for comparisons.
 return Math.max(1,...[...trials,model].map(t=>12/t.equivalent*1000));
}
