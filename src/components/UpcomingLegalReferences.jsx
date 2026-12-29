import {useEffect,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {publicUpcomingReferences} from '@/lib/upcoming-public-reference-bytes';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {toast} from 'sonner';
const titles={privacy_student:'Privacy Notice — Learners and All Users',privacy_service_addendum:'Service, Media and AI Privacy Addendum',terms_service:'Terms of Service',refund_policy:'Subscription and Booking Cancellation Policy',terms_parent:'Parent and Guardian Terms of Service',guardian_consent:'Guardian Consent and Participation Form',indemnity_parent:'Parent/Guardian Participation and Limited Indemnity Form',indemnity_student:'Student Participation and Limited Indemnity Form',indemnity_tutor:'Tutor Participation and Limited Indemnity Form'};
function savePdf(key,binary){const url=URL.createObjectURL(new Blob([binary],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=key+'-v2.2-upcoming.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const bytes=pdf=>Uint8Array.from(atob(pdf),c=>c.charCodeAt(0));
export default function UpcomingLegalReferences(){
 const {user,isLoadingAuth,authError}=useAuth();
 const scope=JSON.stringify([user?.id,user?.role,user?.is_super_admin,user?.is_active,isLoadingAuth,!!authError]);
 const latest=useRef(scope);latest.current=scope;
 const [snapshot,setSnapshot]=useState(null);
 const [release,setRelease]=useState(null);
 useEffect(()=>{
  let active=true;
  setSnapshot(null);setRelease(null);
  Promise.resolve(supabase.from('upcoming_legal_reference_release').select('ready').eq('singleton',true).single()).then(({data,error})=>{if(active)setRelease({scope,ready:!error&&data?.ready===true});}).catch(()=>{});
  if(!user?.id||isLoadingAuth||authError)return()=>{active=false;};
  Promise.resolve(supabase.from('upcoming_restricted_references').select('doc_key,title,version,publication_date').order('title')).then(({data,error})=>{if(active)setSnapshot({scope,rows:error?[]:data||[]});}).catch(()=>{if(active)setSnapshot({scope,rows:[]});});
  return()=>{active=false;};
 },[scope]);
 const restricted=snapshot?.scope===scope?snapshot.rows:[];
 if(release?.scope!==scope||release.ready!==true)return null;
 return <section aria-label="Upcoming legal references" className="mb-8 min-w-0 rounded-2xl border bg-card p-5 space-y-4">
 <h2 className="text-xl font-semibold">Upcoming legal documents · Version 2.2</h2>
 <p>These references are available for review. Viewing or downloading them does not accept a revised agreement. Existing operative documents and prior acceptance records remain unchanged. The effective date and any required new acceptance will be confirmed separately.</p>
 {publicUpcomingReferences.map(row=><article key={row.key} className="rounded-lg border p-3 break-words"><h3 className="font-medium">{titles[row.key]}</h3><p>Version 2.2 · Upcoming reference</p><Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={()=>savePdf(row.key,bytes(row.pdf))}>Download upcoming reference</Button></article>)}
 {restricted.filter(row=>titles[row.doc_key]&&row.version==='2.2').map(row=><article key={row.doc_key} className="rounded-lg border p-3 break-words"><h3 className="font-medium">{titles[row.doc_key]}</h3><p>Version 2.2 · Upcoming reference</p><Button type="button" variant="outline" className="min-h-11 whitespace-normal" onClick={async()=>{
 try{const {data,error}=await supabase.from('upcoming_restricted_references').select('doc_key,sha256,pdf_base64').eq('doc_key',row.doc_key).single();
 if(error||!data||data.doc_key!==row.doc_key)throw Error('Unavailable');
 const binary=bytes(data.pdf_base64),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',binary)),v=>v.toString(16).padStart(2,'0')).join('');
 if(hash!==data.sha256||latest.current!==scope)throw Error('Unavailable');
 savePdf(row.doc_key,binary);
 }catch{if(latest.current===scope)toast.error('This upcoming reference is unavailable.');}
 }}>Download upcoming reference</Button></article>)}
 </section>;
}
