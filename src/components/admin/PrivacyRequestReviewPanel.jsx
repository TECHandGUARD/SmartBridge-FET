import {useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';

const fields=[
 ['identity_authority','Verify the requester and any competent-person authority'],
 ['records_inventory','Review all linked records; the indicators are not a complete inventory'],
 ['community_retention','Review community content, safeguarding evidence and retention'],
 ['financial_retention','Review financial and statutory records without moving funds'],
 ['providers_backups','Review provider copies, storage and backup handling'],
 ['decision_and_communication','Review the documented decision and communication plan'],
];
const initial=()=>Object.fromEntries(fields.map(([key])=>[key,'follow_up_required']));
const signals={study_posts:'Study Room posts',study_replies:'Study Room replies',study_reports:'Study reports',moderation_audit:'Moderation decisions',forum_posts:'Forum posts',forum_replies:'Forum replies',messages:'Direct messages',parent_links:'Parent links',payment_orders:'Payment orders',bookings:'Bookings',direct_storage_owner:'Directly owned storage objects'};
const pageSize=25;
const format=value=>new Date(value).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'});
async function rpc(name,args={}){
 const result=await withTimeout(supabase.rpc(name,args),8000);
 if(result.error)throw result.error;
 return result.data;
}
export default function PrivacyRequestReviewPanel(){
 const {user,isAdmin}=useAuth();
 return isAdmin&&user?.id?<ReviewWorkspace key={user.id}/>:null;
}
function ReviewWorkspace(){
 const [gate,setGate]=useState('loading'),[rows,setRows]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [cursors,setCursors]=useState([null]),[selected,setSelected]=useState(null),[purpose,setPurpose]=useState(''),[caseData,setCaseData]=useState(null),[checklist,setChecklist]=useState(initial),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const run=useRef(0),work=useRef(0),mounted=useRef(false);
 const clearCase=()=>{++work.current;setSelected(null);setCaseData(null);setPurpose('');setNote('');setChecklist(initial());setNotice('');setBusy(false);};
 const lock=useCallback(()=>{++run.current;++work.current;setGate('loading');setRows([]);setSelected(null);setCaseData(null);setPurpose('');setNote('');setChecklist(initial());setNotice('');setBusy(false);},[]);
 const verify=useCallback(async()=>{
  lock();const seq=run.current;try{
   const assurance=await rpc('admin_assurance_status');
   if(!mounted.current||seq!==run.current)return;
   if(typeof assurance?.verified!=='boolean')throw Error('Invalid assurance status');
   setGate(assurance.verified?'verified':'required');
  }catch{if(mounted.current&&seq===run.current)setGate('error');}
 },[lock]);
 useEffect(()=>{mounted.current=true;void verify();let timer;const refresh=()=>{lock();clearTimeout(timer);if(document.visibilityState==='visible')timer=setTimeout(verify,0);};const {data:{subscription}}=supabase.auth.onAuthStateChange(refresh);document.addEventListener('visibilitychange',refresh);return()=>{mounted.current=false;++run.current;++work.current;clearTimeout(timer);subscription.unsubscribe();document.removeEventListener('visibilitychange',refresh);};},[verify,lock]);
 const load=useCallback(async()=>{
  if(gate!=='verified')return;
  const seq=++run.current;setLoading(true);setError('');try{
   const cursor=cursors.at(-1),data=await rpc('account_deletion_queue_v1',{p_limit:pageSize,p_before_at:cursor?.requested_at||null,p_before_id:cursor?.request_ref||null});
   if(!Array.isArray(data)||data.some(x=>!x?.request_ref||!['pending','reviewing'].includes(x.request_status)))throw Error('Invalid queue response');
   if(mounted.current&&seq===run.current)setRows(data);
  }catch{if(mounted.current&&seq===run.current){setRows([]);setCaseData(null);setError('Could not confirm access to privacy requests. Retry verification.');setGate('error');}}
  finally{if(mounted.current&&seq===run.current)setLoading(false);}
 },[gate,cursors]);
 useEffect(()=>{void load();},[load]);
 const open=async e=>{
  e.preventDefault();if(!selected||purpose.trim().length<10||busy)return;
  const seq=++work.current;setBusy(true);setNotice('');setError('');setCaseData(null);
  try {
   if(!selected.case_ref){
    const value=await rpc('begin_account_deletion_review_v1',{p_request:selected.request_ref,p_reason:purpose.trim()});
    if(!value?.case_ref)throw Error('Review was not confirmed');
    if(mounted.current&&seq===work.current){setSelected({...selected,case_ref:value.case_ref,request_status:'reviewing'});setPurpose('');setNotice('Review opened. No account information was deleted. Document a separate reason to inspect the case.');void load();}
   }else{
    const value=await rpc('inspect_account_deletion_case_v1',{p_case:selected.case_ref,p_reason:purpose.trim()});
    if(value?.case_ref!==selected.case_ref||value?.inventory_complete!==false||!value.identity?.account_id)throw Error('Case response not confirmed');
    if(mounted.current&&seq===work.current){setCaseData(value);setChecklist({...initial(),...value.checklist});setPurpose('');}
   }
  }catch(err){if(mounted.current&&seq===work.current){setCaseData(null);if(err?.code==='42501'){void verify();}else setError('Review was not confirmed. Refresh the queue and retry.');}}
  finally{if(mounted.current&&seq===work.current)setBusy(false);}
 };
 const save=async e=>{
  e.preventDefault();if(!caseData||busy||note.trim().length<10)return;
  const seq=++work.current;setBusy(true);setError('');setNotice('');
  try{
   const result=await rpc('record_account_deletion_checklist_v1',{p_case:caseData.case_ref,p_expected_revision:caseData.revision,p_checklist:checklist,p_note:note.trim()});
   if(result?.case_ref!==caseData.case_ref||result.execution_authorized!==false||result.request_status!=='reviewing')throw Error('Review outcome not confirmed');
   if(mounted.current&&seq===work.current){setCaseData({...caseData,revision:result.revision,stage:result.stage,checklist});setNote('');setNotice(result.stage==='review_pack_ready'?'Review pack recorded. A separate authorized decision and execution are still required.':'Checklist recorded. Follow-up is required. No data was deleted.');void load();}
  }catch(err){if(mounted.current&&seq===work.current){setCaseData(null);if(err?.code==='42501'){void verify();}else setError('The checklist may have changed. Inspect the case again before retrying.');}}
  finally{if(mounted.current&&seq===work.current)setBusy(false);}
 };
 if(gate!=='verified')return <Card><CardHeader><CardTitle>Privacy requests</CardTitle></CardHeader><CardContent className="space-y-3">
  {gate==='loading'?<p role="status">Checking administrator verification…</p>:<><p role="alert">{gate==='required'?'Verify your authenticator before viewing deletion requests.':'Verification or protected request access could not be confirmed. No information is displayed.'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/admin/security">Account security</Link></Button><Button onClick={verify}>Retry verification</Button></div></>}
 </CardContent></Card>;
 return <section className="space-y-4 min-w-0" aria-label="Privacy request review">
  <Card><CardHeader><CardTitle>Privacy requests</CardTitle></CardHeader><CardContent className="space-y-3">
   <p>Review account deletion requests and document the necessary checks. No action here erases information, disables accounts, moves money, or sends correspondence.</p>
   <Button variant="outline" disabled={loading||busy} onClick={()=>{clearCase();setCursors([null]);}}>Refresh requests</Button>
   {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
   {loading?<p role="status">Loading requests…</p>:rows.length===0?<p>No open requests in this view.</p>:rows.map(r=><article key={r.request_ref} className="border rounded-lg p-3 space-y-2">
    <div className="flex flex-wrap gap-2"><Badge variant="outline">{r.request_status==='pending'?'Pending review':'Reviewing'}</Badge>{r.review_stage&&<Badge variant="secondary">{r.review_stage.replaceAll('_',' ')}</Badge>}</div>
    <p className="text-sm break-all">Request reference: {r.request_ref}</p><p className="text-sm">Requested: {format(r.requested_at)} SAST</p>
    <Button variant="outline" disabled={busy} onClick={()=>{clearCase();setSelected(r);}}>{r.case_ref?'Open review case':'Start review'}</Button>
   </article>)}
   <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={loading||busy||cursors.length<2} onClick={()=>{clearCase();setCursors(cursors.slice(0,-1));}}>Previous page</Button><Button variant="outline" disabled={loading||busy||rows.length<pageSize} onClick={()=>{clearCase();setCursors([...cursors,rows.at(-1)]);}}>Next page</Button></div>
  </CardContent></Card>
  {selected&&<Card><CardHeader><CardTitle>Review request</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm break-all">Reference: {selected.request_ref}</p>
   {!caseData?<form onSubmit={open} className="space-y-2"><label className="block text-sm font-medium">Document why this review is necessary<textarea className="block w-full border rounded p-2" required maxLength={250} value={purpose} onChange={e=>setPurpose(e.target.value)}/></label><p className="text-xs text-muted-foreground">Your access is recorded. Do not include passwords, identity documents, or unnecessary personal details.</p><Button type="submit" disabled={busy||purpose.trim().length<10}>{selected.case_ref?'Inspect case and record access':'Open review'}</Button></form>:<>
    <section className="border rounded p-3 space-y-1" aria-label="Restricted request identity"><h3 className="font-semibold">Restricted identity</h3><p className="break-words">{caseData.identity.full_name||'Name unavailable'}</p><p className="break-all">{caseData.identity.email||'Email unavailable'}</p><p className="text-xs break-all">Account ID: {caseData.identity.account_id}</p><Button variant="outline" onClick={()=>{++work.current;setCaseData(null);setNote('');setChecklist(initial());}}>Hide identity</Button></section>
    <section className="border rounded p-3 space-y-2"><h3 className="font-semibold">Partial record indicators</h3><p className="text-sm">These flags identify areas to investigate, not a complete inventory or a decision to retain or delete records.</p><ul className="space-y-1 text-sm">{Object.entries(signals).map(([key,label])=><li key={key}>{label}: {caseData.signals?.[key]===true?'Linked records detected':caseData.signals?.[key]===false?'No direct match detected':'Not checked'}</li>)}</ul></section>
    <form onSubmit={save} className="space-y-3"><h3 className="font-semibold">Record review checklist</h3>{fields.map(([key,label])=><label key={key} className="block text-sm">{label}<select value={checklist[key]} className="block w-full border rounded p-2" onChange={e=>setChecklist({...checklist,[key]:e.target.value})}><option value="follow_up_required">Follow-up required</option><option value="reviewed">Reviewed and documented</option></select></label>)}<label className="block text-sm">Review note<textarea value={note} onChange={e=>setNote(e.target.value)} className="block border rounded p-2 w-full" required maxLength={250}/></label><Button disabled={busy||note.trim().length<10} type="submit">Save review checklist</Button></form>
   </>}
   <Button variant="outline" onClick={clearCase}>Close case</Button>
  </CardContent></Card>}
 </section>;
}
