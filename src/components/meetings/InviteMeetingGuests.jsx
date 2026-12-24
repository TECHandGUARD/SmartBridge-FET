import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {dispatchMeetingNotifications} from '@/lib/action-notifications';
import {meetingReceipt} from '@/lib/meeting-integrity';
export default function InviteMeetingGuests({meeting,onRefresh}){
 const [emails,setEmails]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const request=useRef(null),lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const invite=async event=>{
  event.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const addresses=emails.split(/[,;\n]/).map(value=>value.trim()).filter(Boolean),fingerprint=JSON.stringify(addresses);
   if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
   const {data,error:problem}=await supabase.rpc('invite_virtual_meeting_guests',{meeting_key:meeting.id,invite_emails:addresses,client_request_id:request.current.id}).abortSignal(AbortSignal.timeout(10000));
   if(problem)throw problem;const verified=meetingReceipt(data,meeting.host_id,meeting.id);if(verified.host_id!==meeting.host_id||verified.status!=='scheduled')throw Error('Guest invitation not confirmed');
   if(!mounted.current)return;request.current=null;setEmails('');await onRefresh();
   if(!mounted.current)return;const delivery=await dispatchMeetingNotifications(meeting.id);if(mounted.current)setNotice(delivery.status==='accepted'?'Guest invitation emails accepted for sending. Each new guest has five minutes to join.':'Guest invitation saved. Email delivery is not confirmed; the guest can open the meeting.');
  }catch{if(mounted.current)setError('Guest invitation not confirmed. Keep the same emails and retry the same request.');}finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 return <form onSubmit={invite} className="studio-form space-y-3" aria-label="Invite guests during meeting"><h3 className="font-semibold">Bring someone into the conversation</h3><label className="block text-sm">Guest account emails<textarea aria-label="Guest account emails" required disabled={busy} className="mt-1 block w-full rounded border bg-background p-2" value={emails} onChange={event=>setEmails(event.target.value)} placeholder="parent@example.com"/></label><p className="text-xs text-muted-foreground">Use registered parent, administrator or verified tutor emails. This room supports six people including you. Guests added during the call get a fresh five-minute joining window.</p>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}<button disabled={busy} className="studio-button studio-button--primary">{busy?'Sending…':'Send guest invitations'}</button></form>;
}
