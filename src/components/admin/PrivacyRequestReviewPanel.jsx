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
const control='min-h-11 h-auto max-w-full whitespace-normal break-words text-left';
const fieldControl='block w-full min-h-[44px] min-w-0 max-w-full border rounded-md p-2 bg-background text-foreground focus-visible:outline focus-visible:outline-2';
const focusNow=el=>{if(el&&document.visibilityState==='visible'){el.focus({preventScroll:true});el.scrollIntoView({block:'center',behavior:'instant'});}};
const stageNames={reviewing:'Review in progress',follow_up_required:'Follow-up required',review_pack_ready:'Review pack ready'};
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
 const reviewHeading=useRef(null),identityHeading=useRef(null),purposeField=useRef(null),returnButton=useRef(null),queueHeading=useRef(null),focusQueue=useRef(false);
 useEffect(()=>{if(selected?.request_ref)focusNow(reviewHeading.current);},[selected?.request_ref]);
 useEffect(()=>{if(caseData?.case_ref)focusNow(identityHeading.current);},[caseData?.case_ref]);
 useEffect(()=>{if(!loading&&gate==='verified'&&focusQueue.current){focusQueue.current=false;focusNow(queueHeading.current);}},[loading,gate]);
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
    if(mounted.current&&seq===work.current){setSelected({...selected,case_ref:value.case_ref,request_status:'reviewing'});setPurpose('');setNotice('Review opened. No account information was deleted. Document a separate reason to inspect the case.');requestAnimationFrame(()=>focusNow(purposeField.current));void load();}
   }else{
    const value=await rpc('inspect_account_deletion_case_v1',{p_case:selected.case_ref,p_reason:purpose.trim()});
    if(value?.case_ref!==selected.case_ref||value?.inventory_complete!==false||!value.identity?.account_id)throw Error('Case response not confirmed');
    if(mounted.current&&seq===work.current){setCaseData(value);setChecklist({...initial(),...value.checklist});setPurpose('');}
   }
  }catch(err){if(mounted.current&&seq===work.current){setCaseData(null);if(err?.code==='42501'){void verify();}else{setError('Review was not confirmed. Refresh the queue and check the request before retrying.');requestAnimationFrame(()=>focusNow(purposeField.current));}}}
  finally{if(mounted.current&&seq===work.current)setBusy(false);}
 };
 const save=async e=>{
  e.preventDefault();if(!caseData||busy||note.trim().length<10)return;
  const seq=++work.current;setBusy(true);setError('');setNotice('');
  try{
   const result=await rpc('record_account_deletion_checklist_v1',{p_case:caseData.case_ref,p_expected_revision:caseData.revision,p_checklist:checklist,p_note:note.trim()});
   if(result?.case_ref!==caseData.case_ref||result.execution_authorized!==false||result.request_status!=='reviewing')throw Error('Review outcome not confirmed');
   if(mounted.current&&seq===work.current){setCaseData({...caseData,revision:result.revision,stage:result.stage,checklist});setNote('');setNotice(result.stage==='review_pack_ready'?'Review pack recorded. A separate authorized decision and execution are still required.':'Checklist recorded. Follow-up is required. No data was deleted.');void load();}
  }catch(err){if(mounted.current&&seq===work.current){setCaseData(null);if(err?.code==='42501'){void verify();}else{setPurpose('');setChecklist(initial());setNote('');setError('Checklist could not be confirmed. Inspect the case again to check the recorded revision before making further changes.');requestAnimationFrame(()=>focusNow(purposeField.current));}}}
  finally{if(mounted.current&&seq===work.current)setBusy(false);}
 };
 const selectCase=r=>{clearCase();returnButton.current='privacy-request-'+r.request_ref;setSelected(r);};
 const closeCase=()=>{const id=returnButton.current;clearCase();requestAnimationFrame(()=>focusNow(id&&document.getElementById(id)));};
 const hideIdentity=()=>{++work.current;setCaseData(null);setNote('');setChecklist(initial());setPurpose('');setBusy(false);requestAnimationFrame(()=>focusNow(purposeField.current));};
 const surface="min-w-0 max-w-full p-0 dark:[--ring:152_55%_70%]";
 if(gate!=='verified')return <Card size="sm" className={surface}><CardHeader size="sm"><CardTitle><h2 className="text-lg break-words">Privacy requests</h2></CardTitle></CardHeader><CardContent size="sm" className="space-y-3">
  {gate==='loading'?<p role="status">Checking administrator verification…</p>:<><p role="alert">{gate==='required'?'Verify your authenticator before viewing deletion requests.':'Verification or protected request access could not be confirmed. No information is displayed.'}</p><div className="flex flex-wrap gap-2"><Button className={control} variant="outline" asChild><Link to="/admin/security">Account security</Link></Button><Button className={control} onClick={verify}>Retry verification</Button></div></>}
 </CardContent></Card>;
 return <section className="space-y-4 min-w-0 max-w-full dark:[--ring:152_55%_70%]" aria-label="Privacy request review">
  <Card size="sm" className={surface}><CardHeader size="sm"><CardTitle><h2 className="text-lg break-words">Privacy requests</h2></CardTitle></CardHeader><CardContent size="sm" className="space-y-3">
   <p className="break-words">Review account deletion requests and document the necessary checks. No action here erases information, disables accounts, moves money, or sends correspondence.</p>
   <Button className={control} variant="outline" disabled={loading||busy} onClick={()=>{clearCase();setCursors([null]);}}>Refresh requests</Button>
   {error&&<p role="alert" className="break-words">{error}</p>}{notice&&<p role="status" className="break-words">{notice}</p>}
  </CardContent></Card>
  {selected&&<Card size="sm" className={surface}><CardHeader size="sm"><CardTitle><h3 ref={reviewHeading} tabIndex={-1} className="text-base break-words focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Review request</h3></CardTitle></CardHeader><CardContent size="sm" className="space-y-3"><p className="text-sm break-all">Reference: {selected.request_ref}</p>
   {!caseData?<form onSubmit={open} className="space-y-2"><label className="block text-sm font-medium break-words">Document why this review is necessary<textarea ref={purposeField} className={fieldControl} required minLength={10} maxLength={250} aria-describedby="privacy-purpose-help" value={purpose} onChange={e=>setPurpose(e.target.value)}/></label><p id="privacy-purpose-help" className="text-sm text-muted-foreground break-words">Enter 10–250 characters. Your access is recorded. Do not include passwords, identity documents, or unnecessary personal details.</p><Button className={control} type="submit" disabled={busy||purpose.trim().length<10}>{selected.case_ref?'Inspect case and record access':'Open review'}</Button></form>:<>
    <section className="border rounded p-3 space-y-1 min-w-0" aria-label="Restricted request identity"><h4 ref={identityHeading} tabIndex={-1} className="font-semibold focus-visible:outline focus-visible:outline-2 break-words">Restricted identity</h4><p className="break-words">{caseData.identity.full_name||'Name unavailable'}</p><p className="break-all">{caseData.identity.email||'Email unavailable'}</p><p className="text-sm break-all">Account ID: {caseData.identity.account_id}</p><Button className={control} variant="outline" onClick={hideIdentity}>Hide identity</Button></section>
    <section className="border rounded p-3 space-y-2 min-w-0" aria-label="Partial record indicators"><h4 className="font-semibold break-words">Partial record indicators</h4><p className="text-sm break-words">These flags identify areas to investigate, not a complete inventory or a decision to retain or delete records.</p><ul className="space-y-1 text-sm break-words">{Object.entries(signals).map(([key,label])=><li key={key}>{label}: {caseData.signals?.[key]===true?'Linked records detected':caseData.signals?.[key]===false?'No direct match detected':'Not checked'}</li>)}</ul></section>
    <form onSubmit={save} className="space-y-3"><h4 className="font-semibold break-words">Record review checklist</h4>{fields.map(([key,label])=><label key={key} className="block text-sm break-words">{label}<select value={checklist[key]} className={fieldControl} onChange={e=>setChecklist({...checklist,[key]:e.target.value})}><option value="follow_up_required">Follow-up required</option><option value="reviewed">Reviewed and documented</option></select></label>)}<label className="block text-sm">Review note<textarea value={note} onChange={e=>setNote(e.target.value)} className={fieldControl} required minLength={10} maxLength={250} aria-describedby="privacy-checklist-help"/></label><p id="privacy-checklist-help" className="text-sm text-muted-foreground break-words">Document the follow-up or findings in 10–250 characters, without personal identifiers.</p><Button className={control} disabled={busy||note.trim().length<10} type="submit">Save review checklist</Button></form>
   </>}
   <Button className={control} variant="outline" onClick={closeCase}>Close case</Button></CardContent></Card>}
  <Card size="sm" className={surface}><CardHeader size="sm"><CardTitle><h3 ref={queueHeading} tabIndex={-1} className="text-base break-words focus-visible:outline focus-visible:outline-2">Open requests</h3></CardTitle></CardHeader><CardContent size="sm" className="space-y-3" aria-busy={loading}>
   {loading?<p role="status">Loading requests…</p>:rows.length===0?<p>No open requests in this view.</p>:rows.map(r=><article key={r.request_ref} className="rounded-lg border p-3 space-y-2 min-w-0">
    <div className="flex flex-wrap gap-2"><Badge variant="outline" className="whitespace-normal break-words">{r.request_status==='pending'?'Pending review':'Reviewing'}</Badge>{r.review_stage&&<Badge variant="secondary" className="whitespace-normal break-words">{stageNames[r.review_stage]||'Review status'}</Badge>}</div>
    <p id={'privacy-ref-'+r.request_ref} className="text-sm break-all">Request reference: {r.request_ref}</p><p className="text-sm break-words">Requested: {format(r.requested_at)} SAST</p>
    <Button className={control} id={'privacy-request-'+r.request_ref} aria-describedby={'privacy-ref-'+r.request_ref} variant="outline" disabled={busy} onClick={()=>selectCase(r)}>{r.case_ref?'Open review case':'Start review'}</Button>
   </article>)}
   <p className="text-sm text-muted-foreground" role="status">Page {cursors.length}</p>
   <div className="flex flex-wrap gap-2"><Button className={control} variant="outline" disabled={loading||busy||cursors.length<2} onClick={()=>{clearCase();focusQueue.current=true;setCursors(cursors.slice(0,-1));}}>Previous page</Button><Button className={control} variant="outline" disabled={loading||busy||rows.length<pageSize} onClick={()=>{clearCase();focusQueue.current=true;setCursors([...cursors,rows.at(-1)]);}}>Next page</Button></div>
  </CardContent></Card>
 </section>;
}
