import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {BookOpen,Download,ShieldCheck} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {PRACTICE_STAGES,buildPracticeSummary,blankSkillsPractice} from '@/lib/tutor-skills-pathway';
export default function TutorSkillsPracticePathway({practice,setPractice}){
 const {stage,checked,revealed}=practice;
 const heading=useRef(null),focusRequested=useRef(false);
 useEffect(()=>{if(focusRequested.current){focusRequested.current=false;heading.current?.focus();}},[stage]);
 const [status,setStatus]=useState('');
 const current=PRACTICE_STAGES.find(s=>s.id===stage);
 const count=s=>s.checks.filter((_,i)=>checked[s.id]?.[i]===true).length;
 const summary=buildPracticeSummary(checked);
 const exportSummary=()=>{
  if(!summary)return;const url=URL.createObjectURL(new Blob([summary],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='SmartBridge-EdTech-Practice-Summary.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);setStatus('Private self-assessment summary downloaded. Keep your own original work separately.');
 };
 return <section id="edtech-practice-pathway" tabIndex={-1} aria-label="EdTech practical pathway" className="scroll-mt-24 min-w-0 rounded-2xl border bg-card p-4 sm:p-6 space-y-5">
  <div className="rounded-2xl bg-[#102f2d] p-5 sm:p-6 text-white"><p className="text-xs uppercase tracking-widest font-semibold text-emerald-200">Professional practice pathway</p><h2 className="font-playfair text-2xl sm:text-3xl font-bold mt-2">From understanding to teaching.</h2><p className="mt-2 text-sm text-emerald-50">Acquire, deepen and create through one linked fictional Grade 10 lesson. Apply your knowledge in SmartBridge's existing teaching tools; keep your own evidence.</p></div>
  <div className="grid gap-2 sm:grid-cols-3">{PRACTICE_STAGES.map(s=><button type="button" key={s.id} aria-pressed={stage===s.id} onClick={()=>{if(stage!==s.id){focusRequested.current=true;setPractice(v=>({...v,stage:s.id}));}else heading.current?.focus();setStatus('');}} className={'min-h-11 rounded-xl border p-3 text-left bg-background hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary '+(stage===s.id?'ring-2 ring-primary':'')}><span className="text-xs font-bold uppercase text-primary">{s.stage} · {s.time} min</span><span className="block text-sm font-semibold mt-1">{s.title}</span><span className="block text-xs text-muted-foreground mt-1">{count(s)} of 4 self-checks</span></button>)}</div>
  <article className="space-y-4 rounded-xl border p-4 sm:p-5" aria-label={current.title}>
   <h3 ref={heading} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{current.title}</h3><p className="text-sm">{current.goal}</p><p className="rounded-lg bg-muted p-3 text-sm"><strong>Fictional scenario:</strong> {current.scenario}</p>
   <ol className="list-decimal space-y-2 pl-5 text-sm">{current.steps.map(step=><li key={step}>{step}</li>)}</ol>
   <Button variant="outline" onClick={()=>setPractice(v=>({...v,revealed:{...v.revealed,[stage]:!v.revealed[stage]}}))} aria-expanded={!!revealed[stage]} aria-controls={'reference-'+stage}>{revealed[stage]?'Hide reference answer':'Reveal reference answer'}</Button>
   {revealed[stage]&&<p id={'reference-'+stage} className="rounded-lg border p-3 text-sm leading-relaxed">{current.example}</p>}
   <fieldset className="space-y-2"><legend className="font-semibold mb-2">Review your own evidence</legend>{current.checks.map((label,i)=><label className="flex min-h-11 items-start gap-3 rounded-lg border p-3 cursor-pointer text-sm" key={label}><input className="mt-1 accent-primary shrink-0" type="checkbox" checked={checked[stage]?.[i]===true} onChange={e=>{const value=e.currentTarget.checked;setPractice(v=>({...v,checked:{...v.checked,[stage]:{...v.checked[stage],[i]:value}}}));setStatus('');}}/>{label}</label>)}</fieldset>
   <div aria-live="polite" className="text-sm font-semibold">{count(current)} of 4 self-checks selected</div><p className="text-sm"><strong>Evidence to keep:</strong> {current.evidence}</p>
   <Button asChild variant="outline"><Link to="/tutor-dashboard/lesson-studio"><BookOpen size={17} className="mr-2" aria-hidden="true"/>Open Lesson Studio</Link></Button>
  </article>
  <div className="text-sm space-y-2"><p><strong>Reading and guidance:</strong> <a className="underline text-primary" target="_blank" rel="noopener noreferrer" href="https://www.education.gov.za/Portals/0/CD/National%20Curriculum%20Statements%20and%20Vocational/CAPS%20FET%20_%20MATHEMATICS%20_%20GR%2010-12%20_%20Web_1133.pdf#page=26">DBE Mathematics CAPS</a> · <a className="underline text-primary" target="_blank" rel="noopener noreferrer" href="https://unesdoc.unesco.org/ark:/48223/pf0000391104">UNESCO teacher AI competency framework</a> · <a className="underline text-primary" target="_blank" rel="noopener noreferrer" href="https://www.w3.org/WAI/test-evaluate/preliminary/">WAI accessibility checks</a>.</p><p>Optional: use your own offline text editor or existing SmartBridge tools. No external AI account is needed.</p></div>
  <div className="flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck size={20} className="shrink-0 text-primary" aria-hidden="true"/><p>Use fictional examples and your own work only. Do not enter real names, marks, IDs, messages or private documents. This is self-assessed practice, not a verified qualification, SACE CPTD award, endorsement or job guarantee. Selections remain in your private tutor workspace while you use other tutor tools. Leaving the workspace, reloading, switching accounts or losing verification clears them. Downloaded summaries remain on your device and cannot be imported.</p></div>
  <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={exportSummary} disabled={!summary}><Download size={16} className="mr-2" aria-hidden="true"/>Download practice summary</Button><Button variant="ghost" onClick={()=>{setPractice(blankSkillsPractice());setStatus('Practice selections reset.');}}>Reset practice pathway</Button></div><p role="status" className="text-sm">{status}</p>
 </section>;
}
