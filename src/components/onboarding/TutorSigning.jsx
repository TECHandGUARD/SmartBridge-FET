import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { supabase } from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export async function downloadTutorSignedCopy(receiptId, stillCurrent) {
  if (typeof stillCurrent!=='function'||!stillCurrent()) return;
  const { data, error } = await supabase.rpc('tutor_signed_copy', { receipt_id: receiptId });
  if (error || !data || data.receipt_id !== receiptId || typeof data.signed_copy !== 'string') throw new Error('Signed copy unavailable.');
  const bytes = new TextEncoder().encode(data.signed_copy);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), n => n.toString(16).padStart(2,'0')).join('');
  if (digest !== data.copy_sha256) throw new Error('Signed copy integrity check failed.');
  if(!stillCurrent())return;
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download='SmartBridge-signed-'+receiptId+'.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/** @param {{userId:string, role:string|null, onReady:(ready:boolean)=>void}} props */
export default function TutorSigning({userId,role,onReady}) {
  const {user,updateUserProfile}=useAuth();
  const [firstName,setFirstName]=useState(''),[surname,setSurname]=useState('');
  const [state,setState]=useState(null);
  const [error,setError]=useState('');
  const [typedName,setTypedName]=useState('');
  const [place,setPlace]=useState('');
  const [adult,setAdult]=useState(false);
  const [notice,setNotice]=useState(false);
  const [intent,setIntent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const generation=useRef(0);
  const scope=JSON.stringify([userId,role,user?.id,user?.full_name,user?.email]);
  useEffect(()=>{
    let current=true;
    onReady(false);setState(null);setError('');setFirstName('');setSurname('');setTypedName('');setPlace('');setAdult(false);setNotice(false);setIntent(false);setBusy(false);
    const token=++generation.current;
    Promise.resolve(supabase.rpc('tutor_signing_requirements',{requested_role:role})).then(({data,error:loadError})=>{
      if(!current||token!==generation.current)return;
      if(loadError||!data||!['disabled','required','unavailable'].includes(data.mode)||!Array.isArray(data.documents)){
        setError('Signing requirements could not be confirmed. Try again before submitting.');return;
      }
      setState({scope,data});
      onReady(user?.id===userId&&(data.mode==='disabled'||data.mode==='required'&&data.documents.length>0&&data.documents.every(d=>d.signed===true&&d.receipt_id)));
    }).catch(()=>{if(current)setError('Signing requirements could not load. Try again.');});
    return()=>{current=false;generation.current++;};
  },[scope,role,retry,onReady,userId,user?.id]);
  const data=state?.scope===scope?state.data:null;
  if(user?.id!==userId)return null;
  if(!data)return <section className="rounded-xl border p-4"><p role={error?'alert':'status'}>{error||'Checking electronic-signature requirements…'}</p>{error&&<Button className="mt-3" type="button" variant="outline" onClick={()=>setRetry(n=>n+1)}>Retry signing requirements</Button>}</section>;
  if(data.mode==='disabled')return <p className="rounded-xl border p-4 text-sm">Electronic signing is not active. Existing agreement acceptance is separate from a signature.</p>;
  if(data.mode!=='required'||!data.documents.length)return <section className="rounded-xl border p-4" role="alert"><p>Required signing documents are unavailable. Application submission is blocked. Please contact support or try again.</p><Button type="button" variant="outline" onClick={()=>setRetry(n=>n+1)}>Retry</Button></section>;
  const nameComplete=typeof user?.full_name==='string'&&/\S+\s+\S+/.test(user.full_name.trim())&&!user.full_name.includes('@');
  if(!nameComplete)return <section className="space-y-3 rounded-xl border p-4"><h2 className="font-semibold">Complete your name before signing</h2><p>Enter your real first name and surname. Your signed document will use this name.</p><label className="block">First name<Input value={firstName} onChange={e=>setFirstName(e.target.value)} autoComplete="given-name" maxLength={100}/></label><label className="block">Surname<Input value={surname} onChange={e=>setSurname(e.target.value)} autoComplete="family-name" maxLength={100}/></label><Button type="button" disabled={busy||!firstName.trim()||!surname.trim()} onClick={async()=>{const token=generation.current;setBusy(true);setError('');try{const result=await updateUserProfile({full_name:firstName.trim()+' '+surname.trim()});if(!result.success)throw new Error('Name could not be confirmed.');if(token===generation.current)setRetry(n=>n+1);}catch(e){if(token===generation.current)setError(e.message);}finally{if(token===generation.current)setBusy(false);}}}>Save full name</Button>{error&&<p role="alert">{error}</p>}</section>;
  return <section className="min-w-0 space-y-4 rounded-xl border p-4" aria-label="Required electronic signatures">
    <h2 className="text-lg font-semibold">Required electronic signatures</h2>
    <p className="text-sm">Review and sign each applicable document. Your signed copy is private and downloadable. Do not sign for another person.</p>
    {data.documents.map(d=><article key={d.doc_key} className="space-y-3 border-t pt-4">
      <h3 className="font-semibold break-words">{d.title}</h3><p className="text-sm">Version {d.version}</p>
      <div className="prose prose-sm max-w-none break-words rounded-md border bg-muted/20 p-3"><ReactMarkdown>{d.content}</ReactMarkdown></div>
      {d.signed===true&&d.receipt_id?<div className="space-y-2"><p role="status" className="font-semibold text-primary">Electronically signed</p><p className="break-words text-sm">{d.signer_name} · {new Date(d.signed_at).toLocaleString('en-ZA')}</p><Button type="button" variant="outline" onClick={()=>{const token=generation.current;downloadTutorSignedCopy(d.receipt_id,()=>token===generation.current).catch(e=>{if(token===generation.current)setError(e.message);});}}>Download signed copy</Button></div>:
      <div className="space-y-3">
        <label className="block text-sm font-medium">Full name, exactly as on your account<Input value={typedName} onChange={e=>setTypedName(e.target.value)} autoComplete="name" maxLength={200}/></label>
        <label className="block text-sm font-medium">Place of signing<Input value={place} onChange={e=>setPlace(e.target.value)} maxLength={120}/></label>
        <label className="flex items-start gap-2 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/>I am 18 or older and signing for myself.</label>
        <label className="flex items-start gap-2 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={notice} onChange={e=>setNotice(e.target.checked)}/>I specifically read and understood the limited-responsibility notice.</label>
        <label className="flex items-start gap-2 text-sm"><input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={intent} onChange={e=>setIntent(e.target.checked)}/>I intend my typed name to serve as my electronic signature.</label>
        <Button type="button" className="min-h-11 whitespace-normal" disabled={busy||!typedName.trim()||!place.trim()||!adult||!notice||!intent} onClick={async()=>{
          const token=generation.current;setBusy(true);setError('');onReady(false);
          try{const {error:signError}=await supabase.rpc('tutor_sign_document',{requested_role:role,document_key:d.doc_key,expected_version:d.version,expected_sha256:d.document_sha256,typed_name:typedName,signing_place:place,adult_self:adult,notice_read:notice,intend_to_sign:intent});if(signError)throw new Error(signError.message);if(token===generation.current)setRetry(n=>n+1);}
          catch(e){if(token===generation.current)setError(e.message||'Signature could not be recorded.');}
          finally{if(token===generation.current)setBusy(false);}
        }}>{busy?'Recording signature…':'Sign document electronically'}</Button>
      </div>}
    </article>)}
    {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
