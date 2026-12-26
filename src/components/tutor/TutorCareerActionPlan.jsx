import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck2, Download, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isDashboardSectionEnabled } from '@/lib/release-scope';
import { ACTION_PATHS, blankActionPlan, buildActionPlanText, validActionPlan } from '@/lib/tutor-career-action-plan';

export default function TutorCareerActionPlan({plan,setPlan}){
 const [status,setStatus]=useState('');
 const path=ACTION_PATHS.find(p=>p.id===plan.path);
 const tasks=path?.weeks.flatMap(w=>w.tasks)||[];
 const completed=tasks.filter(t=>plan.completed[t.id]===true).length;
 const valid=validActionPlan(plan);
 const selectPath=e=>{const selected=e.currentTarget.value;setPlan(v=>({...blankActionPlan(),path:selected,hours:v.hours,budget:v.budget}));setStatus('');};
 const setBudget=(key,value)=>{setPlan(v=>({...v,[key]:value}));setStatus('');};
 const exportPlan=()=>{
  const text=buildActionPlanText(plan);if(!text)return;
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='SmartBridge-30-day-Professional-Action-Plan.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);setStatus('Private action plan downloaded. Review any external sharing separately.');
 };
 return <section id="professional-action-plan" tabIndex={-1} aria-label="30-day professional action plan" className="scroll-mt-24 min-w-0 space-y-5 rounded-2xl border bg-card p-4 sm:p-6">
  <div className="rounded-2xl bg-emerald-950 text-white p-5 sm:p-6">
   <p className="text-xs tracking-widest uppercase font-semibold text-emerald-200 flex items-center gap-2"><Target size={17} aria-hidden="true"/>Career &amp; business growth</p>
   <h2 className="font-playfair text-2xl font-bold mt-2">Make the next 30 days count.</h2>
   <p className="mt-2 text-sm leading-relaxed text-emerald-50">Choose a professional path, plan your time and complete concrete work samples. Each weekly action uses tools already in SmartBridge.</p>
  </div>
  <div className="grid gap-3 sm:grid-cols-3">
   <label className="block text-sm font-medium">Choose your starting point<select className="mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" value={plan.path} onChange={selectPath}><option value="">Choose career path</option>{ACTION_PATHS.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
   <label className="block text-sm font-medium">Weekly development hours (0–40)<input className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" type="number" inputMode="decimal" min="0" max="40" step=".5" value={plan.hours} onChange={e=>setBudget('hours',e.currentTarget.value)}/></label>
   <label className="block text-sm font-medium">Optional monthly learning budget (R)<input className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" type="number" inputMode="decimal" min="0" max="10000" step="1" value={plan.budget} onChange={e=>setBudget('budget',e.currentTarget.value)}/></label>
  </div>
  <p className="text-xs text-muted-foreground">Changing career paths clears the task selections but keeps your time and budget. A blank or R0 budget is valid. Week four runs through day 30. This is a personal plan, not a payment, subscription change or estimate of actual earnings. Select a realistic time commitment.</p>
  {path?<><div className="rounded-xl border bg-primary/5 p-4 flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center"><div><h3 className="font-semibold">{path.title}</h3><p className="mt-1 text-sm text-foreground">{path.description}</p></div><div className="shrink-0"><p className="text-sm font-semibold text-foreground" aria-live="polite" aria-atomic="true">{completed} of {tasks.length} self-recorded</p><progress className="mt-1 h-2 w-full accent-primary" aria-label="Self-recorded action plan progress" max={tasks.length} value={completed}/></div></div>
   <div className="grid min-w-0 gap-3 lg:grid-cols-2">{path.weeks.map((week,index)=><article key={week.title} className="min-w-0 rounded-2xl border p-4">
    <p className="text-xs tracking-wide font-semibold uppercase text-primary flex items-center gap-2"><CalendarCheck2 size={16} aria-hidden="true"/>Week {index+1}</p><h3 className="mt-1 font-semibold text-lg">{week.title}</h3><ul className="mt-3 space-y-2">{week.tasks.map(item=><li key={item.id} className="border-t pt-2">
     <label className="min-h-11 flex items-start gap-3 cursor-pointer py-2"><input className="mt-1 h-4 w-4 shrink-0 accent-primary" type="checkbox" checked={plan.completed[item.id]===true} onChange={e=>{const checked=e.currentTarget.checked;setPlan(v=>({...v,completed:{...v.completed,[item.id]:checked}}));setStatus('');}}/><span className="min-w-0 text-sm leading-relaxed">{item.label}</span></label>
     {item.route&&isDashboardSectionEnabled('tutor',item.route.split('/').at(-1))&&<Link to={item.route} className="ml-7 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">{item.action}<ArrowUpRight size={14} className="shrink-0" aria-hidden="true"/></Link>}
    </li>)}</ul><p className="mt-3 text-sm rounded-lg border bg-muted/40 p-3"><strong>Evidence to keep:</strong> {week.evidence}</p>
   </article>)}</div></>:<div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground"><Sparkles size={18} className="inline mr-2 text-primary" aria-hidden="true"/>Select a path to see your four-week plan and self-recorded actions.</div>}
  {!valid&&path&&<p role="status" className="text-sm text-muted-foreground">Enter valid weekly hours and an optional budget within the indicated range to export.</p>}
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t pt-4">
   <p className="text-xs leading-relaxed text-muted-foreground flex items-start gap-2"><ShieldCheck size={18} className="shrink-0 text-primary" aria-hidden="true"/>Your plan is temporary: reloading, leaving the tutor workspace or switching accounts clears it. Download a readable copy to keep your progress; it cannot be imported. Nothing is sent to recruiters, posted or stored in your account. Downloaded copies remain on your device. Completion is self-recorded practice, not accredited CPD, verified competence, a booking or employment guarantee.</p>
   <div className="flex gap-2 flex-wrap shrink-0"><Button variant="outline" onClick={exportPlan} disabled={!valid}><Download size={16} className="mr-2" aria-hidden="true"/>Download private plan</Button><Button variant="ghost" onClick={()=>{setPlan(blankActionPlan());setStatus('Action plan reset.');}}>Reset action plan</Button></div>
  </div>
  <p role="status" className="text-sm">{status}</p>
 </section>;
}
