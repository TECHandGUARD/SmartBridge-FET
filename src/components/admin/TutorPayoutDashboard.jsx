import {useCallback,useEffect,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {dispatchBookingNotifications} from '@/lib/action-notifications';
import BookingPaymentStatus from '@/components/tutor/BookingPaymentStatus';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
export default function TutorPayoutDashboard({financeQueue}){
 const approved=(id,kind)=>financeQueue?.requests?.some(r=>r.booking_id===id&&r.request_kind===kind&&r.status==='approved')===true;
 const [bookings,setBookings]=useState([]),[orders,setOrders]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(''),[references,setReferences]=useState({}),[confirmRefund,setConfirmRefund]=useState(''),[bankVerified,setBankVerified]=useState({});
 const load=useCallback(async()=>{
  const [b,o]=await Promise.all([supabase.from('tutor_bookings').select('*').order('created_at',{ascending:false}).limit(200),supabase.from('payment_orders').select('*').eq('product','booking').order('created_at',{ascending:false}).limit(200)]);
  if(b.error||o.error){setError('Payment records could not load.');return;}
  setBookings(b.data||[]);setOrders(o.data||[]);setError('');
 },[]);
 useEffect(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]);
 const refund=async booking=>{
  const order=orders.find(o=>o.booking_id===booking.id);
  if(order?.provider==='yoco'&&(!approved(booking.id,'refund')||confirmRefund!==booking.id)){toast.error('Approved request and explicit refund confirmation required.');return;}
  setConfirmRefund('');
  setBusy(booking.id);
  try{const {data,error}=await supabase.functions.invoke('create-checkout',{body:{action:'refund_booking',booking_id:booking.id}});if(error)throw error;toast.success(data.status==='refunded'?'Provider confirmed refund.':'Refund requested; provider settlement pending.');await dispatchBookingNotifications(booking.id);await load();await financeQueue?.reload();}
  catch{toast.error('Refund could not be completed. Refresh and check the provider status before retrying.');}finally{setBusy('');}
 };
 const payout=async booking=>{
  const order=orders.find(o=>o.booking_id===booking.id);
  if(order?.provider==='yoco'&&(!approved(booking.id,'payout')||!bankVerified[booking.id])){toast.error('Approve the request and verify the bank transfer first.');return;}
  setBusy(booking.id);
  try{const {error}=await supabase.rpc('record_tutor_payout',{booking_key:booking.id,transfer_reference:references[booking.id]});if(error)throw error;toast.success('Verified transfer recorded.');await dispatchBookingNotifications(booking.id);await load();await financeQueue?.reload();}
  catch(error){toast.error(error.message||'Could not record payout.');}finally{setBusy('');}
 };
 return <div className="space-y-4"><h2 className="text-xl font-bold">Booking payments & tutor payouts</h2><p className="text-sm text-muted-foreground">Payment receipts, tutor acceptance and tutor transfers are tracked separately. Test payments never count as money received or payable earnings.</p><Button variant="outline" onClick={load}>Refresh records</Button>{error&&<p role="alert">{error}</p>}{!bookings.length&&!error&&<p>No bookings yet.</p>}{bookings.map(b=>{const o=orders.find(order=>order.booking_id===b.id);return <article key={b.id} className="border rounded-xl p-4 space-y-3"><p className="font-semibold">{b.subject} · {b.student_name||b.student_email} → {b.tutor_name||b.tutor_email}</p><p className="text-sm">{b.date} at {b.time} · R{Number(b.amount||0).toFixed(2)}</p><BookingPaymentStatus booking={b}/><p className="text-sm">Fee snapshot: R{Number(b.platform_fee||0).toFixed(2)} · Tutor net: R{Number(b.tutor_net||0).toFixed(2)}</p>{o&&<p className="text-xs break-all">{o.provider} · {o.mode} · Order {o.id} · Receipt {o.payment_id||'Not received'} · Refund {o.mode==='test'?'Not applicable — test payment':o.refund_status}</p>}{o?.mode==='test'&&<p className="text-sm text-muted-foreground">Yoco refunds require a payment made in live mode. This test payment moved no real money and cannot be refunded. Its verified test receipt is kept for your records.</p>}{b.status==='cancelled'&&o?.mode==='live'&&o?.status==='paid'&&!['refunded','pending'].includes(o.refund_status)&&(o.provider!=='yoco'||approved(b.id,'refund'))&&<div className="space-y-2">{o.provider==='yoco'?(confirmRefund===b.id?<div className="rounded border border-amber-500/50 p-3 space-y-2"><p className="text-sm">Confirm a refund of R{(Number(o.amount_cents)/100).toFixed(2)} to the original payment method. The request may take time to settle.</p><div className="flex flex-wrap gap-2"><Button variant="destructive" disabled={busy===b.id} onClick={()=>refund(b)}>Confirm refund request</Button><Button variant="outline" onClick={()=>setConfirmRefund('')}>Cancel</Button></div></div>:<Button variant="outline" disabled={busy===b.id} onClick={()=>setConfirmRefund(b.id)}>Review approved refund</Button>):<Button disabled={busy===b.id} onClick={()=>refund(b)}>Refund full booking payment</Button>}</div>}{b.status==='completed'&&b.payment_status==='paid'&&b.payment_mode==='live'&&b.payout_status==='pending'&&o&&(o.provider!=='yoco'||approved(b.id,'payout'))&&<div className="space-y-2"><label className="text-sm">Verified bank transfer reference<Input value={references[b.id]||''} onChange={e=>setReferences(v=>({...v,[b.id]:e.target.value}))}/></label><>{o?.provider==='yoco'&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={bankVerified[b.id]===true} onChange={e=>setBankVerified(v=>({...v,[b.id]:e.target.checked}))}/>I verified the actual bank transfer of R{Number(b.tutor_net||0).toFixed(2)} and its reference.</label>}<Button disabled={busy===b.id||!references[b.id]?.trim()||(o?.provider==='yoco'&&!bankVerified[b.id])} onClick={()=>payout(b)}>Record completed tutor transfer</Button></><p className="text-xs">Use after confirming the transfer with your bank. This records the payment; it does not send funds.</p></div>}</article>})}</div>;
}
