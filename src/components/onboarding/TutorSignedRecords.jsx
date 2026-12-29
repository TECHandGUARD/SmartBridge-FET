import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {downloadTutorSignedCopy} from '@/components/onboarding/TutorSigning';

/** @param {{userId:string}} props */
export default function TutorSignedRecords({userId}){
  const generation=useRef(0);
  const [state,setState]=useState(null),[error,setError]=useState('');
  useEffect(()=>{
    let live=true;generation.current++;
    setState(null);setError('');
    Promise.resolve(supabase.rpc('tutor_signing_receipts',{})).then(({data,error:e})=>{
      if(!live)return;if(e||!data||!Array.isArray(data.receipts)){setError('Signed copies could not be loaded.');return;}
      setState({userId,receipts:data.receipts});
    }).catch(()=>{if(live)setError('Signed copies unavailable.');});
    return()=>{live=false;generation.current++;};
  },[userId]);
  const receipts=state?.userId===userId?state.receipts:[];
  return <section className="mb-6 rounded-xl border p-4 space-y-3" aria-label="My signed copies">
    <h2 className="text-lg font-semibold">My electronically signed copies</h2>
    <p className="text-sm text-muted-foreground">These are historical copies of your recorded signatures. A previous signature does not confirm that current signing requirements are satisfied.</p>
    {error?<p role="alert">{error}</p>:!state?<p role="status">Checking your signed copies…</p>:!receipts.length?<p className="text-sm">No electronic signatures recorded for this account.</p>:receipts.map(r=><article key={r.receipt_id} className="rounded-md border p-3">
      <p className="font-semibold">Tutor Participation and Limited Indemnity Form · Version {r.version}</p><p className="text-sm">{new Date(r.signed_at).toLocaleString('en-ZA')}</p>
      <Button type="button" variant="outline" onClick={()=>{const token=generation.current;downloadTutorSignedCopy(r.receipt_id,()=>token===generation.current).catch(e=>{if(token===generation.current)setError(e.message);});}}>Download signed copy</Button>
    </article>)}
  </section>;
}
