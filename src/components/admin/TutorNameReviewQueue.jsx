import {useState,useEffect} from 'react';
import {supabase} from '@/lib/supabase';
import {Button} from '@/components/ui/button';
export default function TutorNameReviewQueue(){
 const [rows,setRows]=useState([]),[status,setStatus]=useState('Loading name corrections…'),[busy,setBusy]=useState(false);
 async function load(){
  setRows([]);setStatus('Loading name corrections…');
  const {data,error}=await supabase.rpc('tutor_name_review_queue');
  if(error||!Array.isArray(data)){setStatus('Name correction queue unavailable. Refresh to retry.');return;}
  setRows(data);setStatus(data.length?'':'No name corrections pending.');
 }
 useEffect(()=>{void load();},[]);
 async function decision(row,approve){
  if(busy)return;
  setBusy(true);
  const {data,error}=await supabase.rpc('review_tutor_name',{p_user:row.user_id,p_expected:row.requested_name,p_approve:approve});
  if(error||data!==true){setStatus('Decision not confirmed. Refresh to check the current request.');setBusy(false);return;}
  await load();setBusy(false);
 }
 return <section className="space-y-3 rounded-lg border p-3" aria-label="Tutor name corrections">
  <h2 className="text-lg font-semibold">Tutor name corrections</h2>
  <p className="text-sm">Confirm the requested name against independently reviewed credentials before approving. A name correction does not certify professional standing.</p>
  <Button disabled={busy} variant="outline" onClick={load}>Refresh name corrections</Button>
  {status&&<p role="status">{status}</p>}
  {rows.map(row=><div key={row.user_id} className="space-y-2 rounded border p-3 [overflow-wrap:anywhere]">
   <p>{row.email}</p><p>Current name: {row.full_name||'Not recorded'}</p><p>Requested name: <strong>{row.requested_name}</strong></p>
   <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>decision(row,true)}>Approve name correction</Button><Button variant="outline" disabled={busy} onClick={()=>decision(row,false)}>Reject correction</Button></div>
  </div>)}
 </section>;
}
