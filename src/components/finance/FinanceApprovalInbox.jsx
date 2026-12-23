import {useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
export function useAdminMoneyQueue(userId,isAdmin){
 const [snapshot,setSnapshot]=useState({owner:null,requests:[],pendingCount:0,error:false,loaded:false});
 const seq=useRef(0);
 const reload=useCallback(async()=>{
  const version=++seq.current;
  if(!userId||!isAdmin){setSnapshot({owner:userId,requests:[],pendingCount:0,error:false,loaded:false});return;}
  try{
   const {data,error}=await supabase.rpc('yoco_admin_money_queue');
   if(error||!Array.isArray(data?.requests)||typeof data.pending_count!=='number')throw Error('Unavailable');
   if(seq.current===version)setSnapshot({owner:userId,requests:data.requests,pendingCount:data.pending_count,error:false,loaded:true});
  }catch{
   // A signed-in administrator can see only the pending count without a verified factor.
   let count=null;
   try{const {data,error}=await supabase.rpc('yoco_admin_money_pending_count');if(!error&&typeof data==='number')count=data;}catch{}
   if(seq.current===version)setSnapshot({owner:userId,requests:[],pendingCount:count,error:true,loaded:true});
  }
 },[userId,isAdmin]);
 useEffect(()=>{void reload();const t=setInterval(reload,20000);return()=>{clearInterval(t);seq.current+=1;};},[reload]);
 const active=snapshot.owner===userId&&isAdmin?snapshot:{requests:[],pendingCount:0,error:false,loaded:false};
 return {...active,reload};
}
export default function FinanceApprovalInbox({queue,userId}){
 const [reasons,setReasons]=useState({}),[working,setWorking]=useState(''),[notice,setNotice]=useState('');
 const mutex=useRef(false),active=useRef(false);
 useEffect(()=>{active.current=true;setReasons({});setNotice('');return()=>{active.current=false;};},[userId]);
 const decide=async (row,decision)=>{
  if(mutex.current||String(reasons[row.id]||'').trim().length<10)return;
  mutex.current=true;setWorking(row.id);setNotice('');
  try{
   const {data,error}=await supabase.rpc('decide_yoco_money_request',{request_key:row.id,decision,decision_reason:String(reasons[row.id]).trim()});
   if(error||data?.status!==decision||data.money_sent!==false)throw Error('Not confirmed');
   if(active.current)setNotice(decision==='approved'?'Approved. No money moved. Complete the separate verified payment or transfer process.':'Request declined.');
   await queue.reload();
  }catch{if(active.current)setNotice('Decision was not confirmed. Check eligibility, your authenticator and the current request before retrying.');}
  finally{mutex.current=false;if(active.current)setWorking('');}
 };
 return <section aria-label="Internal financial approvals" className="mb-6 rounded-xl border border-amber-500/40 bg-card p-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-lg">Financial approvals</h2>{queue.loaded&&typeof queue.pendingCount==='number'&&<span className="text-sm font-semibold" role="status">{queue.pendingCount} awaiting decision</span>}<Button size="sm" variant="outline" onClick={queue.reload}>Refresh</Button></div>
  {queue.error?<p role="alert" className="text-sm">Finance requests are unavailable. <Link className="underline text-primary" to="/admin/security">Verify your authenticator</Link> and retry.</p>:!queue.loaded?<p role="status">Checking requests…</p>:<p className="text-sm text-muted-foreground">Approving a request does not issue a refund or send a payout. All decisions are recorded.</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {!queue.error&&queue.requests.map(row=><details key={row.id} className="rounded-lg border p-3">
   <summary className="cursor-pointer font-medium capitalize">{row.request_kind} · R{(Number(row.amount_cents)/100).toFixed(2)} · {row.status}</summary>
   <div className="mt-3 space-y-2 text-sm"><p>Booking: {row.booking_reference||row.booking_id}</p><p className="break-words whitespace-pre-wrap">Reason: {row.reason}</p><p>Booking: {row.booking_status}. Refund eligibility: {row.refund_eligibility||'Not established'}.</p>
    {row.status==='pending'?<><label htmlFor={'finance-review-'+row.id}>Decision reason</label><Textarea id={'finance-review-'+row.id} maxLength={500} value={reasons[row.id]||''} onChange={e=>setReasons(v=>({...v,[row.id]:e.target.value}))}/>
     <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!!working||String(reasons[row.id]||'').trim().length<10} onClick={()=>decide(row,'approved')}>Approve request</Button><Button size="sm" variant="destructive" disabled={!!working||String(reasons[row.id]||'').trim().length<10} onClick={()=>decide(row,'rejected')}>Decline request</Button></div></>:<p>Approved for the separate finance workflow, not yet confirmed as paid.</p>}
   </div>
  </details>)}
 </section>;
}
