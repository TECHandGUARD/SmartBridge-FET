import {useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
const empty={owner:null,requests:[],pendingCount:null,error:false,loaded:false,checking:false};
export function useAdminMoneyQueue(userId,isAdmin){
 const [snapshot,setSnapshot]=useState(empty);
 const seq=useRef(0),busy=useRef(false);
 const reload=useCallback(async()=>{
  const version=++seq.current;
  if(!userId||!isAdmin){setSnapshot({...empty,owner:userId});return;}
  busy.current=true;
  setSnapshot(previous=>previous.owner===userId?{...previous,checking:true}:{...empty,owner:userId,checking:true});
  try{
   const {data,error}=await withTimeout(supabase.rpc('yoco_admin_money_queue'),8000);
   if(error||!Array.isArray(data?.requests)||!Number.isSafeInteger(data.pending_count)||data.pending_count<0||data.requests.some(row=>!row?.id||!row.booking_id||!['refund','payout'].includes(row.request_kind)||!['pending','approved'].includes(row.status)||!Number.isSafeInteger(Number(row.amount_cents))||Number(row.amount_cents)<=0))throw Error('Unavailable');
   if(seq.current===version)setSnapshot({owner:userId,requests:data.requests,pendingCount:data.pending_count,error:false,loaded:true,checking:false});
  }catch{
   if(seq.current!==version)return;
   // Drop unverified details immediately; only the existing count RPC can
   // report a private pending count without a verified factor.
   setSnapshot({...empty,owner:userId,error:true,checking:true});
   let count=null;
   try{const {data,error}=await withTimeout(supabase.rpc('yoco_admin_money_pending_count'),5000);if(!error&&Number.isSafeInteger(data)&&data>=0)count=data;}catch{}
   if(seq.current===version)setSnapshot({owner:userId,requests:[],pendingCount:count,error:true,loaded:true,checking:false});
  }finally{if(seq.current===version)busy.current=false;}
 },[userId,isAdmin]);
 useEffect(()=>{
  if(!userId||!isAdmin){setSnapshot(empty);return;}
  let timer;
  const poll=()=>{if(document.visibilityState==='visible'&&!busy.current)void reload();};
  const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
   if(event==='INITIAL_SESSION')return;
   ++seq.current;busy.current=false;setSnapshot({...empty,owner:userId});
   clearTimeout(timer);if(event!=='SIGNED_OUT')timer=setTimeout(()=>void reload(),0);
  });
  void reload();const t=setInterval(poll,20000);
  document.addEventListener('visibilitychange',poll);window.addEventListener('focus',poll);
  return()=>{clearInterval(t);clearTimeout(timer);seq.current+=1;busy.current=false;subscription.unsubscribe();document.removeEventListener('visibilitychange',poll);window.removeEventListener('focus',poll);};
 },[reload,userId,isAdmin]);
 const active=snapshot.owner===userId&&isAdmin?snapshot:empty;
 return {...active,reload};
}
export default function FinanceApprovalInbox({queue,userId}){
 const [reasons,setReasons]=useState({}),[working,setWorking]=useState(''),[notice,setNotice]=useState('');
 const mutex=useRef(false),active=useRef(false);
 useEffect(()=>{active.current=true;setReasons({});setNotice('');return()=>{active.current=false;};},[userId]);
 const decide=async (row,decision)=>{
  if(mutex.current||queue.checking||queue.error||!queue.loaded||!queue.requests.some(r=>r.id===row.id&&r.status==='pending')||String(reasons[row.id]||'').trim().length<10)return;
  mutex.current=true;setWorking(row.id);setNotice('');
  try{
   const {data,error}=await withTimeout(supabase.rpc('decide_yoco_money_request',{request_key:row.id,decision,decision_reason:String(reasons[row.id]).trim()}),15000);
   if(error||data?.status!==decision||data.money_sent!==false)throw Error('Not confirmed');
   if(active.current)setNotice(decision==='approved'?'Approved. No money moved. Complete the separate verified payment or transfer process.':'Request declined.');
   await queue.reload();
  }catch{if(active.current)setNotice('Decision was not confirmed. Check eligibility, your authenticator and the current request before retrying.');await queue.reload();}
  finally{mutex.current=false;if(active.current)setWorking('');}
 };
 return <section id="finance-approvals" aria-label="Internal financial approvals" className="mb-6 rounded-xl border border-amber-500/40 bg-card p-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-lg">Financial approvals</h2>{queue.loaded&&typeof queue.pendingCount==='number'&&<span className="text-sm font-semibold" role="status">{queue.pendingCount} awaiting decision</span>}<Button size="sm" variant="outline" disabled={queue.checking} onClick={queue.reload}>{queue.checking?'Checking…':'Refresh'}</Button></div>
  {queue.error?<p role="alert" className="text-sm">Finance requests are unavailable. <Link className="underline text-primary" to="/admin/security">Verify your authenticator</Link> and retry.</p>:!queue.loaded?<p role="status">Checking requests…</p>:<p className="text-sm text-muted-foreground">Approving a request does not issue a refund or send a payout. All decisions are recorded. Showing up to 100 pending or approved-unsettled requests.</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {!queue.error&&queue.requests.map(row=><details key={row.id} className="rounded-lg border p-3">
   <summary className="cursor-pointer font-medium capitalize">{row.request_kind} · R{(Number(row.amount_cents)/100).toFixed(2)} · {row.status}</summary>
   <div className="mt-3 space-y-2 text-sm"><p>Booking: {row.booking_reference||row.booking_id}</p><p className="break-words whitespace-pre-wrap">Reason: {row.reason}</p><p>Booking: {row.booking_status}. Refund eligibility: {row.refund_eligibility||'Not established'}.</p>
    {row.status==='pending'?<><label htmlFor={'finance-review-'+row.id}>Decision reason</label><Textarea id={'finance-review-'+row.id} maxLength={500} value={reasons[row.id]||''} onChange={e=>setReasons(v=>({...v,[row.id]:e.target.value}))}/>
     <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!!working||queue.checking||String(reasons[row.id]||'').trim().length<10} onClick={()=>decide(row,'approved')}>Approve request</Button><Button size="sm" variant="destructive" disabled={!!working||queue.checking||String(reasons[row.id]||'').trim().length<10} onClick={()=>decide(row,'rejected')}>Decline request</Button></div></>:<p>Approved for the separate finance workflow, not yet confirmed as paid.</p>}
   </div>
  </details>)}
 </section>;
}
