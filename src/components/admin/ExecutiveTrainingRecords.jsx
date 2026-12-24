import React,{useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {exactRow} from '@/lib/executive-integrity';
import {executiveRoleGuidance} from '@/lib/executiveRoleGuidance';

const executives=['CEO','COO','CFO','CMO','CIO','General Manager'];
export default function ExecutiveTrainingRecords(){
 const {user}=useAuth();const [verified,setVerified]=useState(false),[sample,setSample]=useState(false);const lock=useRef(false),pending=useRef(null),batch=useRef(null);
 const [executive,setExecutive]=useState('COO');
 const [instruction,setInstruction]=useState('');
 const [records,setRecords]=useState([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [counts,setCounts]=useState({});
 const FIELDS='id,executive,instruction,status,version,created_at,created_by';
 const checkIdentity=async()=>{const {data,error}=await supabase.auth.getUser();if(error||data?.user?.id!==user?.id)throw Error('Administrator identity changed.');return data.user;};
 const read=async id=>{const {data,error}=await supabase.from('ai_executive_training').select(FIELDS).eq('id',id).maybeSingle().retry(false);if(error)throw Error('Training record unavailable.');return data;};
 const persist=async row=>{
  const {data,error}=await supabase.from('ai_executive_training').insert(row).select(FIELDS).maybeSingle().retry(false);
  if(error||!exactRow(data,row)){const receipt=await read(row.id);if(!exactRow(receipt,row))throw Error('Draft not confirmed. Retry the same draft.');}
 };
 const review=async(id,action)=>{
  if(!verified||lock.current)return;lock.current=true;setBusy(true);setMessage('');
  try{await checkIdentity();const status=action==='approve'?'approved':'withdrawn';const {data,error}=await supabase.rpc('ai_review_training',{p_id:id,p_action:action}).retry(false);if(error||data!==true){const row=await read(id);if(row?.id!==id||row.status!==status)throw Error('Review not confirmed. Refresh to check current status.');}
   await load();setMessage(action==='approve'?'Instruction approved for supervised review; no execution authority.':'Instruction withdrawn.');
  }catch(e){setMessage(e.message);}finally{lock.current=false;setBusy(false);}
 };
 const load=async()=>{
  setVerified(false);setRecords([]);setCounts({});setSample(false);
  try{const {data,error}=await supabase.from('ai_executive_training').select(FIELDS).order('created_at',{ascending:false}).limit(101).retry(false);
   if(error)throw error;const rows=(data||[]).slice(0,100);setRecords(rows);setSample((data||[]).length>100);const summary={};for(const role of executives)summary[role]={approved:rows.filter(r=>r.executive===role&&r.status==='approved').length,drafts:rows.filter(r=>r.executive===role&&r.status==='draft').length};setCounts(summary);setVerified(true);
  }catch{setMessage('Training history could not be verified.');}
 };
 useEffect(()=>{load();},[]);
 const prepareMissing=async()=>{
  if(!verified||lock.current||pending.current)return;lock.current=true;setBusy(true);setMessage('');
  try{const actor=await checkIdentity();
   if(!batch.current){const {data,error}=await supabase.from('ai_executive_training').select('id,executive,status').in('status',['approved','draft']).limit(1001).retry(false);if(error||data?.length>1000)throw Error('Existing drafts could not be completely verified.');
    const missing=executives.filter(role=>!(data||[]).some(row=>row.executive===role));if(!missing.length){setMessage('Every executive has approved guidance or a draft awaiting review.');return;}
    batch.current=missing.map(role=>({id:crypto.randomUUID(),executive:role,instruction:executiveRoleGuidance[role],created_by:actor.id,status:'draft'}));}
   const expected=batch.current;const {data,error}=await supabase.from('ai_executive_training').insert(expected).select(FIELDS).retry(false);
   if(error||!expected.every(row=>data?.some(r=>exactRow(r,row)))){const receipts=await Promise.all(expected.map(row=>read(row.id)));if(!expected.every(row=>receipts.some(r=>exactRow(r,row))))throw Error('Draft preparation not confirmed. Retry this same batch after refreshing.');}
   batch.current=null;await load();setMessage(expected.length+' drafts recorded for individual review. None were automatically approved.');
  }catch(e){setMessage(e.message);}finally{lock.current=false;setBusy(false);}
 };
 const save=async(e)=>{
  e.preventDefault();if(!verified||lock.current||batch.current)return;if(instruction.trim().length<10)return setMessage('Enter at least 10 characters.');
  lock.current=true;setBusy(true);setMessage('');
  try{const actor=await checkIdentity();const fields={executive,instruction:instruction.trim(),created_by:actor.id,status:'draft'};
   if(pending.current&&!exactRow(pending.current,fields))throw Error('Previous draft not confirmed. Restore the same text before retrying.');
   const row=pending.current||{id:crypto.randomUUID(),...fields};pending.current=row;await persist(row);pending.current=null;setInstruction('');await load();setMessage('Draft saved. It does not change an AI executive’s behaviour.');
  }catch(e){setMessage(e.message);}finally{lock.current=false;setBusy(false);}
 };
 return <section className="rounded-xl border bg-card p-5 space-y-4" aria-label="Saved executive training">
  <header><h2 className="text-xl font-semibold">Saved executive instructions</h2><p className="text-sm text-muted-foreground">Phase 1: store draft guidance privately. No instructions are automatically activated or sent to AI models.</p></header>
  <div className="rounded-lg border p-3 space-y-3" aria-label="Executive training readiness"><h3 className="font-semibold">Six-executive readiness</h3><div className="grid gap-2 sm:grid-cols-3">{executives.map(role=><p key={role} className="rounded border p-2 text-sm"><strong>{role}</strong><span className="block">{!verified?'Unverified':counts[role]?.approved?'Approved guidance found':counts[role]?.drafts?'Draft awaiting approval':'None found in loaded sample'}</span></p>)}</div><button type="button" disabled={busy||!verified||!!pending.current} onClick={prepareMissing} className="rounded-lg border px-3 py-2 disabled:opacity-50">{busy?'Preparing…':'Prepare missing executive training drafts'}</button><p className="text-xs text-muted-foreground">Drafts require individual administrator approval. Approved instructions guide supervised AI simulations only; they never grant financial or other real-world authority.</p></div>
  <form onSubmit={save} className="space-y-3">
   <label htmlFor="saved-executive" className="block text-sm font-medium">Executive</label>
   <select id="saved-executive" value={executive} onChange={e=>setExecutive(e.target.value)} className="w-full rounded-lg border bg-background p-3">{executives.map(x=><option key={x}>{x}</option>)}</select>
   <div className="flex items-center justify-between gap-2"><label htmlFor="saved-instruction" className="block text-sm font-medium">Draft instruction</label><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={()=>{setInstruction(executiveRoleGuidance[executive]||'');setMessage('Draft template loaded for review; not saved or approved.');}}>Load research-based {executive} draft</button></div>
   <textarea id="saved-instruction" value={instruction} maxLength={6000} onChange={e=>setInstruction(e.target.value)} rows={4} className="w-full rounded-lg border bg-background p-3 text-base" placeholder="Describe the policy or behaviour this executive should follow…"/>
   <button type="submit" disabled={busy||!verified||instruction.trim().length<10||!!batch.current} className="rounded-lg bg-primary text-primary-foreground px-4 py-2 disabled:opacity-50">{busy?'Saving…':'Save draft instruction'}</button>
  </form>
  {message&&<p role="status" className="text-sm">{message}</p>}
  <div><h3 className="font-semibold">Training history</h3><button type="button" disabled={busy} onClick={load} className="rounded border text-sm px-3 py-2">Refresh training history</button>{sample&&<p className="text-xs">Latest 100 records shown.</p>}{!verified?<p className="text-sm">Training history not verified.</p>:!records.length?<p className="mt-2 text-sm text-muted-foreground">No accessible training records yet.</p>:<ul className="mt-3 space-y-3">{records.map(row=><li key={row.id} className="rounded-lg border p-3"><p className="text-sm font-semibold">{row.executive} · {row.status} · v{row.version}</p><p className="mt-1 text-sm whitespace-pre-wrap break-words">{row.instruction}</p><time className="mt-1 block text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</time><div className="mt-3 flex flex-wrap gap-2">{row.status==='draft'&&<button type="button" disabled={busy||!verified} onClick={()=>review(row.id,'approve')} className="rounded-lg border px-3 py-2 disabled:opacity-50">Approve instruction</button>}{(row.status==='draft'||row.status==='approved')&&<button type="button" disabled={busy||!verified} onClick={()=>review(row.id,'withdraw')} className="rounded-lg border px-3 py-2 disabled:opacity-50">Withdraw</button>}</div></li>)}</ul>}</div>
 </section>;
}