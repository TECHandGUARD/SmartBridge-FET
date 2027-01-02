import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {diffusionNumber,diffusionDotCounts} from '@/lib/diffusion-model';

// Each dot represents one rounded expected particle, not an individual path.
// Equal-sized regions preserve the total of 100 without implying a membrane.
function ParticleRegion({count,x,label}) {
 return <g>
  <rect x={x} y="30" width="145" height="145" rx="12" fill="#e0f2fe" stroke="#0e7490" strokeWidth="1.5"/>
  <text x={x+72.5} y="20" textAnchor="middle" fontSize="12" fill="currentColor">{label}</text>
  {Array.from({length:count},(_,i)=><circle key={i} cx={x+11+((i*37)%100)%10*13.6} cy={41+Math.floor(((i*37)%100)/10)*13.6} r="4" fill="#0369a1"/>)}
 </g>;
}
export default function DiffusionExperiment({model}){
 const [step,setStep]=useState(0),[playing,setPlaying]=useState(false);
 useEffect(()=>{if(!playing)return;const timer=setInterval(()=>setStep(previous=>Math.min(previous+1,model.steps)),650);return()=>clearInterval(timer);},[playing,model.steps]);
 useEffect(()=>{if(step>=model.steps)setPlaying(false);},[step,model.steps]);
 const frame=model.history[step],dots=diffusionDotCounts(frame);
 const flux=step===0?null:frame.net;
 const direction=flux===null?'Ready to investigate':flux===0?'Balanced: movement both ways':flux>0?'Net movement: left to right':'Net movement: right to left';
 return <section className="rounded-2xl border bg-card p-3 sm:p-5 space-y-3" aria-label="Explore particle distribution">
  <div><h5 className="font-semibold text-base">Watch the particles spread</h5><p className="text-sm text-muted-foreground">Compare equal-sized regions. Each dot shows one rounded expected particle; this is a count model, not a molecular animation.</p></div>
  <svg viewBox="0 0 320 210" className="block w-full max-w-lg mx-auto text-foreground" role="img" aria-label={'Model step '+step+': left '+diffusionNumber(frame.left)+', right '+diffusionNumber(frame.right)+' expected particles'}>
   <ParticleRegion x={8} count={dots.left} label="Left"/>
   <ParticleRegion x={167} count={dots.right} label="Right"/>
   <path d="M160 30V175" stroke="currentColor" strokeDasharray="3 5" opacity=".5"/>
   <text x="80" y="194" textAnchor="middle" fontSize="13" fill="currentColor">{diffusionNumber(frame.left)} expected</text>
   <text x="240" y="194" textAnchor="middle" fontSize="13" fill="currentColor">{diffusionNumber(frame.right)} expected</text>
  </svg>
  <div className="rounded-lg bg-muted p-3 text-sm"><p className="font-semibold">{direction}</p>{flux!==null&&<p>Left → right: {diffusionNumber(frame.leftToRight)} • Right → left: {diffusionNumber(frame.rightToLeft)}</p>}<p>Total: 100 expected particles</p></div>
  <label className="block text-sm font-medium">Step {step} of {model.steps}<input type="range" min={0} max={model.steps} value={step} onChange={e=>{setPlaying(false);setStep(Number(e.target.value));}} className="block w-full h-11" aria-label="Model step"/></label>
  <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={step===0} onClick={()=>{setPlaying(false);setStep(0);}}>Restart</Button><Button type="button" disabled={step===model.steps} onClick={()=>setPlaying(p=>!p)}>{playing?'Pause':'Play steps'}</Button><Button type="button" variant="outline" disabled={step===model.steps} onClick={()=>{setPlaying(false);setStep(s=>Math.min(s+1,model.steps));}}>Next step</Button></div>
  <p className="text-xs text-muted-foreground">You can use Next step or the slider instead of playback. The divider is only a visual reference, not a membrane.</p>
 </section>;
}
