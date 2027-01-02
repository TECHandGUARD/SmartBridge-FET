import {useEffect,useState} from 'react';
import {Button} from '@/components/ui/button';
import {diffusionNumber,diffusionDotCounts} from '@/lib/diffusion-model';

// Each dot represents one rounded expected particle, not an individual path.
// Equal-sized regions preserve the total of 100 without implying a membrane.
function ParticleRegion({count,x,label}) {
 return <g>
  <rect x={x} y="30" width="145" height="145" rx="12" fill="url(#sb-diffusion-glass)" stroke="#b9dce5" strokeWidth="1.5"/><rect x={x+3} y="33" width="139" height="139" rx="9" fill="none" stroke="#e3f3f7" opacity=".45"/>
  <text x={x+72.5} y="20" textAnchor="middle" fontSize="12" fill="#e4f0f6">{label}</text>
  {Array.from({length:count},(_,i)=><circle key={i} cx={x+11+((i*37)%100)%10*13.6} cy={41+Math.floor(((i*37)%100)/10)*13.6} r="4.3" fill="url(#sb-diffusion-particle)" stroke="#144e70" strokeWidth=".35"/>)}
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
   <defs><linearGradient id="sb-diffusion-glass" x2="0" y2="1"><stop stopColor="#bce5ef"/><stop offset="1" stopColor="#93bbc9"/></linearGradient><radialGradient id="sb-diffusion-particle" cx=".28" cy=".26" r=".76"><stop stopColor="#c9f4ff"/><stop offset=".38" stopColor="#49abd5"/><stop offset="1" stopColor="#12648b"/></radialGradient></defs>
   <rect width="320" height="210" rx="12" fill="#172e3d"/><rect x="3" y="27" width="314" height="151" rx="14" stroke="#7297a7" fill="#12212b"/>
   <ParticleRegion x={8} count={dots.left} label="Left"/>
   <ParticleRegion x={167} count={dots.right} label="Right"/>
   <path d="M160 30V175" stroke="#e2edf4" strokeDasharray="3 5" opacity=".5"/>
   <text x="80" y="194" textAnchor="middle" fontSize="13" fill="#e4f0f6">{diffusionNumber(frame.left)} expected</text>
   <text x="240" y="194" textAnchor="middle" fontSize="13" fill="#e4f0f6">{diffusionNumber(frame.right)} expected</text>
  </svg>
  <div className="rounded-lg bg-muted p-3 text-sm"><p className="font-semibold">{direction}</p>{flux!==null&&<p>Left → right: {diffusionNumber(frame.leftToRight)} • Right → left: {diffusionNumber(frame.rightToLeft)}</p>}<p>Total: 100 expected particles</p></div>
  <label className="block text-sm font-medium">Step {step} of {model.steps}<input type="range" min={0} max={model.steps} value={step} onChange={e=>{setPlaying(false);setStep(Number(e.target.value));}} className="block w-full h-11" aria-label="Model step"/></label>
  <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={step===0} onClick={()=>{setPlaying(false);setStep(0);}}>Restart</Button><Button type="button" disabled={step===model.steps} onClick={()=>setPlaying(p=>!p)}>{playing?'Pause':'Play steps'}</Button><Button type="button" variant="outline" disabled={step===model.steps} onClick={()=>{setPlaying(false);setStep(s=>Math.min(s+1,model.steps));}}>Next step</Button></div>
  <p className="text-xs text-muted-foreground">You can use Next step or the slider instead of playback. The divider is only a visual reference, not a membrane.</p>
 </section>;
}
