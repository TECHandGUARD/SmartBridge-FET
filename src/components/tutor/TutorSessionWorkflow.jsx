import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isDashboardSectionEnabled } from '@/lib/release-scope';

const stages=[
 {label:'Prepare',subtitle:'Before joining',items:[
  {id:'booking',label:'Review the confirmed booking and South African start time.',href:'/tutor-dashboard/bookings',action:'Review bookings'},
  {id:'objective',label:'Prepare a specific learning objective, example and understanding check.',href:'/tutor-dashboard/lesson-studio',action:'Open Lesson Studio'},
  {id:'connection',label:'Check connection, microphone and a low-data alternative to the lesson.'},
  {id:'privacy',label:'Use only approved communication channels and avoid unnecessary learner information.'},
 ]},
 {label:'Teach',subtitle:'During the lesson',items:[
  {id:'diagnose',label:'Check prior understanding before explaining the topic.'},
  {id:'practice',label:'Make time for guided and independent practice.'},
  {id:'fallback',label:'If connectivity fails, use the agreed approved fallback rather than personal channels.'},
 ]},
 {label:'Reflect',subtitle:'After the lesson',items:[
  {id:'feedback',label:'Review understanding and give specific, constructive next steps.'},
  {id:'next',label:'Record what worked and the next teaching improvement in your private reflection, if available.',href:'/tutor-dashboard/lesson-planner',action:'Open Lesson Planner (Premium access required)'},
  {id:'records',label:'Keep professional notes in approved private records; do not export identifiable learner data.'},
 ]},
];
const allItems=stages.flatMap(stage=>stage.items);
export default function TutorSessionWorkflow({checked,setChecked}){
 const finished=allItems.filter(item=>checked[item.id]===true).length;
 const [status,setStatus]=useState('');
 const reset=()=>{setChecked({});setStatus('Checklist reset.');};
 const save=()=>{
  const lines=['SMARTBRIDGE FET — PRIVATE PRACTICE CHECKLIST','Personal checklist, not attendance or booking confirmation, assessment, verified compliance or certification. No learner records included.','',...stages.flatMap(stage=>[stage.label.toUpperCase(),...stage.items.map(item=>(checked[item.id]?'[x] ':'[ ] ')+item.label),'']),'Do not include identifiable learner information in your exports.'];
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='SmartBridge-Session-Checklist.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);setStatus('Private checklist downloaded.');
 };
 return <section aria-label="Session practice workflow" className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
  <div className="flex flex-wrap gap-3 items-center justify-between">
   <div><p className="font-semibold text-xs tracking-widest text-primary uppercase flex gap-2 items-center"><ClipboardCheck size={17} aria-hidden="true"/>Professional practice</p><h2 className="font-playfair font-bold text-2xl mt-1">Your session routine</h2><p className="text-sm text-muted-foreground mt-1">A private checklist for preparation, delivery and reflection. Use it independently of your booking status.</p></div>
   <div className="rounded-xl border bg-primary/5 px-4 py-3 sm:min-w-[160px]"><p className="text-sm font-semibold text-primary" aria-live="polite" aria-atomic="true">{finished} of {allItems.length} checked</p><progress aria-label="Personal session checklist progress" value={finished} max={allItems.length} className="mt-2 w-full accent-primary h-2"/></div>
  </div>
  <div className="grid min-w-0 gap-3 lg:grid-cols-3">
   {stages.map((stage,index)=><section key={stage.label} className="rounded-2xl border min-w-0 p-4">
    <div className="flex gap-2 items-center"><span className="rounded-full bg-primary/10 text-primary px-3 py-1 font-semibold text-sm">{index+1}</span><h3 className="font-semibold text-lg">{stage.label}</h3></div><p className="text-sm mt-1 text-muted-foreground">{stage.subtitle}</p>
    <ul className="mt-3 space-y-2">{stage.items.map(item=><li key={item.id} className="border-t pt-2 min-w-0">
     <label className="flex gap-3 min-h-11 items-start py-2 cursor-pointer">
      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={checked[item.id]===true} onChange={e=>{const selected=e.currentTarget.checked;setChecked(v=>({...v,[item.id]:selected}));setStatus('');}}/>
      <span className="min-w-0 text-sm leading-relaxed">{item.label}</span>
     </label>
     {item.href&&isDashboardSectionEnabled('tutor',item.href.split('/').at(-1))&&<Link to={item.href} className="ml-7 inline-flex min-h-11 max-w-full items-center text-sm font-semibold text-primary hover:underline break-words">{item.action}<ArrowUpRight size={14} aria-hidden="true" className="shrink-0 ml-1"/></Link>}
    </li>)}</ul>
   </section>)}
  </div>
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t pt-4">
   <p className="flex items-start gap-2 text-sm text-muted-foreground"><ShieldCheck size={18} className="shrink-0 text-primary" aria-hidden="true"/>No names, marks, notes or account data are collected. Reset before your next session. Downloaded checklists remain on your device. Checklist selection stays only within this signed-in tutor workspace until reload, exit or account change; it does not confirm readiness or change booking, attendance or payout states.</p>
   <div className="flex flex-wrap gap-2"><Button variant="outline" className="min-h-11" onClick={save}>Download checklist</Button><Button variant="ghost" className="min-h-11" onClick={reset}>Reset</Button></div>
  </div>
  <p role="status" className="text-sm text-muted-foreground">{status|| (finished===allItems.length?'All personal tasks checked. This is not a confirmation of a safe or completed lesson.':'')}</p>
 </section>;
}
