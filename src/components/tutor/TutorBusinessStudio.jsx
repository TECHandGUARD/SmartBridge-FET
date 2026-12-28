import { useState } from 'react';
import TutorPlanInterest from '@/components/onboarding/TutorPlanInterest';
import { useAuth } from '@/lib/AuthContext';
import TutorPlanComparison from './TutorPlanComparison';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Calculator, Download, ShieldCheck, Target, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BUSINESS_DEFAULTS, estimateTutorBusiness, validBusinessField, BREAK_EVEN_LABELS } from '@/lib/tutor-business-planner';

/** @type {Record<string,string>} */
const initial={...BUSINESS_DEFAULTS};
const fields=[
 ['hourlyRate','Hypothetical price per paid teaching hour (R)',0,10000,'0.01'],
 ['scheduledHours','Teaching hours made available per month',0,744,'0.5'],
 ['workBudgetHours','Personal monthly work-time budget (hours)',0,744,'0.5'],
 ['fillPercent','Estimated paid utilisation (%)',0,100,'1'],
 ['preparationMinutes','Preparation minutes per paid hour',0,180,'1'],
 ['monthlyCosts','Estimated monthly fixed costs (R)',0,1000000,'0.01'],
 ['sessionCost','Estimated other costs per paid hour (R)',0,10000,'0.01'],
 ['deductionPercent','Estimated percentage deduction (%)',0,100,'0.1'],
];
const formatR=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR',maximumFractionDigits:2}).format(n);
export default function TutorBusinessStudio({prices,premiumAccess,premiumLoading,premiumError,isOnTrial}){
 const {user}=useAuth();
 const [inputs,setInputs]=useState(initial);
 const [status,setStatus]=useState('');
 const [detailsOpen,setDetailsOpen]=useState(false);
 const result=estimateTutorBusiness(inputs);
 const exportPlan=()=>{
  if(!result)return;
  const text=['SMARTBRIDGE FET — PRIVATE TUTOR BUSINESS SCENARIO','Hypothetical estimates only. Not an earnings statement, tax advice, price quote or actual payment.','',...fields.map(([key,label])=>label+': '+inputs[key]),'','Estimated paid teaching hours: '+result.paidHours,'Estimated gross: '+formatR(result.gross),'Estimated contribution after selected costs: '+formatR(result.contribution),'Estimated preparation + teaching hours: '+result.totalTime,'Contribution per paid teaching and preparation hour: '+(result.effectiveHourly===null?'Not applicable':formatR(result.effectiveHourly)),'Reserved availability + projected preparation: '+result.calendarTime,'Full-demand teaching + preparation: '+result.fullyBookedTime,'Maximum whole paid sessions within time budget: '+result.maxWholePaidSessions,'Break-even paid hours: '+(result.breakEvenHours===null?'Not achievable':result.breakEvenHours),'Break-even interpretation: '+BREAK_EVEN_LABELS[result.breakEvenStatus],...result.warnings,'','Review actual platform terms, tax, cancellations and provider costs separately.'].join('\n');
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='SmartBridge-Tutor-Business-Scenario.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);setStatus('Private scenario downloaded. Review your assumptions before using it.');
 };
 return <div className="min-w-0 space-y-6">
  <section className="overflow-hidden rounded-3xl bg-[#102f2d] p-5 sm:p-8 text-white">
   <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-200"><Target className="inline mr-2" size={16} aria-hidden="true"/>Entrepreneurship studio</p>
   <h2 className="font-playfair mt-3 text-3xl font-bold">Run your tutoring practice with intention.</h2>
   <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-50">Explore what sustainable tutoring could look like before making business decisions. Price your time, account for preparation and explore realistic costs without touching your actual earnings or settings.</p>
   <div className="mt-5 flex flex-wrap gap-2"><Button asChild variant="outline" className="bg-white text-[#123b33] hover:bg-emerald-50"><Link to="/tutor-dashboard/earnings"><Wallet size={16} className="mr-2" aria-hidden="true"/>View actual earnings</Link></Button><Button asChild variant="outline" className="bg-white text-[#123b33] hover:bg-emerald-50"><Link to="/tutor-dashboard/availability">Manage schedule<ArrowUpRight size={16} className="ml-2" aria-hidden="true"/></Link></Button></div>
  </section>
  <TutorPlanComparison {...{prices,premiumAccess,premiumLoading,premiumError,isOnTrial}}/>
  <TutorPlanInterest userId={user?.id}/>
  <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
   <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-6 space-y-4" aria-label="Business scenario assumptions">
    <h2 className="font-semibold text-xl"><Calculator aria-hidden="true" size={21} className="inline mr-2 text-primary"/>Your monthly scenario</h2>
    <p className="text-sm text-muted-foreground">Enter your own estimates, using one-hour teaching sessions. Include subscription, data and equipment estimates in fixed costs if applicable; enter 0 for costs you choose not to model. No current commission or subscription fee is assumed. Your personal time budget includes preparation; allow additional time for other professional commitments and administration.</p>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">{fields.map(([key,label,min,max,step])=><label key={key} className="block min-w-0 text-sm font-medium">{label}<input type="number" className="mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" inputMode="decimal" min={min} max={max} step={step} aria-invalid={inputs[key]!==''&&!validBusinessField(key,inputs[key])} aria-describedby={inputs[key]!==''&&!validBusinessField(key,inputs[key])?'error-'+key:undefined} value={inputs[key]} onChange={e=>{const value=e.currentTarget.value;setInputs(v=>({...v,[key]:value}));setStatus('');}} />{inputs[key]!==''&&!validBusinessField(key,inputs[key])&&<span id={'error-'+key} className="mt-1 block text-xs text-destructive">Enter {min}–{max} in steps of {step}.</span>}</label>)}</div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>{setInputs({hourlyRate:'150',scheduledHours:'32',workBudgetHours:'48',fillPercent:'65',preparationMinutes:'20',monthlyCosts:'300',sessionCost:'10',deductionPercent:'10'});setStatus('Fictional example loaded. These are not SmartBridge prices or fees.');}}>Load fictional example</Button><Button variant="ghost" onClick={()=>{setInputs({...initial});setDetailsOpen(false);setStatus('Scenario cleared.');}}>Reset scenario</Button></div>
    {status&&<p role="status" className="text-sm">{status}</p>}
   </section>
   <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-6 space-y-4" aria-label="Business scenario results">
    <h2 className="font-semibold text-xl">Planning results</h2>
    <p role="status" aria-atomic="true" className="sr-only">{result?'Scenario recalculated. Hypothetical contribution '+formatR(result.contribution)+'. '+(result.warnings.length?'Workload review needed.':'Workload fits selected time budget.'):'Enter valid assumptions to calculate your scenario.'}</p>
    {!result?<p className="text-sm text-muted-foreground">Enter all assumptions within the indicated ranges to calculate your scenario.</p>:<>
     <div className="rounded-xl bg-emerald-950 p-4 text-white"><p className="text-sm text-emerald-100">Hypothetical monthly contribution</p><p className="mt-1 text-3xl font-semibold break-words">{formatR(result.contribution)}</p><p className="text-xs mt-2 text-emerald-100">After your selected costs only; before any unmodelled tax, refunds or additional expenses.</p></div>
     <div className="rounded-xl border bg-card p-3 text-sm"><strong>Teaching + preparation:</strong> {result.totalTime} hours of your {inputs.workBudgetHours}-hour personal budget.</div>
     {!!result.warnings.length&&<div className="rounded-xl border border-amber-500/60 bg-card p-3 text-sm text-foreground"><p className="font-semibold">Workload review needed</p><ul className="list-disc pl-5 mt-1 space-y-1">{result.warnings.map(w=><li key={w}>{w}</li>)}</ul></div>}
     <Button variant="outline" className="lg:hidden min-h-11 w-full" aria-controls="business-detailed-results" aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(v=>!v)}>{detailsOpen?'Hide detailed calculation':'Show detailed calculation'}</Button>
     <dl id="business-detailed-results" className={(detailsOpen?'grid':'hidden')+' lg:grid gap-3 sm:grid-cols-2'}>
      {[['Paid teaching hours',result.paidHours],['Gross scenario',formatR(result.gross)],['Estimated variable costs',formatR(result.variable)],['Estimated fixed costs',formatR(result.fixed)],['Teaching + preparation hours',result.totalTime],['Contribution per paid teaching + preparation hour',result.effectiveHourly===null?'Not applicable':formatR(result.effectiveHourly)],['Reserved slots + projected preparation',result.calendarTime],['Full-demand teaching + preparation',result.fullyBookedTime],['Maximum whole paid sessions within time budget',result.maxWholePaidSessions],['Break-even paid hours',result.breakEvenHours===null?'Not achievable':result.breakEvenHours]].map(([label,value])=><div key={label} className="rounded-xl border p-3 min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold text-lg break-words mt-1">{value}</dd></div>)}
     </dl>
     <div className="rounded-xl border p-3 text-sm"><strong>Break-even interpretation:</strong> {BREAK_EVEN_LABELS[result.breakEvenStatus]}.</div>
     <Button onClick={exportPlan} className="min-h-11"><Download size={17} className="mr-2" aria-hidden="true"/>Download private scenario</Button>
    </>}
    <p className="text-xs text-muted-foreground">Estimates are not bookings, verified earnings, a guaranteed income, or financial/tax advice. Actual fees, tax obligations, cancellation and payout terms must be checked separately.</p>
   </section>
  </div>
  <section className="rounded-2xl border bg-card p-4 sm:p-5 flex gap-3 min-w-0"><ShieldCheck size={23} className="text-primary shrink-0" aria-hidden="true"/><div><h2 className="font-semibold">Private by design</h2><p className="mt-1 text-sm text-muted-foreground">This calculator does not save your inputs, access learner records, change your prices or make financial transactions. Your local export remains on your device.</p></div></section>
 </div>;
}
