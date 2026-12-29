import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {toast} from 'sonner';

export default function UpcomingLegalReferences({scope}){
 const [snapshot,setSnapshot]=useState(null);
 useEffect(()=>{
  let live=true;
  setSnapshot(null);
  if(!scope)return;
  supabase.from('upcoming_legal_references').select('doc_key,title,version,publication_date').order('title').then(({data,error})=>{
   if(live)setSnapshot({scope,rows:error?[]:data||[]});
  }).catch(()=>{if(live)setSnapshot({scope,rows:[]});});
  return()=>{live=false;};
 },[scope]);
 const rows=snapshot?.scope===scope?snapshot.rows:[];
 if(!rows.length)return null;
 return <section aria-label="Upcoming legal references" className="mb-8 min-w-0 rounded-2xl border bg-card p-5 space-y-4">
  <h2 className="text-xl font-semibold">Upcoming legal documents · Version 2.2</h2>
  <p>These references are provided for review. Viewing or downloading them does not accept a revised agreement. Existing operative documents and previous acceptance records remain unchanged. The effective date and any required new acceptance will be confirmed separately.</p>
  {rows.map(row=><article key={row.doc_key} className="rounded-lg border p-3 break-words">
    <h3 className="font-medium">{row.title}</h3><p>Version {row.version} · Reference published {row.publication_date}</p>
    <Button type="button" variant="outline" onClick={async()=>{
      try{const {data,error}=await supabase.rpc('upcoming_legal_reference_pdf',{requested_key:row.doc_key});if(error||!data||data.doc_key!==row.doc_key)throw Error('Unavailable');
      const binary=Uint8Array.from(atob(data.pdf_base64),c=>c.charCodeAt(0));const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',binary)),v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!==data.sha256)throw Error('Integrity check failed');
      const url=URL.createObjectURL(new Blob([binary],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=row.doc_key+'-v2.2-upcoming.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch{toast.error('This upcoming reference is unavailable.');}
    }} className="min-h-11 whitespace-normal">Download upcoming reference</Button>
   </article>)}
 </section>;
}
