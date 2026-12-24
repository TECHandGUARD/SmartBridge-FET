// Test-only component; not yet wired into the production dashboard.
// Do not replace the existing mixed queue used by TutorPayoutDashboard.
// The separate verified page API is the privileged source, not an execution authorization.
import {useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
const LIMIT=25;
const control='min-h-11 h-auto max-w-full whitespace-normal break-words text-left';
const focusNow=el=>{if(el&&document.visibilityState==='visible'){el.focus({preventScroll:true});el.scrollIntoView({block:'center',behavior:'instant'});}};
const empty={owner:null,view:'pending',rows:[],pendingCount:null,more:false,ready:false,error:false};
const valid=(data,view)=>data?.view===view&&Array.isArray(data.requests)&&data.requests.length<=LIMIT&&
 Number.isSafeInteger(data.pending_count)&&data.pending_count>=0&&typeof data.has_more==='boolean'&&
 (!data.has_more||data.requests.length===LIMIT)&&new Set(data.requests.map(r=>r?.id)).size===data.requests.length&&
 data.requests.every(r=>typeof r.id==='string'&&typeof r.booking_id==='string'&&
  ['refund','payout'].includes(r.request_kind)&&r.status===(view==='pending'?'pending':'approved')&&
  typeof r.source_review_required==='boolean'&&typeof r.reason==='string'&&
  Number.isSafeInteger(Number(r.amount_cents))&&Number(r.amount_cents)>0&&
  Number.isFinite(Date.parse(r.requested_at)));
export default function PagedYocoApprovalInbox({userId,isAdmin,aggregateCount,onDecision}){
 const [view,setView]=useState('pending'),[cursorStack,setCursorStack]=useState([null]),[state,setState]=useState(empty);
 const [working,setWorking]=useState(false),[selected,setSelected]=useState(null),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 const seq=useRef(0),mutex=useRef(false),mounted=useRef(false),ownerRef=useRef(userId);
 const heading=useRef(null),reasonInput=useRef(null),returnReview=useRef(null),focusPage=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++seq.current;};},[]);
 useEffect(()=>{ownerRef.current=userId;setView('pending');setCursorStack([null]);setState(empty);setSelected(null);setReason('');setNotice('');setWorking(false);++seq.current;},[userId,isAdmin]);
 const clear=useCallback(()=>{setSelected(null);setReason('');},[]);
 useEffect(()=>{if(selected)focusNow(reasonInput.current);},[selected]);
 const load=useCallback(async()=>{
  const n=++seq.current;setState({...empty,owner:userId,view});
  if(!userId||!isAdmin||document.visibilityState==='hidden')return;
  const cursor=cursorStack.at(-1);
  try{
   const {data,error}=await withTimeout(supabase.rpc('yoco_admin_money_page_v1',{p_view:view,p_limit:LIMIT,p_after_at:cursor?.requested_at??null,p_after_id:cursor?.id??null}),8000);
   if(error||!valid(data,view))throw Error('Unconfirmed');
   if(seq.current===n&&mounted.current&&ownerRef.current===userId)setState({owner:userId,view,rows:data.requests,pendingCount:data.pending_count,more:data.has_more,ready:true,error:false});
  }catch{if(seq.current===n&&mounted.current&&ownerRef.current===userId)setState({...empty,owner:userId,view,error:true});}
 },[userId,isAdmin,view,cursorStack]);
 useEffect(()=>{
  let timer;
  const invalidate=()=>{++seq.current;setState(empty);clear();};
  const visible=()=>{invalidate();if(document.visibilityState==='visible')void load();};
  void load();document.addEventListener('visibilitychange',visible);
  const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
   if(event==='INITIAL_SESSION')return;invalidate();clearTimeout(timer);
   if(event!=='SIGNED_OUT')timer=setTimeout(()=>void load(),0);
  });
  return()=>{++seq.current;clearTimeout(timer);document.removeEventListener('visibilitychange',visible);subscription.unsubscribe();};
 },[load,clear]);
 const active=state.owner===userId&&state.view===view&&isAdmin?state:empty;
 const displayedCount=active.ready?active.pendingCount:isAdmin&&userId&&Number.isSafeInteger(aggregateCount)&&aggregateCount>=0?aggregateCount:null;
 useEffect(()=>{if(active.ready&&focusPage.current){focusPage.current=false;focusNow(heading.current);}},[active.ready]);
 const cancelReview=()=>{const id=returnReview.current;clear();requestAnimationFrame(()=>focusNow(id&&document.getElementById(id)));};
 const choose=v=>{if(mutex.current||v===view)return;focusPage.current=true;setView(v);setCursorStack([null]);setState(empty);clear();setNotice('');};
 const refresh=()=>{if(mutex.current)return;focusPage.current=true;clear();setNotice('');setCursorStack([null]);if(onDecision)void Promise.resolve(onDecision()).catch(()=>{});};
 const decide=async decision=>{
  if(mutex.current||!active.ready||view!=='pending'||reason.trim().length<10||!['approved','rejected'].includes(decision))return;
  const row=active.rows.find(r=>r.id===selected);
  if(!row||row.status!=='pending'||row.source_review_required)return;
  mutex.current=true;setWorking(true);setNotice('');
  const account=userId,decisionSeq=seq.current;
  try{
   const {data,error}=await withTimeout(supabase.rpc('decide_yoco_money_request',{request_key:row.id,decision,decision_reason:reason.trim()}),15000);
   if(error||data?.request_id!==row.id||data.status!==decision||data.money_sent!==false)throw Error('Not confirmed');
   if(mounted.current&&ownerRef.current===account&&seq.current===decisionSeq){setNotice(decision==='approved'?'Approved for a separate verified financial process. No money moved.':'Request declined. No money moved.');}
   // Existing payout dashboard reload is a caller concern; approval is not a transfer.
   if(mounted.current&&ownerRef.current===account&&seq.current===decisionSeq&&onDecision)await Promise.resolve(onDecision()).catch(()=>{});
  }catch{if(mounted.current&&ownerRef.current===account&&seq.current===decisionSeq)setNotice('Decision could not be confirmed. Check the refreshed pending list and Approved, not settled before retrying. A missing request is not proof of payment or rejection.');}
  finally{mutex.current=false;if(mounted.current&&ownerRef.current===account){setWorking(false);focusPage.current=true;clear();setState(empty);setCursorStack([null]);}}
 };
 return <section aria-label="Yoco financial request review" aria-busy={!active.ready&&!active.error} className="space-y-3 min-w-0 rounded-xl border bg-card text-card-foreground p-3 sm:p-4 dark:[--ring:152_55%_70%]">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 ref={heading} tabIndex={-1} className="font-semibold text-lg break-words focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Yoco financial approvals</h2>{displayedCount!==null&&<span role="status">{displayedCount} awaiting decision</span>}<Button className={control} variant="outline" size="sm" disabled={working} onClick={refresh}>Refresh requests</Button></div>
  <p className="text-sm text-muted-foreground">Oldest requests first. Approval does not issue a refund or send a payout.</p>
  <div className="flex flex-wrap gap-2"><Button className={control} aria-pressed={view==='pending'} disabled={working} variant={view==='pending'?'default':'outline'} onClick={()=>choose('pending')}>Pending decisions</Button><Button className={control} aria-pressed={view==='approved_unsettled'} disabled={working} variant={view==='approved_unsettled'?'default':'outline'} onClick={()=>choose('approved_unsettled')}>Approved, not settled</Button></div>
  {notice&&<p role="status">{notice}</p>}
  {active.error?<p role="alert">Protected requests unavailable. <Link to="/admin/security" className="underline">Verify your authenticator</Link> and refresh.</p>:!active.ready?<p role="status">Checking protected requests…</p>:active.rows.length===0?<p>No requests in this view.</p>:active.rows.map(r=><article key={r.id} className="border rounded-lg p-3 space-y-2">
   <h3 className="font-medium capitalize break-words">{r.request_kind} · R{(Number(r.amount_cents)/100).toFixed(2)}</h3>
   <p className="text-xs break-all">Booking {r.booking_reference||r.booking_id}</p><p className="text-sm break-words whitespace-pre-wrap">{r.reason}</p><p className="text-sm break-words">Booking: {r.booking_status||'Not established'}. Refund eligibility: {r.refund_eligibility||'Not established'}.</p><p className="text-sm">Payout: {r.payout_status||'Not established'}. Refund: {r.refund_status||'Not established'}.</p>
   {r.source_review_required?<p role="alert" className="text-sm">Linked payment evidence needs manual review. Decision unavailable.</p>:r.status==='pending'?selected===r.id?<><label className="block text-sm">Decision reason<Textarea ref={reasonInput} aria-describedby="finance-reason-help" value={reason} maxLength={500} className="min-w-0 w-full bg-background text-foreground" onChange={e=>setReason(e.target.value)}/></label><p id="finance-reason-help" className="text-sm text-muted-foreground">Explain the decision in at least 10 characters. Do not include account or card details.</p><div className="flex flex-wrap gap-2"><Button className={control} disabled={working||reason.trim().length<10} onClick={()=>decide('approved')}>Approve request</Button><Button className={control} variant="destructive" disabled={working||reason.trim().length<10} onClick={()=>decide('rejected')}>Decline request</Button><Button className={control} variant="outline" disabled={working} onClick={cancelReview}>Cancel review</Button></div></>:<Button className={control} variant="outline" disabled={working} id={'yoco-review-'+r.id} onClick={()=>{clear();returnReview.current='yoco-review-'+r.id;setSelected(r.id);}}>Review request</Button>:<p className="text-sm">Approved, not confirmed as paid. Use the separate verified finance workflow.</p>}
  </article>)}
  <p className="text-sm text-muted-foreground" role="status">Page {cursorStack.length}</p><div className="flex flex-wrap gap-2"><Button className={control} variant="outline" disabled={working||!active.ready||cursorStack.length<2} onClick={()=>{focusPage.current=true;clear();setState(empty);setCursorStack(s=>s.slice(0,-1));}}>Previous page</Button><Button className={control} variant="outline" disabled={working||!active.ready||!active.more} onClick={()=>{focusPage.current=true;clear();setState(empty);setCursorStack(s=>[...s,active.rows.at(-1)]);}}>Next page</Button></div>
 </section>;
}
