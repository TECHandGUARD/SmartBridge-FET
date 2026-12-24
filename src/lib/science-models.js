// Original, ideal educational models based on DBE Physical Sciences CAPS printed pp.27 and 127.
// All simulated values are generated locally, not measured; never a laboratory procedure.
export const WAVE_FREQUENCIES=[1,2,3,4],WAVE_SPEEDS=[2,3,4],WAVE_AMPLITUDES=[0.1,0.2,0.3,0.4,0.5];
export function waveModel(frequency,speed,amplitude){
 if(!WAVE_FREQUENCIES.includes(frequency)||!WAVE_SPEEDS.includes(speed)||!WAVE_AMPLITUDES.includes(amplitude))throw Error('Invalid model setting');
 return {frequency,speed,amplitude,wavelength:speed/frequency,period:1/frequency};
}
export function waveDisplacement(model,x,t=0){return model.amplitude*Math.sin(2*Math.PI*(x/model.wavelength-t/model.period));}
export function waveCrest(model,t=0){const lambda=model.wavelength;return ((lambda/4+model.speed*t)%lambda+lambda)%lambda;}
export const ACID_CONCENTRATIONS=[0.1,0.01,0.001,0.0001];
export function acidModel(kind,concentration){
 if(!['strong','weak'].includes(kind)||!ACID_CONCENTRATIONS.includes(concentration))throw Error('Invalid model setting');
 // Hypothetical monoprotic HA, fixed Ka=1e-5, 25°C ideal dilute approximation.
 // Weak HA ⇌ H+ + A− gives Ka=x²/(C−x). Stable quadratic root; water contribution negligible at these C.
 const ka=1e-5,h=kind==='strong'?concentration:2*ka*concentration/(Math.sqrt(ka*ka+4*ka*concentration)+ka);
 return {kind,concentration,h,ph:-Math.log10(h),ionisedPercent:100*h/concentration};
}
export function appendModelTrial(previous,row,keys){
 if(previous.length>=12||previous.some(old=>keys.every(k=>old[k]===row[k])))return previous;
 return [...previous,row];
}
export const scienceNumber=n=>Number(n.toPrecision(5)).toString();
export function waveWorksheet(trials){if(!trials.length)return '';return ['SMARTBRIDGE FET ORIGINAL WAVE MODEL — GENERATED VALUES, NOT PHYSICAL MEASUREMENTS','Speed (m/s) | Frequency (Hz) | Amplitude (m) | Wavelength (m) | Period (s)',...trials.map(t=>[t.speed,t.frequency,t.amplitude,t.wavelength,t.period].map(scienceNumber).join(' | ')),'Ideal transverse wave: v=fλ, T=1/f. Compare frequency at fixed speed or amplitude at fixed frequency/speed.'].join('\n');}
export function acidWorksheet(trials){if(!trials.length)return '';return ['SMARTBRIDGE FET ORIGINAL ACID MODEL — GENERATED VALUES, NOT PHYSICAL MEASUREMENTS','Acid model | Analytical concentration (mol/L) | Hydronium (mol/L) | pH | Ionised (%)',...trials.map(t=>[t.kind,...[t.concentration,t.h,t.ph,t.ionisedPercent].map(scienceNumber)].join(' | ')),'Ideal hypothetical monoprotic acids at 25 °C; weak model Ka=1×10^-5. Weak-acid equilibrium values illustrate strength concept rather than an additional exam calculation requirement. No physical handling or titration.'].join('\n');}
