import {mergeDirectMessages,verifiedContacts,verifiedMessage} from '@/lib/direct-messages';
import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {toast} from 'sonner';
const HISTORY_LIMIT=500;
const call=async(name,args={})=>{const {data,error}=await withTimeout(supabase.rpc(name,args));if(error)throw error;return data;};
const timestamp=new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
export default function MessagingInbox({user,initialRecipientId=''}){
 if(!user?.id)return null;
 return <ScopedInbox key={user.id+':'+initialRecipientId} user={user} initialRecipientId={initialRecipientId}/>;
}
function ScopedInbox({user,initialRecipientId}){
 const [contacts,setContacts]=useState([]),[selected,setSelected]=useState(initialRecipientId);
 const [snapshot,setSnapshot]=useState({scope:'',items:[],status:'loading',hasOlder:false,limited:false});
 const [draft,setDraft]=useState(''),[error,setError]=useState(''),[sending,setSending]=useState(false),[pending,setPending]=useState(false),[olderBusy,setOlderBusy]=useState(false);
 const request=useRef(null),sendingRef=useRef(false),generation=useRef(0),readRef=useRef(null),olderRef=useRef(false),lastFailed=useRef(0),bottom=useRef(null);
 const scope=user.id+':'+selected;
 const visible=snapshot.scope===scope?snapshot:{items:[],status:'loading',hasOlder:false,limited:false};
 const messages=visible.items;
 const contact=contacts.find(c=>c.user_id===selected);
 const available=visible.status==='ready';
 const validRows=useCallback(rows=>Array.isArray(rows)&&rows.length<=50&&rows.every(row=>verifiedMessage(row,user.id,selected)),[user.id,selected]);
 const load=useCallback(async(silent=false)=>{
   const epoch=generation.current;
   if(readRef.current?.epoch===epoch)return;
   const token={epoch};readRef.current=token;
   if(!silent)setSnapshot({scope,items:[],status:'loading',hasOlder:false,limited:false});
   try{
    const [people,rows]=await Promise.all([call('messaging_contacts'),selected?call('read_direct_thread',{other_user:selected}):Promise.resolve([])]);
    if(epoch!==generation.current)return;
    if(!verifiedContacts(people,user.id)||!validRows(rows))throw Error('Unverified');
    setContacts(people);
    const attempt=request.current;
    if(attempt?.recipient===selected&&rows.some(row=>row.sender_id===user.id&&row.request_id===attempt.id&&row.body===attempt.text)){
      request.current=null;setPending(false);setDraft('');
    }
    setSnapshot(previous=>{
      const same=previous.scope===scope&&previous.status==='ready';
      const merged=mergeDirectMessages(same?previous.items:[],rows);
      return {scope,items:merged.slice(-HISTORY_LIMIT),status:'ready',hasOlder:same&&silent?previous.hasOlder:rows.length===50,limited:merged.length>=HISTORY_LIMIT||(same&&previous.limited)};
    });
    setError('');lastFailed.current=0;
    if(selected&&document.visibilityState==='visible'&&epoch===generation.current){
      const newest=rows.find(row=>row.recipient_id===user.id&&row.read_at==null);
      if(newest)try{await call('mark_direct_read',{other_user:selected,through_message:newest.id});}catch{/* Read receipts are best-effort; do not mislabel verified history. */}
    }
   }catch{
    if(epoch!==generation.current)return;
    setContacts([]);setSnapshot({scope,items:[],status:'error',hasOlder:false,limited:false});lastFailed.current=Date.now();setError('Messages could not be refreshed. Your draft is kept. Please retry.');
   }finally{if(readRef.current===token)readRef.current=null;}
 },[user.id,selected,scope,validRows]);
 useEffect(()=>{
   generation.current++;readRef.current=null;olderRef.current=false;setOlderBusy(false);lastFailed.current=0;setError('');
   void load();
   const refresh=()=>{if(document.visibilityState==='visible'&&!sendingRef.current&&Date.now()-lastFailed.current>=15000)void load(true);};
   const timer=setInterval(refresh,5000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
   return()=>{generation.current++;readRef.current=null;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[load]);
 const choose=id=>{
   if(sendingRef.current||id===selected)return;
   if((draft.trim()||request.current)&&!window.confirm(pending?'The previous send is unconfirmed. Leave this conversation without retrying it?':'Discard your unsent message and switch conversations?'))return;
   generation.current++;readRef.current=null;request.current=null;setPending(false);setDraft('');setError('');setSelected(id);
 };
 const older=async()=>{
   if(!available||olderRef.current||!messages[0]||visible.limited)return;
   olderRef.current=true;setOlderBusy(true);const epoch=generation.current,first=messages[0];
   try{
     const rows=await call('read_direct_thread',{other_user:selected,cursor_time:first.created_at,cursor_id:first.id});
     if(epoch!==generation.current)return;if(!validRows(rows))throw Error('Unverified');
     setSnapshot(previous=>{
       if(previous.scope!==scope||previous.status!=='ready')return previous;
       const combined=mergeDirectMessages(previous.items,rows);
       return {...previous,items:combined.length>HISTORY_LIMIT?combined.slice(-HISTORY_LIMIT):combined,hasOlder:rows.length===50,limited:combined.length>=HISTORY_LIMIT};
     });
   }catch{if(epoch===generation.current)toast.error('Older messages could not be loaded. Please retry.');}
   finally{if(epoch===generation.current){olderRef.current=false;setOlderBusy(false);}}
 };
 const send=async e=>{
   e.preventDefault();
   const text=draft.trim();if(sendingRef.current||!available||!contact?.can_send||!text||!selected)return;
   if(!request.current)request.current={id:crypto.randomUUID(),text,recipient:selected};
   const attempt=request.current;if(attempt.recipient!==selected||attempt.text!==text)return;
   const epoch=generation.current;
   sendingRef.current=true;setSending(true);setPending(true);
   try{
     const row=await call('send_direct_message',{to_user:selected,message_text:attempt.text,client_request_id:attempt.id});
     if(epoch!==generation.current)return;
     if(!verifiedMessage(row,user.id,selected)||row.sender_id!==user.id||row.request_id!==attempt.id||row.body!==attempt.text)throw Error('Unconfirmed');
     setSnapshot(previous=>{const merged=mergeDirectMessages(previous.items,[row]);return {...previous,items:merged.slice(-HISTORY_LIMIT),limited:merged.length>=HISTORY_LIMIT||previous.limited};});
     setDraft('');request.current=null;setPending(false);setError('');bottom.current?.scrollIntoView({block:'nearest'});
     await load(true);
   }catch{
     if(epoch===generation.current){setContacts([]);setSnapshot({scope,items:[],status:'error',hasOlder:false,limited:false});setError('Message was not confirmed. Refresh to check before retrying the same message.');toast.error('Message was not confirmed. Your draft is kept.');}
   }finally{sendingRef.current=false;setSending(false);}
 };
 const updateDraft=e=>{if(!pending)setDraft(e.target.value);};
 return <section aria-label="Free messages" className="rounded-xl border bg-card p-3 sm:p-5 space-y-4 min-w-0">
  <header><h2 className="text-xl font-bold">Messages</h2><p className="text-sm text-muted-foreground">Free person-to-person text messaging. No AI or premium plan is needed.</p><p className="text-xs text-muted-foreground mt-1">Learners and parents can contact verified tutors. Approved parent–learner links and existing tutoring contacts appear here. Messages refresh while visible, with South African timestamps.</p></header>
  {error&&<div role="alert" className="rounded-lg border p-3 space-y-2"><p>{error}</p><Button type="button" variant="outline" disabled={sending||visible.status==='loading'} onClick={()=>load()}>Retry messages</Button></div>}
  <label className="block text-sm font-medium">Conversation<select aria-label="Conversation" value={selected} disabled={sending||visible.status==='loading'} onChange={e=>choose(e.target.value)} className="mt-1 block w-full min-w-0 rounded-lg border bg-background p-3"><option value="">Choose a contact</option>{selected&&!contact&&<option value={selected}>Current contact (not verified)</option>}{contacts.map(c=><option key={c.user_id} value={c.user_id}>{c.full_name} · {c.role}{Number(c.unread_count)>0?' · '+c.unread_count+' unread':''}</option>)}</select></label>
  {contacts.length===300&&<p className="text-xs text-muted-foreground">Showing up to 300 contacts, most recent conversations first.</p>}
  {visible.status==='loading'?<p role="status">Loading messages…</p>:visible.status==='error'?(draft?<label className="block text-sm">Your message (draft kept)<Textarea aria-label="Your message" rows={3} disabled value={draft}/></label>:null):!selected?<p className="text-sm">{contacts.length?'Choose a contact to start or continue a conversation.':'No contacts yet. Learners and parents can find verified tutors here; tutors will see enquiries and their existing clients.'}</p>:<>
   <div className="h-80 overflow-y-auto rounded-lg bg-muted/30 p-3 space-y-3" aria-label="Conversation history" aria-live="polite">
    {visible.limited?<p className="text-xs text-muted-foreground">Showing up to 500 loaded messages. Older history remains on the server.</p>:visible.hasOlder&&<Button type="button" variant="outline" disabled={olderBusy} onClick={older}>Load older messages</Button>}
    {!messages.length&&<p className="text-sm text-muted-foreground">No messages in this conversation yet.</p>}
    {messages.map(m=><article key={m.id} className={'rounded-lg p-3 max-w-[95%] sm:max-w-[85%] '+(m.sender_id===user.id?'ml-auto bg-primary text-primary-foreground':'mr-auto border bg-card')}><p className="text-xs font-semibold">{m.sender_id===user.id?'You':contact?.full_name||'Contact'}</p><p className="whitespace-pre-wrap break-words text-sm">{m.body}</p><p className="text-xs opacity-75 mt-1">{timestamp.format(new Date(m.created_at))} SAST{m.sender_id===user.id?m.read_at?' · Read':' · Sent':''}</p></article>)}<div ref={bottom}/>
   </div>
   {contact?.can_send?<form onSubmit={send} className="space-y-2"><label className="block text-sm font-medium">Your message<Textarea aria-label="Your message" maxLength={4000} rows={3} value={draft} disabled={sending||pending} onChange={updateDraft} placeholder="Write a message…"/></label><div className="flex flex-wrap justify-between gap-2 items-center"><span className="text-xs text-muted-foreground">{draft.length}/4000</span><Button type="submit" disabled={sending||!draft.trim()||!available}>{sending?'Sending…':pending?'Retry same message':'Send message'}</Button></div></form>:<p className="text-sm">This conversation is read-only because the contact or relationship is not currently eligible.</p>}
   {pending&&!sending&&<Button variant="outline" type="button" onClick={()=>{request.current=null;setPending(false);setDraft('');toast.warning('Previous send unconfirmed. Check conversation history before composing another message.');}}>Leave send unconfirmed</Button>}
  </>}
 </section>;
}
