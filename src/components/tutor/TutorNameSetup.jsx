import {useState,useEffect} from 'react';
import {supabase} from '@/lib/supabase';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {splitTutorName,tutorFullName} from '@/lib/tutor-application';
import {withTimeout} from '@/lib/auth-utils';
export default function TutorNameSetup({user,onSaved}){
 const initial=splitTutorName(user.full_name,user.email);
 const [first,setFirst]=useState(initial.first),[surname,setSurname]=useState(initial.surname);
 const [status,setStatus]=useState(''),[saving,setSaving]=useState(false),[pending,setPending]=useState(null),[pendingUnavailable,setPendingUnavailable]=useState(false),[pendingLoading,setPendingLoading]=useState(true);
 useEffect(()=>{const current=splitTutorName(user.full_name,user.email);setFirst(current.first);setSurname(current.surname);setStatus('');let active=true;setPending(null);setPendingLoading(true);setPendingUnavailable(false);withTimeout(supabase.rpc('own_tutor_name_request')).then(({data,error})=>{if(!active)return;if(error){setPendingUnavailable(true);return;}setPending(data?.requested_name?data:null);}).catch(()=>{if(active)setPendingUnavailable(true);}).finally(()=>{if(active)setPendingLoading(false);});return()=>{active=false;};},[user.id,user.full_name]);
 async function submit(event){
  event.preventDefault();
  if(saving||pendingLoading||pendingUnavailable)return;
  const name=tutorFullName(first,surname);
  if(!name){setStatus('Enter your correct first name and surname.');return;}
  setSaving(true);setStatus('');
  try{
   const {data,error}=await withTimeout(supabase.rpc('save_tutor_name',{p_first:first.trim(),p_surname:surname.trim()}));
   if(error||data?.name!==name)throw Error('Save was not confirmed');
   if(data.status==='pending_review'){setPending({requested_name:name});setStatus('Name correction submitted for administrator review. Your current tutor name remains unchanged until approved.');return;}
   if(data.status!=='saved')throw Error('Save was not confirmed');
   setPending(null);await onSaved();
   setStatus('Name saved. Your SmartBridge account and tutor profile have been updated.');
  }catch{setStatus('Your name could not be confirmed. Please reload your profile and retry if necessary.');}
  finally{setSaving(false);}
 }
 return <section aria-label="Complete your name" className="rounded-xl border bg-card p-4 space-y-3">
  <h2 className="text-lg font-semibold">Complete your name</h2>
  <p className="text-sm text-muted-foreground">Use your correct first name(s) and surname. Your approved tutor name is visible to learners and parents; if already approved, a correction will be submitted for administrator review.</p>
  {pendingLoading?<p role="status">Checking name correction status…</p>:pendingUnavailable?<p role="alert">Name correction status unavailable. Reload to check.</p>:pending&&<p role="status">Pending administrator review: {pending.requested_name}. Your approved name has not changed.</p>}
  <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
   <label className="space-y-1 text-sm font-medium">First name(s)<Input required maxLength={100} autoComplete="given-name" value={first} onChange={e=>setFirst(e.target.value)} className="min-h-11 text-base"/></label>
   <label className="space-y-1 text-sm font-medium">Surname<Input required maxLength={100} autoComplete="family-name" value={surname} onChange={e=>setSurname(e.target.value)} className="min-h-11 text-base"/></label>
   <Button disabled={saving||pendingLoading||pendingUnavailable} type="submit" className="min-h-11 sm:col-span-2">{saving?'Saving…':'Save name'}</Button>
  </form>
  {status&&<p role="status" className="text-sm">{status}</p>}
 </section>;
}
