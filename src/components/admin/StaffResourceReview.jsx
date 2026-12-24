import FileLink from '@/components/operations/FileLink';
import {useCallback,useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {verifiedReviewQueue,currentReviewMatches,matchesReviewDecision} from '@/lib/admin-resource-review';
export default function StaffResourceReview(){const {user}=useAuth();return user?.id?<ReviewWorkspace key={user.id} actorId={user.id}/>:null;}
function ReviewWorkspace({actorId}){
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(null);
 const lock=useRef(false),generation=useRef(0);
 const read=useCallback(async()=>{const {data,error}=await withTimeout(supabase.rpc('staff_resource_queue').retry(false));if(error)throw error;return verifiedReviewQueue(data);},[]);
 const load=useCallback(async()=>{const run=++generation.current;setLoading(true);setError('');setItems([]);try{const rows=await read();if(run===generation.current)setItems(rows);}catch{if(run===generation.current)setError('Protected review queue unavailable. Refresh to retry.');}finally{if(run===generation.current)setLoading(false);}},[read]);
 useEffect(()=>{load();return()=>{++generation.current;};},[load]);
 const decide=async(resource,approve)=>{
  if(lock.current||loading)return;
  if(approve&&!resource.file_url){setError('A file is required before approving.');return;}
  if(!window.confirm(approve?'Confirm that you have reviewed the resource for curriculum accuracy, quality and safeguarding.':'Reject this resource? The current service records the decision and your administrator identity, but does not store a written rejection reason.'))return;
  lock.current=true;setBusy(resource.id);setError('');setMessage('');
  try{
   const {data:identity,error:identityError}=await supabase.auth.getUser();
   if(identityError||identity?.user?.id!==actorId)throw Error('Your account changed. Sign in again.');
   const current=await read();
   if(!currentReviewMatches(current.find(row=>row.id===resource.id),resource)){setItems(current);throw Error('This resource changed. Review the current version before deciding.');}
   const result=await withTimeout(supabase.rpc('staff_review_resource',{p_resource:resource.id,p_approved:approve}).retry(false)).catch(error=>({error,data:null}));
   const refreshed=await read();setItems(refreshed);const observed=refreshed.find(row=>row.id===resource.id);
   if(!matchesReviewDecision(observed,approve))throw Error('Review not confirmed. Refresh before trying again.');
   setMessage(!result.error&&result.data===true?'Review recorded with the protected actor audit.':'Current decision matches, but the individual receipt was unavailable. Do not repeat the decision.');
  }catch(e){setError(e.message||'Review not verified.');}finally{lock.current=false;setBusy(null);}
 };
 return <section aria-label="Protected resource review" className="space-y-4">
 <div className="flex flex-wrap justify-between items-start gap-3"><div><h2 className="text-xl font-bold">Resource reviews</h2><p className="text-sm text-muted-foreground">Latest 200 resources in the protected queue. Open the file and check its subject, grade, curriculum and safeguarding before approval.</p></div><Button variant="outline" onClick={load} disabled={loading||!!busy}>Refresh</Button></div>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 {loading?<p role="status">Loading resources…</p>:!items.length?<p>{error?'Queue not verified.':'No resources in the loaded queue.'}</p>:items.map(r=><article key={r.id} className="border rounded-xl p-4 space-y-3 break-words"><h3 className="font-semibold">{r.title}</h3><p className="text-sm">{r.subject} · {r.grade} · {r.type} · {r.is_rejected?'Rejected':r.is_approved?'Approved':'Pending'}</p>{r.file_url&&<FileLink reference={r.file_url}>Open resource for review</FileLink>}<div className="flex flex-wrap gap-3"><Button disabled={!!busy||r.is_approved||!r.file_url} onClick={()=>decide(r,true)}>Approve</Button><Button variant="outline" disabled={!!busy||r.is_rejected} onClick={()=>decide(r,false)}>Reject</Button></div></article>)}</section>;
}
