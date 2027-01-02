import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {appendModelTrial,waveModel,waveDisplacement,waveCrest,WAVE_FREQUENCIES,WAVE_SPEEDS,WAVE_AMPLITUDES,scienceNumber} from '@/lib/science-models';
function WaveGraph({model,step}){
 const t=step*model.period/4,crest=waveCrest(model,t),next=crest+model.wavelength;
 const x=v=>38+v/8*254,y=v=>104-v/0.6*65;
 const samples=Array.from({length:401},(_,i)=>i*8/400);
 const path=samples.map((v,i)=>(i?'L':'M')+x(v)+' '+y(waveDisplacement(model,v,t))).join(' ');
 return <svg viewBox="0 0 324 210" style={{color:'#e2e8f0'}} role="img" aria-label={`Ideal transverse wave snapshot at ${scienceNumber(t)} seconds; amplitude ${model.amplitude} metres, wavelength ${scienceNumber(model.wavelength)} metres; equilibrium at zero displacement and wave moves toward increasing distance.`} className="w-full max-w-lg rounded-xl mx-auto  bg-[#172e3d]">
 <rect width="324" height="210" rx="12" fill="#172e3d"/><rect x="38" y="30" width="260" height="139" fill="#263f50" rx="5"/>{Array.from({length:13},(_,i)=><line key={i} x1={38+i*260/12} y1="30" x2={38+i*260/12} y2="169" stroke="#acc9d9" opacity=".12"/>)}{Array.from({length:7},(_,i)=><line key={i} y1={30+i*139/6} x1="38" y2={30+i*139/6} x2="298" stroke="#acc9d9" opacity=".12"/>)}
 <path d="M38 30V169H298M38 104H298" stroke="currentColor" fill="none"/>
 {[-.5,0,.5].map(v=><g key={v}><path d={`M34 ${y(v)}H38`} stroke="currentColor"/><text x="31" y={y(v)+3} fontSize="9" textAnchor="end" fill="currentColor">{v}</text></g>)}
 {[0,2,4,6,8].map(v=><g key={v}><path d={`M${x(v)} 169v4`} stroke="currentColor"/><text x={x(v)} y="184" fontSize="10" textAnchor="middle" fill="currentColor">{v}</text></g>)}
 <path d={path} fill="none" stroke="#0b1a24" strokeWidth="5" strokeLinecap="round"/><path d={path} fill="none" stroke="#7ce1d2" strokeWidth="2.5" strokeLinecap="round"/>
 <path d={`M${x(crest)} 25V${y(model.amplitude)}M${x(next)} 25V${y(model.amplitude)}M${x(crest)} 25H${x(next)}`} stroke="currentColor" strokeDasharray="3 2" fill="none"/>
 <text x={(x(crest)+x(next))/2} y="19" textAnchor="middle" fontSize="10" fill="currentColor">λ</text>
 <path d={`M${x(crest)} ${y(model.amplitude)}V104`} stroke="currentColor" strokeDasharray="2 2"/>
 <text x={x(crest)+4} y={(y(model.amplitude)+104)/2} fontSize="10" fill="currentColor">A</text>
 <text x="169" y="202" textAnchor="middle" fontSize="11" fill="currentColor">Distance (m) →</text><text x="4" y="13" fontSize="10" fill="currentColor">Displacement (m)</text>
 </svg>;
}
export default function SmartBridgeWaveModel({trials,onTrialsChange}){
 const [frequency,setF]=useState(2),[speed,setSpeed]=useState(3),[amplitude,setA]=useState(.3),[step,setStep]=useState(0),[reveal,setReveal]=useState(false),[status,setStatus]=useState('');
 const model=waveModel(frequency,speed,amplitude);
 const change=setter=>e=>{setter(Number(e.target.value));setStep(0);setReveal(false);setStatus('');};
 const record=()=>{const next=appendModelTrial(trials,model,['frequency','speed','amplitude']);if(next===trials)setStatus(trials.length>=12?'Trial limit reached. Download or clear your trials.':'This setting is already recorded.');else{onTrialsChange(next);setStatus('Model trial recorded.');}};
 return <section className="border rounded-xl p-3 sm:p-5 space-y-4 min-w-0" aria-labelledby="smartbridge-wave-title">
 <div><p className="text-xs font-semibold text-primary uppercase tracking-wide">SmartBridge original model • no external data needed</p><h4 id="smartbridge-wave-title" className="text-lg font-bold">Interactive transverse wave</h4><p className="text-sm text-muted-foreground">Compare frequency and wavelength at constant wave speed. Change amplitude separately. This is a quiet, ideal wave drawing, not a real-time sound or physical measurement.</p></div>
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="space-y-3">
 <label htmlFor="wave-speed" className="block text-sm font-semibold">Wave speed (m/s)</label><select id="wave-speed" className="w-full min-w-0 max-w-full border rounded p-2 bg-background" value={speed} onChange={change(setSpeed)}>{WAVE_SPEEDS.map(x=><option key={x} value={x}>{x} m/s</option>)}</select>
 <label htmlFor="wave-frequency" className="block text-sm font-semibold">Frequency (Hz)</label><select id="wave-frequency" className="w-full min-w-0 max-w-full border rounded p-2 bg-background" value={frequency} onChange={change(setF)}>{WAVE_FREQUENCIES.map(x=><option key={x} value={x}>{x} Hz</option>)}</select>
 <label htmlFor="wave-amplitude" className="block text-sm font-semibold">Amplitude (m)</label><select id="wave-amplitude" className="w-full min-w-0 max-w-full border rounded p-2 bg-background" value={amplitude} onChange={change(setA)}>{WAVE_AMPLITUDES.map(x=><option key={x} value={x}>{x} m</option>)}</select>
 <p className="text-sm">Predict: if frequency doubles while speed stays fixed, what happens to the spacing of crests?</p><Button type="button" variant="outline" onClick={()=>setReveal(true)} className="w-full min-w-0 max-w-full whitespace-normal h-auto min-h-10 px-2 py-2">Reveal wavelength and period</Button>
 {reveal&&<div className="rounded bg-muted p-3 space-y-2 text-sm" aria-live="polite"><p>Wavelength: <strong>{scienceNumber(model.wavelength)} m</strong> (λ = v/f)</p><p>Period: <strong>{scienceNumber(model.period)} s</strong> (T = 1/f)</p><Button type="button" className="w-full min-w-0 max-w-full whitespace-normal h-auto min-h-10 px-2 py-2" onClick={record}>Record model trial</Button></div>}
 </div><div className="min-w-0"><WaveGraph model={model} step={step}/><div className="mt-2 flex gap-2 flex-wrap justify-between items-center"><Button size="sm" variant="outline" onClick={()=>setStep(0)}>Reset snapshot</Button><Button size="sm" variant="outline" onClick={()=>setStep(s=>(s+1)%5)}>Advance ¼ period</Button><p className="text-xs text-muted-foreground">t = {scienceNumber(step*model.period/4)} s</p></div><p className="text-xs text-muted-foreground">A is measured vertically from equilibrium; λ is measured horizontally between neighbouring crests. Wave moves right while material oscillates up and down.</p></div></div>
 <p role="status" className="text-xs">{status}</p><div className="flex flex-wrap justify-between items-center"><h5 className="text-sm font-semibold">My model trials ({trials.length}/12)</h5><Button variant="outline" size="sm" disabled={!trials.length} onClick={()=>{onTrialsChange([]);setStatus('Trials cleared.');}}>Clear trials</Button></div>
 {trials.length>0&&<div className="min-w-0 w-full overflow-x-auto max-w-full"><table className="text-xs w-full"><caption>Ideal model values, not measured.</caption><thead><tr><th scope="col" className="p-1.5 text-center">v (m/s)</th><th scope="col" className="p-1.5 text-center">f (Hz)</th><th scope="col" className="p-1.5 text-center">A (m)</th><th scope="col" className="p-1.5 text-center">λ (m)</th><th scope="col" className="p-1.5 text-center">T (s)</th></tr></thead><tbody>{trials.map(t=><tr key={[t.speed,t.frequency,t.amplitude].join(':')} className="border-t">{[t.speed,t.frequency,t.amplitude,t.wavelength,t.period].map((v,i)=><td key={i} className="text-center p-1">{scienceNumber(v)}</td>)}</tr>)}</tbody></table></div>}
 <p className="text-xs text-muted-foreground">Try 2 Hz then 4 Hz at 3 m/s. Changing amplitude alone leaves wavelength unchanged. Use the paper/teacher-led practical to confirm your understanding.</p>
 </section>;
}
