import {useState,useRef,useEffect} from 'react';
import {supabase} from '@/lib/supabase';
import {Button} from '@/components/ui/button';
const documents={
 terms_service:'Terms of Service',terms_tutor:'Tutor Terms and Conditions',privacy_student:'General Privacy Notice',privacy_tutor:'Tutor Privacy Addendum',privacy_service_addendum:'Service, Media and AI Privacy Addendum',refund_policy:'Cancellation and Refund Policy',safeguarding_policy:'Safeguarding Policy',indemnity_tutor:'Tutor Participation and Limited Indemnity Form'
};
const date=value=>value?new Date(value).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'}):'Date not recorded';
export default function TutorLegalEvidence({account,onReady}){
 const [evidence,setEvidence]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const request=useRef(0);
 useEffect(()=>()=>{request.current++;},[]);
 async function load(){
  const generation=++request.current;
  onReady(account.id,false);setEvidence(null);setBusy(true);setStatus('');
  try{
   const {data,error}=await supabase.rpc('tutor_application_legal_evidence',{p_user:account.id});
   if(generation!==request.current)return;
   if(error||data?.user_id!==account.id||!Array.isArray(data.consents)||!Array.isArray(data.documents)||data.native_signing_active!==false) throw Error('Evidence unavailable');
   setEvidence(data);
   onReady(account.id,['privacy_and_terms','tutor_service_agreement'].every(t=>data.consents.some(c=>c.consent_type===t&&c.consent_given===true)));
  }catch{if(generation===request.current)setStatus('Evidence could not load. Retry before approving.');}
  finally{if(generation===request.current)setBusy(false);}
 }
 if(!account?.id)return null;
 return <section className="min-w-0 max-w-full rounded-lg border p-[12px] space-y-2 text-sm [overflow-wrap:anywhere]" aria-label="Tutor agreement evidence">
  <h3 className="font-semibold">Terms, consent and signature evidence</h3>
  <Button className="min-h-[44px] h-auto min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px]" type="button" variant="outline" disabled={busy} onClick={load}>{busy?'Loading…':evidence?'Refresh agreement evidence':'Review agreement evidence'}</Button>
  {status&&<p role="alert">{status}</p>}
  {evidence&&<>
   <h4 className="font-semibold">Recorded onboarding checkboxes (not signatures)</h4>
   {Object.entries({privacy_and_terms:'Privacy and Terms of Service',tutor_service_agreement:'Tutor service agreement'}).map(([key,label])=>{
    const item=evidence.consents.find(c=>c.consent_type===key);
    return <p key={key}>{label}: <strong>{item?.consent_given===true?'Accepted':item?.consent_given===false?'Not accepted':'Not recorded'}</strong>{item&&<> · Version {item.version||'not recorded'} · {date(item.consent_date)} SAST</>}</p>;
   })}
   <h4 className="font-semibold">Tutor legal documents · acceptance records</h4>
   {evidence.documents.map(d=><div key={d.doc_key} className="border rounded p-2 space-y-1">
    <p className="font-medium">{documents[d.doc_key]||d.doc_key}</p>
    <p>Published version: {d.published?d.current_version||'Not recorded':'Not published'}</p>
    <p>Acceptance: <strong>{d.current_acceptance?'Current version accepted':d.accepted_version?'Past version accepted — current acceptance not recorded':'Not recorded'}</strong>{d.accepted_version&&<> · Version {d.accepted_version} · {date(d.accepted_at)} SAST</>}</p>
    {d.doc_key==='indemnity_tutor'?<p>Electronic signature: <strong>Not recorded; native signing not active</strong>. A checkbox is not a signed form.</p>:<p>Electronic signature: no native signing record; acceptance only where recorded.</p>}
   </div>)}
   <p className="text-muted-foreground">The native electronic signing workflow is not active. Do not interpret the above as signatures or require undeployed signature records. Private documents completed separately need independent review through the authorised process.</p>
  </>}
 </section>;
}
