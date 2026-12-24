import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {dispatchBookingNotifications} from '@/lib/action-notifications';
import BookingPaymentStatus from '@/components/tutor/BookingPaymentStatus';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
export default function TutorPayoutDashboard({financeQueue}){
 const approved=(id,kind)=>financeQueue?.loaded===true&&!financeQueue?.error&&financeQueue?.requests?.some(r=>r.booking_id===id&&r.request_kind===kind&&r.status==='approved')===true;
 const [bookings,setBookings]=useState([]),[orders,setOrders]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[references,setReferences]=useState({}),[confirmRefund,setConfirmRefund]=useState(''),[bankVerified,setBankVerified]=useState({});
 const generation=useRef(0),reading=useRef(false);
 const load=useCallback(async()=>{
  const current=++generation.current;reading.current=true;setLoading(true);
  try{
   const [b,o]=await Promise.all([
    withTimeout(supabase.from('tutor_bookings').select('id,booking_reference,subject,student_name,tutor_name,date,time,amount,amount_paid,currency,platform_fee,tutor_net,status,payment_mode,payment_status,payout_status,is_intro,proposed_date,hold_expires_at,refund_eligibility,refundable_amount').order('created_at',{ascending:false}).limit(200),10000),
    withTimeout(supabase.from('payment_orders').select('id,booking_id,provider,mode,status,payment_id,refund_status,amount_cents,currency').eq('product','booking').order('created_at',{ascending:false}).limit(200),10000)
   ]);
   if(b.error||o.error||!Array.isArray(b.data)||!Array.isArray(o.data))throw Error('Unavailable');
   if(generation.current===current){setBookings(b.data);setOrders(o.data);setError('');}
  }catch{if(generation.current===current){setBookings([]);setOrders([]);setError('Payment records could not load. No amounts or actions assumed.');}}
  finally{if(generation.current===current){reading.current=false;setLoading(false);}}
 },[]);
 useEffect(()=>{const poll=()=>{if(document.visibilityState==='visible'&&!reading.current)void load();};void load();const timer=setInterval(poll,20000);document.addEventListener('visibilitychange',poll);return()=>{clearInterval(timer);generation.current++;reading.current=false;document.removeEventListener('visibilitychange',poll);};},[load]);
 const exactCents=value=>{
  if(typeof value!=='number'&&typeof value!=='string')return null;
  const raw=String(value);if(!/^(0|[1-9]\d{0,10})(\.\d{1,2})?$/.test(raw))return null;
  const [whole,fraction='']=raw.split('.'),cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(cents)?cents:null;
 };
 const amountLabel=value=>{const cents=exactCents(value);return cents===null?'Not recorded':'R'+(cents/100).toFixed(2);};
 const commonYocoEvidence=(booking,order)=>{
  const price=exactCents(booking.amount),paid=exactCents(booking.amount_paid);
  const cents=order?.amount_cents==null||order.amount_cents===''?null:Number(order.amount_cents);
  return order?.provider==='yoco'&&order.mode==='live'&&order.status==='paid'&&order.currency==='ZAR'&&booking.currency==='ZAR'&&booking.payment_status==='paid'&&booking.payment_mode==='live'&&typeof order.payment_id==='string'&&order.payment_id.length>0&&Number.isSafeInteger(cents)&&cents>0&&price===cents&&paid===cents;
 };
 const validYocoPayout=(booking,order)=>{
  const gross=exactCents(booking.amount_paid),fee=exactCents(booking.platform_fee),net=exactCents(booking.tutor_net);
  return commonYocoEvidence(booking,order)&&booking.status==='completed'&&booking.payout_status==='pending'&&order.refund_status==='none'&&fee!==null&&net!==null&&net>0&&gross===fee+net;
 };
 const validYocoRefund=(booking,order)=>commonYocoEvidence(booking,order)&&booking.status==='cancelled'&&booking.payout_status!=='paid'&&booking.refund_eligibility==='full_booking_refund'&&exactCents(booking.refundable_amount)===Number(order.amount_cents)&&!['refunded','pending'].includes(order.refund_status);
 const yocoReady=()=>!loading&&financeQueue?.loaded===true&&!financeQueue?.checking&&!financeQueue?.error;
 const proofKey=(booking,order)=>[booking.id,order.id,order.amount_cents,order.refund_status,booking.tutor_net,booking.payout_status,references[booking.id]?.trim()||''].join(':');
 const refundKey=(booking,order)=>[booking.id,order.id,order.amount_cents,order.refund_status,booking.status].join(':');
 const refund=async booking=>{
  const order=orders.find(o=>o.booking_id===booking.id);
  if(!order){toast.error('Current payment order unavailable. Refresh records.');return;}
  if(order.provider==='yoco'&&(!yocoReady()||!approved(booking.id,'refund')||!validYocoRefund(booking,order)||confirmRefund!==refundKey(booking,order))){toast.error('Approved request and explicit refund confirmation required.');return;}
  setConfirmRefund('');
  setBusy(booking.id);
  try{const {data,error}=await supabase.functions.invoke('create-checkout',{body:{action:'refund_booking',booking_id:booking.id}});if(error)throw error;toast.success(data.status==='refunded'?'Provider confirmed refund.':'Refund requested; provider settlement pending.');await dispatchBookingNotifications(booking.id);await load();await financeQueue?.reload();}
  catch{toast.error('Refund could not be completed. Refresh and check the provider status before retrying.');}finally{setBusy('');}
 };
 const payout=async booking=>{
  const order=orders.find(o=>o.booking_id===booking.id);
  if(!order){toast.error('Current payment order unavailable. Refresh records.');return;}
  if(order.provider==='yoco'&&(!yocoReady()||!approved(booking.id,'payout')||!validYocoPayout(booking,order)||bankVerified[booking.id]!==proofKey(booking,order))){toast.error('Approve the request and verify the bank transfer first.');return;}
  setBusy(booking.id);
  try{const {error}=await supabase.rpc('record_tutor_payout',{booking_key:booking.id,transfer_reference:references[booking.id]});if(error)throw error;toast.success('Verified transfer recorded.');await dispatchBookingNotifications(booking.id);await load();await financeQueue?.reload();}
  catch(error){toast.error(error.message||'Could not record payout.');}finally{setBusy('');}
 };
 return <div className="space-y-4"><h2 className="text-xl font-bold">Booking payments & tutor payouts</h2><p className="text-sm text-muted-foreground">Payment receipts, tutor acceptance and tutor transfers are tracked separately. Test payments never count as money received or payable earnings.</p><p className="text-xs text-muted-foreground">Latest 200 booking and 200 payment-order records. This is not a bank reconciliation or full accounting ledger.</p><Button variant="outline" disabled={loading} onClick={load}>{loading?'Checking records…':'Refresh records'}</Button>{error&&<p role="alert">{error}</p>}{!loading&&!bookings.length&&!error&&<p>No booking records in the loaded sample.</p>}{bookings.map(b=>{const o=orders.find(order=>order.booking_id===b.id);return <article key={b.id} className="border rounded-xl p-4 space-y-3"><p className="font-semibold">{b.subject} · {b.student_name||'Learner'} → {b.tutor_name||'Tutor'}</p><p className="text-sm">{b.date} at {b.time} · {amountLabel(b.amount)}</p><BookingPaymentStatus booking={b}/><p className="text-sm">Fee snapshot: {amountLabel(b.platform_fee)} · Tutor net: {amountLabel(b.tutor_net)}</p>{o&&<p className="text-xs break-all">{o.provider} · {o.mode} · Order {o.id} · Receipt {o.payment_id||'Not received'} · Refund {o.mode==='test'?'Not applicable — test payment':o.refund_status}</p>}{o?.provider==='yoco'&&o.mode==='live'&&((approved(b.id,'payout')&&!validYocoPayout(b,o))||(approved(b.id,'refund')&&!validYocoRefund(b,o)))&&<p role="alert" className="text-sm">Approved request evidence changed or is incomplete. Financial action is unavailable until reviewed.</p>}{o?.mode==='test'&&<p className="text-sm text-muted-foreground">Yoco refunds require a payment made in live mode. This test payment moved no real money and cannot be refunded. Its verified test receipt is kept for your records.</p>}{b.status==='cancelled'&&o?.mode==='live'&&o?.status==='paid'&&!['refunded','pending'].includes(o.refund_status)&&(o.provider!=='yoco'||(approved(b.id,'refund')&&validYocoRefund(b,o)))&&<div className="space-y-2">{o.provider==='yoco'?(confirmRefund===refundKey(b,o)?<div className="rounded border border-amber-500/50 p-3 space-y-2"><p className="text-sm">Confirm a refund of R{(Number(o.amount_cents)/100).toFixed(2)} to the original payment method. The request may take time to settle.</p><div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy===b.id||!yocoReady()} onClick={()=>refund(b)}>Confirm refund request</Button><Button variant="outline" onClick={()=>setConfirmRefund('')}>Cancel</Button></div></div>:<Button variant="outline" disabled={busy===b.id||!yocoReady()} onClick={()=>setConfirmRefund(refundKey(b,o))}>Review approved refund</Button>):<Button disabled={busy===b.id} onClick={()=>refund(b)}>Refund full booking payment</Button>}</div>}{b.status==='completed'&&b.payment_status==='paid'&&b.payment_mode==='live'&&b.payout_status==='pending'&&o&&(o.provider!=='yoco'||(approved(b.id,'payout')&&validYocoPayout(b,o)))&&<div className="space-y-2"><label className="text-sm">Verified bank transfer reference<Input autoComplete="off" maxLength={200} placeholder="Transfer reference only, not bank account details" value={references[b.id]||''} onChange={e=>setReferences(v=>({...v,[b.id]:e.target.value}))}/></label><>{o?.provider==='yoco'&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={bankVerified[b.id]===proofKey(b,o)} disabled={!yocoReady()||!references[b.id]?.trim()} onChange={e=>setBankVerified(v=>({...v,[b.id]:e.target.checked?proofKey(b,o):''}))}/>I verified the actual bank transfer of {amountLabel(b.tutor_net)} and its reference.</label>}<Button disabled={busy===b.id||!references[b.id]?.trim()||(o?.provider==='yoco'&&(!yocoReady()||bankVerified[b.id]!==proofKey(b,o)))} onClick={()=>payout(b)}>Record completed tutor transfer</Button></><p className="text-xs">Use after confirming the transfer with your bank. This records the payment; it does not send funds.</p></div>}</article>})}</div>;
}
