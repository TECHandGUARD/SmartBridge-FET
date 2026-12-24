import {useEffect,useState,useRef,useCallback} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {readTutorReminderPreference,saveTutorReminderPreference,reminderEnabled} from '@/lib/tutor-reminder-consent';

export default function TutorEmailPreferences({user}) {
 const [snapshot,setSnapshot]=useState({id:null,verified:false,value:null}),[saving,setSaving]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState('');
 const generation=useRef(0),busy=useRef(false);
 const load=useCallback(async()=>{
  const id=user?.id,run=++generation.current;setLoading(true);setMessage('');setSnapshot({id,verified:false,value:null});
  if(!id){setLoading(false);return;}
  try{const value=await readTutorReminderPreference(supabase,id);if(run===generation.current)setSnapshot({id,verified:true,value});}
  catch{if(run===generation.current)setMessage('Your email preference could not be verified. Retry before changing it.');}
  finally{if(run===generation.current)setLoading(false);}
 },[user?.id]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 const verified=snapshot.id===user?.id&&snapshot.verified,allowed=verified&&reminderEnabled(snapshot.value);
 async function save(next){
  if(!verified||busy.current||!user?.id)return;const id=user.id,run=generation.current;busy.current=true;setSaving(true);setMessage('');
  try{const value=await saveTutorReminderPreference(supabase,id,next);if(run===generation.current){setSnapshot({id,verified:true,value});setMessage(next?'Profile reminder emails enabled.':'Optional profile reminder emails disabled.');}}
  catch{if(run===generation.current){setSnapshot({id,verified:false,value:null});setMessage('Your choice could not be confirmed. Check preference status before retrying.');}}
  finally{busy.current=false;setSaving(false);}
 }
 return <section className="rounded-xl border bg-card p-4 space-y-3" aria-label="Tutor profile email preferences">
 <h2 className="font-semibold">Tutor profile email reminders</h2>
 <p className="text-sm text-muted-foreground">Choose whether SmartBridge FET may email you helpful reminders if your tutor profile is incomplete after 2–3 days. These are optional account-support reminders, not promotions. You can turn them off at any time.</p>
 <p className="text-sm">Preference: <strong>{loading?'Checking…':!verified?'Not verified':allowed?'On':'Off / not opted in'}</strong></p>
 <div className="flex flex-wrap gap-2">
 <Button type="button" size="sm" disabled={saving||!verified||allowed} onClick={()=>save(true)}>Enable reminders</Button>
 <Button type="button" size="sm" variant="outline" disabled={saving||!verified||!allowed} onClick={()=>save(false)}>Turn off reminders</Button>
 {!loading&&!verified&&<Button variant="outline" size="sm" onClick={load} disabled={saving}>Retry preference check</Button>}
 </div>
 {message&&<p className="text-sm" role="status">{message}</p>}
 </section>;
}
