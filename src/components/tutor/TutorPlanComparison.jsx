import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { currentTutorProPrice, estimateTutorPlanComparison } from '@/lib/tutor-plan-comparison';
import { isDashboardSectionEnabled, isReleaseFeatureEnabled } from '@/lib/release-scope';
import { tutorQuickGroups } from './TutorQuickActions';

const rand=cents=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR',maximumFractionDigits:2}).format(cents/100);
export default function TutorPlanComparison({prices,premiumAccess,premiumLoading,premiumError,isOnTrial}){
 const [rate,setRate]=useState('');
 const [sessions,setSessions]=useState('');
 const pro=currentTutorProPrice(prices);
 const estimate=pro.state==='ready'?estimateTutorPlanComparison(rate,sessions,pro.cents):null;
 const premiumTools=[['Lesson Planner','lesson-planner','lessonPlanning'],['Quiz Builder','quiz-builder','quizAuthoring']].filter(([,key,flag])=>isDashboardSectionEnabled('tutor',key)&&isReleaseFeatureEnabled(flag)).map(([label])=>label);
 return <section aria-labelledby="tutor-plan-comparison-title" className="min-w-0 rounded-3xl border bg-card p-4 sm:p-6 space-y-5">
  <header>
   <p className="font-semibold text-primary text-sm">CHOOSE THE RIGHT PLAN FOR YOUR PRACTICE</p>
   <h2 id="tutor-plan-comparison-title" className="font-playfair font-bold text-2xl mt-2">Basic or Tutor Pro?</h2>
   <p className="mt-2 tutor-body-copy text-base leading-relaxed text-muted-foreground">Compare the current plan terms, the teaching tools you actually need and your own hypothetical booking costs. No subscription is selected or purchased here.</p>
   <p className="mt-2 rounded-xl border bg-muted/30 p-3 text-base" role="status">{premiumLoading?'Checking your current access…':premiumError?'Current access could not be confirmed. Review your account before buying anything.':isOnTrial?'Your account currently has trial access. Review the trial expiry and plan details.':premiumAccess?'Your account currently has Premium access. Review your account and published terms for details.':'No active Premium access was reported for your account.'}</p>
  </header>
  <div className="grid min-w-0 gap-2 rounded-2xl border bg-muted/30 p-3" aria-label="Plan costs at a glance">
   <div className="min-w-0 flex flex-wrap justify-between gap-2"><span className="font-semibold">Basic · Standard</span><span className="font-semibold">R0 subscription</span></div>
   <div className="min-w-0 flex flex-wrap justify-between gap-2 border-t pt-2"><span className="font-semibold">Tutor Pro</span><span className="font-semibold break-words">{pro.state==='ready'?rand(pro.cents)+' / one month':pro.state==='checking'?'Checking price…':'Price unavailable'}</span></div>
   <p className="text-muted-foreground">Booking fee terms differ; see the comparison below.</p>
  </div>
  <div className="grid min-w-0 gap-4 md:grid-cols-2" aria-label="Tutor subscription plan comparison">
   <article className="min-w-0 rounded-2xl border p-4 sm:p-6 space-y-3" aria-labelledby="standard-plan-title">
    <h3 id="standard-plan-title" className="text-xl font-semibold">Basic <span className="text-muted-foreground">(Standard)</span></h3>
    <p className="text-3xl font-semibold">R0 <span className="text-base font-normal text-muted-foreground">monthly fee</span></p>
    <p className="font-semibold text-lg">Start with the essentials</p>
    <p className="leading-relaxed text-base">The existing free Standard plan does not charge a monthly subscription.</p>
    <div className="rounded-xl bg-muted/50 p-3 space-y-1">
     <p className="font-semibold">Standard booking fee</p>
     <p>10% of the session price + R20, capped at the session price.</p>
    </div>
    <p className="leading-relaxed"><strong>Consider Basic if:</strong> you are starting your practice, expect occasional bookings or do not currently need the Premium-gated teaching tools.</p>
   </article>
   <article className="min-w-0 rounded-2xl border p-4 sm:p-6 space-y-3" aria-labelledby="pro-plan-title">
    <h3 id="pro-plan-title" className="text-xl font-semibold">Tutor Pro</h3>
    {pro.state==='ready'?<p className="text-3xl font-semibold break-words" aria-label="Current Tutor Pro catalogue price">{rand(pro.cents)} <span className="text-base font-normal text-muted-foreground">for one month</span></p>:<p className="text-base font-semibold" role="status">{pro.state==='checking'?'Checking current Tutor Pro price…':'Current Tutor Pro price unavailable. Review plan details before deciding.'}</p>}
    {pro.state==='unavailable'&&prices?.refetch&&<Button type="button" variant="outline" onClick={()=>void prices.refetch()}>Refresh current price</Button>}
    <p className="font-semibold text-lg">Compare professional teaching support</p>
    <p className="leading-relaxed">Eligible Tutor Pro accounts may have a zero platform booking fee; eligibility and actual fee terms must be confirmed. Where online purchase is available, the published plan describes a one-month one-off payment, without automatic renewal.</p>
    {premiumTools.length>0&&<div className="rounded-xl bg-muted/50 p-3 space-y-2">
     <p className="font-semibold">Premium access tools</p>
     <ul className="space-y-2">{premiumTools.map(tool=><li key={tool} className="flex items-start gap-2"><CheckCircle2 size={18} className="shrink-0 text-primary mt-1" aria-hidden="true"/><span>{tool}</span></li>)}</ul>
     <p>Subject to verified entitlement, permissions and release availability. Eligible trial access may apply.</p>
    </div>}
    <p className="leading-relaxed"><strong>Consider Pro if:</strong> you expect to use the Premium teaching tools frequently, or the verified subscription and fee terms suit your practice.</p>
   </article>
  </div>
  <section aria-labelledby="plan-workspace-details" className="rounded-2xl border bg-card p-4 sm:p-5">
   <h3 id="plan-workspace-details" className="text-xl font-semibold">Compare the tools in your Tutor Hub</h3>
   <p className="mt-2 leading-relaxed text-muted-foreground">Both columns describe access for verified tutors, not a promise of eligibility or availability.</p>
   <div className="mt-4 grid gap-3">
    {tutorQuickGroups.map(group=>{
     const names=group.actions.filter(tool=>isDashboardSectionEnabled('tutor',tool.key)).map(tool=>tool.label);
     return names.length>0&&<div key={group.id} className="rounded-xl border p-3 sm:p-4">
      <h4 className="font-semibold text-lg">{group.title}</h4>
      <p className="mt-1 leading-relaxed">{names.join(' · ')}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-muted/40 p-3"><strong>Basic:</strong> Existing workspace access*</p><p className="rounded-lg bg-primary/5 p-3"><strong>Tutor Pro:</strong> Existing workspace access*</p></div>
     </div>;
    })}
    {premiumTools.length>0&&<div className="rounded-xl border border-primary/35 p-3 sm:p-4">
     <h4 className="font-semibold text-lg">Premium-gated teaching tools</h4>
     <p className="mt-1 leading-relaxed">{premiumTools.join(' · ')}</p>
     <div className="mt-3 grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-muted/40 p-3"><strong>Basic:</strong> Requires eligible trial or Premium access.</p><p className="rounded-lg bg-primary/5 p-3"><strong>Tutor Pro:</strong> Subject to verified Premium entitlement and release availability.</p></div>
    </div>}
   </div>
   <p className="mt-3 text-muted-foreground">*Available professional workspaces are not automatically Pro-exclusive. Applicable account permissions and current feature availability still apply.</p>
  </section>
  <details className="min-w-0 rounded-2xl border p-4 sm:p-5">
   <summary className="font-semibold text-lg min-h-11 cursor-pointer">Compare a hypothetical month of booking costs</summary>
   <p className="mt-2 leading-relaxed text-muted-foreground">Enter a fictional or planning-only one-hour session price and a whole count of bookings. These are separate from your business scenario below and are not saved or sent.</p>
   <div className="grid min-w-0 gap-4 md:grid-cols-2 mt-4">
    <label className="block min-w-0 font-medium">Example one-hour session price (R)<input className="mt-2 block w-full rounded-lg border bg-background px-3 py-2 min-h-11" type="number" inputMode="decimal" min="0" max="10000" step="0.01" value={rate} onChange={e=>setRate(e.target.value)}/></label>
    <label className="block min-w-0 font-medium">Example whole one-hour paid bookings per month<input className="mt-2 block w-full rounded-lg border bg-background px-3 py-2 min-h-11" type="number" inputMode="numeric" min="0" max="744" step="1" value={sessions} onChange={e=>setSessions(e.target.value)}/></label>
   </div>
   <p className="mt-2">Choose realistic values for your own practice. No number of bookings or income is guaranteed.</p>
   {pro.state!=='ready'?<p className="mt-3 text-muted-foreground">A valid current Tutor Pro catalogue price is required before a cost comparison can be shown.</p>:estimate?
    <div className="mt-4 space-y-3" aria-live="polite">
     <div className="grid min-w-0 gap-3 md:grid-cols-2">
      <div className="rounded-xl border p-4 min-w-0"><p className="font-semibold">Illustrative Standard fees</p><p className="text-2xl font-semibold break-words">{rand(estimate.standardCents)}</p><p>Based on {rand(estimate.feePerSession)} per example booking, plus R0 monthly fee.</p></div>
      <div className="rounded-xl border p-4 min-w-0"><p className="font-semibold">One-month Pro price alone</p><p className="text-2xl font-semibold break-words">{rand(estimate.proCents)}</p><p>Illustration assumes zero platform booking fees only if eligible. Actual additional fees may apply.</p></div>
     </div>
     <p className="font-medium">{estimate.outcome==='standard-lower'?'In this example, Standard booking fees are lower than the Pro subscription price alone.':estimate.outcome==='conditional-pro-lower'?'If zero platform booking fees apply, the Pro price is below the illustrative Standard fees. Confirm eligibility and compare the tools you need.':'In this example, Standard fees equal the Pro subscription price alone; compare the verified fee terms and tools you need.'}</p>
     <p className="text-muted-foreground">No tax, refunds, cancellations or other operating costs included; this is not a bill, price quote, verified earnings, or a recommendation to purchase.</p>
    </div>:<p className="mt-3 text-muted-foreground">Enter a price from R0 to R10,000 and a whole booking count from 0 to 744.</p>}
   <Button type="button" variant="ghost" className="mt-3" onClick={()=>{setRate('');setSessions('');}}>Clear comparison example</Button>
  </details>
  <div className="flex flex-col gap-3 border-t pt-4"><p className="flex items-start gap-2 text-muted-foreground"><CircleHelp size={20} className="shrink-0 mt-1 text-primary" aria-hidden="true"/>Review current published fees, access terms and checkout availability before making a choice.</p><Button asChild variant="outline"><Link to="/premium">View current plan details</Link></Button></div>
 </section>;
}
