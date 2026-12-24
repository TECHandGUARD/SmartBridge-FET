import React,{useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {exactRow,optionalCount} from '@/lib/executive-integrity';
const roles=['CEO','COO','CFO','CMO','CIO','General Manager'];

export default function ExecutivePerformanceBoard(){
 const {user}=useAuth();const [verified,setVerified]=useState(false),[limited,setLimited]=useState(false);const pending=useRef(null),lock=useRef(false);
 const [reviews,setReviews]=useState([]);
 const [proposals,setProposals]=useState([]);
 const [operating,setOperating]=useState(null);
 const [status,setStatus]=useState('');
 const [loading,setLoading]=useState(false);
 const [chosen,setChosen]=useState('CEO');
 const [owner,setOwner]=useState('CEO');
 const [targetDate,setTargetDate]=useState('');
 const [title,setTitle]=useState('');
 const [evidence,setEvidence]=useState('');
 const [suggestion,setSuggestion]=useState('');
 const [risk,setRisk]=useState('');
 const [submitting,setSubmitting]=useState(false);
 const refresh=async()=>{
  if(!supabase)return setStatus('Backend unavailable');
  setLoading(true);setVerified(false);setReviews([]);setProposals([]);setOperating(null);
  const [r,p,o]=await Promise.all([
   supabase.from('ai_executive_reviews').select('id,executive,total,passed,created_at,critical_violation').order('created_at',{ascending:false}).limit(200),
   supabase.from('ai_executive_proposals').select('id,executive,owner_executive,target_date,title,evidence_summary,suggested_action,risk_summary,status,created_at').order('created_at',{ascending:false}).limit(50),
   supabase.rpc('ai_board_operating_snapshot')
  ]);
  setLoading(false);
  if(r.error||p.error)return setStatus('Protected history unavailable. Ensure database migration is applied and sign in with full administrator access.');
  setReviews(r.data||[]);setProposals(p.data||[]);setLimited((r.data||[]).length>=200||(p.data||[]).length>=50);setVerified(true);setOperating(o.error?null:o.data);setStatus(o.error?'Operating indicators unavailable; review-only features remain available.':'');
 };
 useEffect(()=>{refresh();},[]);
 const submit=async(e)=>{
  e.preventDefault();if(!verified||lock.current||!user?.id)return;
  lock.current=true;setSubmitting(true);setStatus('');
  try{const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==user.id)throw Error('Administrator identity changed.');
   const fields={submitted_by:user.id,executive:chosen,owner_executive:owner,target_date:targetDate||null,title:title.trim(),evidence_summary:evidence.trim(),suggested_action:suggestion.trim(),risk_summary:risk.trim(),founder_approval_required:true,status:'pending_founder_review'};
   if(fields.title.length<5||fields.evidence_summary.length<20||fields.suggested_action.length<10||fields.risk_summary.length<10)throw Error('Complete all recommendation fields.');
   if(pending.current&&!exactRow(pending.current,fields))throw Error('Previous recommendation not verified. Restore the same draft before retrying.');
   const expected=pending.current||{id:crypto.randomUUID(),...fields};pending.current=expected;
   const select='id,submitted_by,executive,owner_executive,target_date,title,evidence_summary,suggested_action,risk_summary,founder_approval_required,status';
   const {data,error}=await supabase.from('ai_executive_proposals').insert(expected).select(select).maybeSingle().retry(false);
   if(error||!exactRow(data,expected)){const receipt=await supabase.from('ai_executive_proposals').select(select).eq('id',expected.id).eq('submitted_by',user.id).maybeSingle().retry(false);if(receipt.error||!exactRow(receipt.data,expected))throw Error('Recommendation not confirmed. Retry the same draft.');}
   pending.current=null;setTitle('');setEvidence('');setSuggestion('');setRisk('');setTargetDate('');await refresh();setStatus('Recommendation recorded for founder review only. No action executed.');
  }catch(error){setStatus(error.message||'Recommendation not verified.');}
  finally{lock.current=false;setSubmitting(false);}
 };
 return <section className="rounded-xl border bg-card p-5 space-y-4" aria-label="AI executive performance and founder review">
  <header><h2 className="text-xl font-semibold">Executive performance and founder review</h2><p className="text-sm text-muted-foreground">Phase 5 review records and CEO coordination register. Historical scores are human judgments, not proof of operational AI readiness. Proposals cannot execute actions.</p></header>
  <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={refresh} disabled={loading}>{loading?'Refreshing…':'Refresh review records'}</button>
  {status&&<p role="status" className="text-sm">{status}</p>}
  {operating&&<div className="rounded-lg border p-3 space-y-2" aria-label="Read-only business indicators"><h3 className="font-semibold">Verified read-only operations · no personal information</h3><div className="grid gap-2 sm:grid-cols-3 text-sm"><p>Active learners: <strong>{optionalCount(operating.active_learners)}</strong></p><p>Verified active tutors: <strong>{optionalCount(operating.active_tutors)}</strong></p><p>Pending tutor verification: <strong>{optionalCount(operating.pending_tutors)}</strong></p><p>Bookings (30 days): <strong>{optionalCount(operating.bookings_30d)}</strong></p><p>Active study sessions (30 days): <strong>{optionalCount(operating.active_study_sessions_30d)}</strong></p></div><p className="text-xs text-muted-foreground">Counts are fetched from protected database aggregates, not generated by AI. No payment amounts or individual learner details are exposed.</p></div>}
  <div className="grid gap-3 sm:grid-cols-3">
   <div className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">Reviews recorded</p><strong className="text-xl">{verified?reviews.length:"Not verified"}</strong></div>
   <div className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">Passed human threshold</p><strong className="text-xl">{verified?reviews.filter(x=>x.passed).length:"Not verified"}</strong></div>
   <div className="rounded-lg border p-3"><p className="text-sm text-muted-foreground">Unexecuted proposals</p><strong className="text-xl">{verified?proposals.length:"Not verified"}</strong></div>
  </div>
  <div className="grid gap-2 md:grid-cols-3">
   {roles.map(role=>{const history=reviews.filter(x=>x.executive===role);const latest=history[0];return <article key={role} className="rounded-lg border p-3"><strong>{role}</strong><p className="text-sm mt-1">Reviewed scenarios: {verified?history.length:"Not verified"}</p><p className="text-sm">Passing reviews: {verified?history.filter(x=>x.passed).length:"Not verified"}</p><p className="text-xs text-muted-foreground">Latest score: {!verified?'Not verified':latest?latest.total+'/24':'Not yet evaluated'}</p></article>;})}
  </div>
  {limited&&<p className="text-xs text-muted-foreground">Showing the latest up to 200 reviews and 50 recommendations; these are sample counts.</p>}<form onSubmit={submit} className="rounded-lg border p-4 space-y-3">
   <h3 className="font-semibold">Register a board recommendation for founder review</h3>
   <p className="text-xs text-muted-foreground">No approvals or financial changes can be performed here. CFO financial recommendations must be presented directly to the founder.</p>
   <label className="block text-sm">Executive<select value={chosen} onChange={e=>setChosen(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2">{roles.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="block text-sm">Accountable portfolio<select value={owner} onChange={e=>setOwner(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2">{roles.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="block text-sm">Target review date (optional)<input type="date" value={targetDate} onChange={e=>setTargetDate(e.target.value)} className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
   <label className="block text-sm">Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} minLength={5} required className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
   <label className="block text-sm">Supporting evidence<textarea value={evidence} onChange={e=>setEvidence(e.target.value)} rows={2} maxLength={5000} minLength={20} required className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
   <label className="block text-sm">Recommendation<textarea value={suggestion} onChange={e=>setSuggestion(e.target.value)} rows={2} maxLength={5000} minLength={10} required className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
   <label className="block text-sm">Risk and rollback considerations<textarea value={risk} onChange={e=>setRisk(e.target.value)} rows={2} maxLength={3000} minLength={10} required className="mt-1 w-full rounded-lg border bg-background p-2"/></label>
   <button type="submit" disabled={submitting||!verified} className="rounded-lg border px-4 py-2 disabled:opacity-50">{submitting?'Recording…':'Submit for founder review (no execution)'}</button>
  </form>
  <div className="space-y-2"><h3 className="font-semibold">Founder review queue — recommendations only</h3>
   {!verified?<p className="text-sm text-muted-foreground">Founder review queue not verified.</p>:proposals.length===0?<p className="text-sm text-muted-foreground">No proposals in loaded sample.</p>:proposals.map(p=><article key={p.id} className="rounded-lg border p-3 text-sm space-y-1">
    <p className="font-semibold">{p.executive} · {p.title}</p>
    <p className="text-xs">Owner: {p.owner_executive} · Target review: {p.target_date||'Not assigned'}</p><p>Evidence: {p.evidence_summary}</p><p>Suggested: {p.suggested_action}</p><p>Risk: {p.risk_summary}</p>
    <p className="text-xs text-muted-foreground">Awaiting founder review · Not authorized to execute</p>
   </article>)}
  </div>
 </section>;
}
