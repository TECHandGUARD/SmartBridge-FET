import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';

const labels={pending:'Request pending approval',approved:'Approved — payment or settlement is still pending',rejected:'Request declined',request_under_review:'A request is already under review'};
const validStatuses=new Set(['pending','approved','rejected','request_under_review']);
export function useMoneyRequestStatuses(bookings,userId){
 const key=useMemo(()=>[...new Set(bookings.filter(b=>b.payment_mode==='live'&&b.payment_status==='paid'&&Number(b.amount)>0&&typeof b.id==='string').map(b=>b.id))].sort().join(','),[bookings]);
 const [snapshot,setSnapshot]=useState({owner:null,key:'',data:{},state:'idle'});
 const seq=useRef(0);
 const refresh=useCallback(async()=>{
  const version=++seq.current;
  if(!key||!userId){setSnapshot({owner:userId,key,data:{},state:'ready'});return;}
  setSnapshot({owner:userId,key,data:{},state:'loading'});
  try{
   const ids=key.split(','),results={};
   for(let i=0;i<ids.length;i+=200){
    const batch=ids.slice(i,i+200);
    const {data,error}=await withTimeout(supabase.rpc('yoco_money_request_statuses',{booking_keys:batch}),10000);
    if(error||!data||typeof data!=='object'||Array.isArray(data))throw Error('Unavailable');
    for(const [id,status] of Object.entries(data)){
     if(!batch.includes(id)||!status||typeof status.can_request_refund!=='boolean'||typeof status.can_request_payout!=='boolean'||
       (status.status!=null&&!validStatuses.has(status.status)))throw Error('Invalid request status');
     results[id]=status;
    }
   }
   if(seq.current===version)setSnapshot({owner:userId,key,data:results,state:'ready'});
  }catch{if(seq.current===version)setSnapshot({owner:userId,key,data:{},state:'error'});}
 },[key,userId]);
 useEffect(()=>{void refresh();return()=>{seq.current+=1;};},[refresh]);
 const current=snapshot.owner===userId&&snapshot.key===key?snapshot:{data:{},state:key&&userId?'loading':'ready'};
 return {statuses:current.data,error:current.state==='error',loading:current.state==='loading',hasCandidates:Boolean(key&&userId),refresh};
}
export function MoneyRequestAvailability({request}){
 if(!request.hasCandidates)return null;
 if(request.loading)return <p className="rounded-lg border p-3 text-sm" role="status">Checking eligible refund and payout requests…</p>;
 if(request.error)return <div className="rounded-lg border p-3 text-sm space-y-2" role="alert"><p>Refund and payout request status is unavailable. This check does not change your booking or payment.</p><Button variant="outline" size="sm" onClick={()=>void request.refresh()}>Retry request status</Button></div>;
 return null;
}
export default function MoneyRequestActions({booking,status,refresh,viewerId,onlyKind=null}){
 const [kind,setKind]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [requestKey,setRequestKey]=useState('');
 const active=useRef(false),inFlight=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[booking.id,viewerId]);
 if(!status)return message?<p role="status" className="mt-3 text-sm">{message}</p>:null;
 if(!status.status&&!status.can_request_refund&&!status.can_request_payout&&!message)return null;
 const canSubmitKind=kind==='refund'?status.can_request_refund:kind==='payout'?status.can_request_payout:false;
 const choose=next=>{setKind(next);setMessage('');setReason('');setRequestKey(crypto.randomUUID());};
 const submit=async()=>{
  if(inFlight.current||reason.trim().length<10||!requestKey||!canSubmitKind)return;
  inFlight.current=true;setBusy(true);setMessage('');
  try{
   const {data,error}=await withTimeout(supabase.rpc('request_yoco_money_movement',{booking_key:booking.id,kind,request_key:requestKey,request_reason:reason.trim()}),15000);
   if(error||!validStatuses.has(data?.status))throw Error('Request failed');
   if(active.current){setMessage(data.status==='request_under_review'?'A request is already under review.':data.status==='approved'?'Request already approved. Settlement is still pending.':data.duplicate?'Request already submitted.':'Request submitted. No money has been transferred.');setKind('');setReason('');}
   await refresh();
  }catch{if(active.current)setMessage('The request could not be confirmed. Retry or refresh its status. No transfer was initiated by this request.');}
  finally{inFlight.current=false;if(active.current)setBusy(false);}
 };
 return <div className="mt-3 space-y-2 rounded-lg border p-3">
  {status.status&&<p className="text-sm font-medium" role="status">{status.kind==='payout'&&booking.payout_status==='paid'?'Tutor transfer recorded':labels[status.status]||'Request under review'}</p>}
  {message&&<p role="status" className="text-sm">{message}</p>}
  {!kind&&<div className="flex flex-wrap gap-2">
   {status.can_request_refund&&onlyKind!=='payout'&&<Button variant="outline" size="sm" onClick={()=>choose('refund')}>Request refund</Button>}
   {status.can_request_payout&&onlyKind!=='refund'&&<Button variant="outline" size="sm" onClick={()=>choose('payout')}>Request payout</Button>}
   {status.status&&<Button variant="ghost" size="sm" onClick={refresh}>Refresh request status</Button>}
  </div>}
  {kind&&<div className="space-y-2"><label className="text-sm font-medium" htmlFor={'finance-reason-'+booking.id}>{kind==='refund'?'Why are you requesting a refund?':'Reason for payout request'}</label>
   <Textarea id={'finance-reason-'+booking.id} value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} disabled={busy} placeholder="Brief explanation only; do not include bank or card details."/>
   <p className="text-xs text-muted-foreground">{Number.isFinite(Number(kind==='refund'?status.refund_amount_cents:status.payout_amount_cents))&&(kind==='refund'?status.refund_amount_cents:status.payout_amount_cents)!=null?('Request amount: R'+(Number(kind==='refund'?status.refund_amount_cents:status.payout_amount_cents)/100).toFixed(2)+'. '):''}Submitting a request does not approve or transfer money.</p>
   {!canSubmitKind&&<p role="status" className="text-sm">Eligibility changed. Refresh the current request status before submitting.</p>}
   <div className="flex flex-wrap gap-2"><Button size="sm" onClick={submit} disabled={busy||reason.trim().length<10||!canSubmitKind}>{busy?'Submitting…':'Submit request'}</Button><Button variant="ghost" size="sm" onClick={()=>setKind('')} disabled={busy}>Cancel</Button></div>
  </div>}
 </div>;
}
