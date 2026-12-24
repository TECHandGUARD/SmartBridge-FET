import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {Button} from '@/components/ui/button';
export default function ForumIdentityReveal({reportId,scope='forum'}){
 const [open,setOpen]=useState(false),[purpose,setPurpose]=useState('safeguarding'),[reason,setReason]=useState(''),[identity,setIdentity]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const version=useRef(0);
 useEffect(()=>()=>{++version.current;},[reportId]);
 const close=()=>{++version.current;setIdentity(null);setOpen(false);setReason('');setError('');setBusy(false);};
 const reveal=async e=>{e.preventDefault();if(busy||reason.trim().length<10)return;const request=++version.current;setBusy(true);setError('');setIdentity(null);
  try{const {data,error}=await supabase.rpc(scope==='study'?'reveal_study_report_identity_v1':'reveal_forum_report_identity_v1',{p_report:reportId,p_purpose:purpose,p_justification:reason.trim()});
   if(error||!data?.account_id)throw Error('Identity unavailable. A verified administrator session is required.');if(request===version.current)setIdentity(data);
  }catch(err){if(request===version.current)setError(err.message||'Identity unavailable.');}finally{if(request===version.current)setBusy(false);}};
 return <section className="border rounded p-3 space-y-2" aria-label="Restricted identity review">
 {open?<><p className="text-sm">Only open identifying details when needed for this case. Your access is recorded. Do not copy or share private information unnecessarily.</p>
 <form onSubmit={reveal} className="space-y-2"><label className="block">Review purpose<select className="block border rounded p-2 w-full" value={purpose} onChange={e=>{setPurpose(e.target.value);setIdentity(null);}}><option value="safeguarding">Safeguarding</option><option value="formal_complaint">Formal complaint</option><option value="security_incident">Security incident</option><option value="legal_request">Legal request</option></select></label>
 <label className="block">Why identity is necessary<textarea className="block w-full border rounded p-2" value={reason} onChange={e=>{setReason(e.target.value);setIdentity(null);}} maxLength={250} required/></label>
 <Button type="submit" disabled={busy||reason.trim().length<10}>{busy?'Verifying…':'View identity and record access'}</Button> <Button type="button" variant="outline" onClick={close}>Close</Button></form>
 {error&&<p role="alert" className="text-sm">{error}</p>}{identity&&<div className="border rounded p-2 space-y-1"><p className="font-medium">Restricted case identity</p><p>{identity.full_name||'Name unavailable'}</p><p className="break-all">{identity.email||'Email unavailable'}</p><p className="text-xs break-all">Account ID: {identity.account_id}</p><Button type="button" variant="outline" onClick={close}>Hide identity</Button></div>}</>:<Button type="button" size="sm" variant="outline" onClick={()=>setOpen(true)}>Admin identity review</Button>}
 </section>;
}
