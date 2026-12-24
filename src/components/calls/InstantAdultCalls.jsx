import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {createMeetingCall} from '@/lib/meeting-call';
import {requestCallMedia} from '@/lib/call-media';
import {DEFAULT_ICE_SERVERS} from '@/lib/call-network';
import {meetingIdValid,instantCallReceipt,isActiveInstantCall} from '@/lib/meeting-integrity';
import {Phone,PhoneOff,Video,Mic,MicOff,VideoOff} from 'lucide-react';
const fields='id,caller_id,callee_id,kind,status,created_at,answered_at,ended_at,expires_at';
const timeout=()=>AbortSignal.timeout(10000);

function VideoTile({stream,label,muted=false}){
 const ref=useRef(null);
 useEffect(()=>{const node=ref.current;if(node){node.srcObject=stream||null;if(stream)node.play().catch(()=>{});}return()=>{if(node)node.srcObject=null;};},[stream]);
 return <div className="relative bg-slate-950 rounded-xl overflow-hidden min-h-40"><video ref={ref} autoPlay playsInline muted={muted} className="w-full h-full object-cover" aria-label={label}/><span className="absolute bottom-2 left-2 text-white text-xs bg-black/60 px-2 py-1 rounded">{label}</span></div>;
}
export default function InstantAdultCalls({user}){return user?.id?<ScopedCalls key={user.id} user={user}/>:null;}
function ScopedCalls({user}){
 const [calls,setCalls]=useState([]),[email,setEmail]=useState(''),[kind,setKind]=useState('audio'),[active,setActive]=useState(null),[local,setLocal]=useState(null),[remote,setRemote]=useState(null),[muted,setMuted]=useState(false),[cameraOff,setCameraOff]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[connecting,setConnecting]=useState(false);
 const engine=useRef(null),media=useRef(null),current=useRef(null),generation=useRef(0),pendingConnect=useRef(false),readLock=useRef(null),writeLock=useRef(false),mounted=useRef(true),seq=useRef(0),lastFailure=useRef(0);
 const stopMedia=useCallback(()=>{generation.current++;pendingConnect.current=false;engine.current?.stop();engine.current=null;media.current?.getTracks().forEach(t=>t.stop());media.current=null;current.current=null;if(mounted.current){setConnecting(false);setLocal(null);setRemote(null);setActive(null);}},[]);
 const exactCall=useCallback(async id=>{
  const {data,error}=await supabase.from('instant_adult_calls').select(fields).eq('id',id).or('caller_id.eq.'+user.id+',callee_id.eq.'+user.id).abortSignal(timeout()).maybeSingle();
  if(error)throw Error('Call unavailable');return instantCallReceipt(data,user.id);
 },[user.id]);
 const load=useCallback(async(force=false)=>{
  if(readLock.current&&!force)return null;
  const token={seq:++seq.current};readLock.current=token;
  try{
   const {data,error}=await supabase.from('instant_adult_calls').select(fields).or('caller_id.eq.'+user.id+',callee_id.eq.'+user.id).order('created_at',{ascending:false}).order('id').limit(30).abortSignal(timeout());
   if(error||!Array.isArray(data)||data.length>30)throw Error('Unverified');
   const verified=data.map(c=>instantCallReceipt(c,user.id));if(new Set(verified.map(c=>c.id)).size!==verified.length)throw Error('Duplicate calls');
   if(!mounted.current||token.seq!==seq.current)return null;
   setCalls(verified);setReady(true);lastFailure.current=0;return verified;
  }catch{
   if(mounted.current&&token.seq===seq.current){setCalls([]);setReady(false);lastFailure.current=Date.now();if(current.current||media.current||pendingConnect.current)stopMedia();setError('Call access could not be verified. Camera and microphone are stopped. Refresh to retry.');}
   return null;
  }finally{if(readLock.current===token)readLock.current=null;}
 },[user.id,stopMedia]);
 useEffect(()=>{mounted.current=true;void load(true);const timer=setInterval(()=>{if((document.visibilityState==='visible'||current.current)&&Date.now()-lastFailure.current>=10000)void load();},3000);return()=>{mounted.current=false;seq.current++;clearInterval(timer);readLock.current=null;stopMedia();};},[load,stopMedia]);
 const connect=useCallback(async c=>{
  if(!mounted.current||pendingConnect.current||media.current||engine.current||current.current!==c.id)return;
  pendingConnect.current=true;setConnecting(true);setError('');const epoch=++generation.current;
  let stream=null;
  try{
   const verified=await exactCall(c.id);
   if(epoch!==generation.current||!mounted.current)return;
   if(!isActiveInstantCall(verified)||verified.status!=='accepted')throw Error('Call no longer available.');
   stream=await requestCallMedia(verified.kind==='video'?'video':'audio');
   if(epoch!==generation.current||!mounted.current){stream.getTracks().forEach(t=>t.stop());return;}
   const check=await exactCall(c.id);
   if(epoch!==generation.current||!mounted.current||check.status!=='accepted'||!isActiveInstantCall(check)){stream.getTracks().forEach(t=>t.stop());throw Error('Call access changed.');}
   media.current=stream;setLocal(stream);setMuted(!stream.getAudioTracks().length);setCameraOff(!stream.getVideoTracks().length);
   const peer=check.caller_id===user.id?check.callee_id:check.caller_id;
   const instance=createMeetingCall({client:supabase,meetingId:check.id,userId:user.id,stream,signalTable:'instant_adult_call_signals',iceConfig:{iceServers:DEFAULT_ICE_SERVERS,relayAvailable:false,expiresAt:0},onRemote:(_id,s)=>{if(epoch===generation.current)setRemote(s);},onStatus:()=>{},onError:()=>{if(epoch===generation.current)setError('Call connection interrupted. End the call or retry.');}});
   engine.current=instance;instance.start([peer]);setActive(check);
  }catch{
   stream?.getTracks().forEach(t=>t.stop());if(epoch===generation.current&&mounted.current){stopMedia();setError('Could not connect this call. Your camera and microphone are stopped.');}
  }finally{if(epoch===generation.current){pendingConnect.current=false;if(mounted.current)setConnecting(false);}}
 },[exactCall,stopMedia,user.id]);
 useEffect(()=>{
  const id=current.current;if(!id||!ready)return;
  const latest=calls.find(c=>c.id===id);
  if(!latest||!isActiveInstantCall(latest)){stopMedia();return;}
  if(latest.status==='accepted'&&!engine.current&&!pendingConnect.current)void connect(latest);
 },[calls,ready,connect,stopMedia]);
 const run=async fn=>{if(writeLock.current)return;writeLock.current=true;setBusy(true);setError('');try{await fn();}catch{if(mounted.current)setError('Call action not confirmed. Refresh to check before trying again.');}finally{writeLock.current=false;if(mounted.current)setBusy(false);}};
 const start=()=>run(async()=>{
  if(!ready||!email.trim())return;
  const {data:recipient,error:lookupError}=await supabase.rpc('lookup_instant_adult_contact',{contact_email:email.trim()}).abortSignal(timeout());
  if(lookupError||!meetingIdValid(recipient)||recipient===user.id)throw Error('No eligible contact');
  if(!mounted.current)return;
  const {data:id,error}=await supabase.rpc('start_instant_adult_call',{recipient,call_kind:kind}).abortSignal(timeout());
  if(!mounted.current)return;
  if(error||!meetingIdValid(id)){
   // The old server has no request ID: do not automatically initiate a second call.
   await load(true);throw Error('Call start unconfirmed');
  }
  const record=await exactCall(id);if(!mounted.current)return;
  if(record.caller_id!==user.id||record.callee_id!==recipient||record.kind!==kind||!isActiveInstantCall(record))throw Error('Call not confirmed');
  current.current=record.id;await load(true);
 });
 const respond=(c,decision)=>run(async()=>{
  const previous=await exactCall(c.id);if(!mounted.current)return;
  if(previous.callee_id!==user.id||previous.status!=='ringing'||!isActiveInstantCall(previous))throw Error('Invitation unavailable');
  const {error}=await supabase.rpc('respond_instant_adult_call',{call_key:c.id,decision}).abortSignal(timeout());
  if(!mounted.current)return;
  const confirmed=await exactCall(c.id);if(confirmed.status!==decision){if(error)throw error;throw Error('Response not confirmed');}
  if(!mounted.current)return;if(decision==='accepted'){current.current=c.id;await connect(confirmed);}await load(true);
 });
 const hangup=async c=>{
  const id=c?.id||current.current;stopMedia();if(!id)return;
  try{
   const {error}=await supabase.rpc('end_instant_adult_call',{call_key:id}).abortSignal(timeout());
   if(!mounted.current)return;
   const confirmed=await exactCall(id);
   if(!['ended','declined','missed'].includes(confirmed.status)){if(error)throw error;throw Error('Ending call not confirmed');}await load(true);
  }catch{if(mounted.current){setError('Your camera and microphone are stopped. Ending the call for the other participant was not confirmed; refresh and retry.');await load(true);}}
 };
 const resume=c=>{if(!ready||busy||connecting||active)return;current.current=c.id;void connect(c);};
 const incoming=ready&&calls.find(c=>c.callee_id===user.id&&c.status==='ringing'&&isActiveInstantCall(c));
 const outgoing=ready&&calls.find(c=>c.caller_id===user.id&&c.status==='ringing'&&isActiveInstantCall(c));
 const awaiting=ready&&calls.find(c=>c.status==='accepted'&&isActiveInstantCall(c));
 const inCall=active&&ready;
 return <section className="studio-panel space-y-4" aria-label="Instant voice and video calls">
 <div><h2 className="text-xl font-semibold">Instant calls</h2><p className="text-sm text-muted-foreground">Call another approved adult account. Keep this page open to receive incoming calls.</p></div>
 {error&&<p role="alert" className="text-red-600">{error}</p>}
 {!ready&&<button className="studio-button" disabled={busy} onClick={()=>{setError('');load(true);}}>Refresh call access</button>}
 {incoming&&!inCall&&!connecting&&<div className="rounded-xl border p-4 space-y-3" role="alert"><p className="font-semibold">Incoming {incoming.kind} call</p><div className="flex gap-2"><button className="studio-button studio-button--primary" disabled={busy} onClick={()=>respond(incoming,'accepted')}>Accept</button><button className="studio-button" disabled={busy} onClick={()=>respond(incoming,'declined')}>Decline</button></div></div>}
 {connecting&&<div className="studio-status"><p role="status">Connecting after verifying call access…</p><button className="studio-button" onClick={()=>hangup(awaiting)}>Stop connecting</button></div>}
 {inCall?<div className="space-y-3"><p role="status">Connected call · {active.kind}</p><div className="grid sm:grid-cols-2 gap-3"><VideoTile stream={local} label="You" muted/><VideoTile stream={remote} label="Other participant"/></div><div className="flex flex-wrap gap-2"><button className="studio-button" disabled={!local?.getAudioTracks().length} aria-pressed={muted} onClick={()=>{const t=media.current?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;setMuted(!t.enabled);}}}>{muted?<MicOff size={16}/>:<Mic size={16}/>} Microphone</button><button className="studio-button" disabled={!local?.getVideoTracks().length} aria-pressed={cameraOff} onClick={()=>{const t=media.current?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;setCameraOff(!t.enabled);}}}>{cameraOff?<VideoOff size={16}/>:<Video size={16}/>} Camera</button><button className="studio-button studio-button--primary" onClick={()=>hangup(active)}><PhoneOff size={16}/> End call</button></div></div>:!connecting&&awaiting?<div className="space-y-2"><p role="status">An accepted call is available. Join explicitly to activate your camera or microphone.</p><button className="studio-button studio-button--primary" onClick={()=>resume(awaiting)}>Connect to call</button><button className="studio-button" onClick={()=>hangup(awaiting)}>End call</button></div>:!connecting&&outgoing?<div className="flex items-center gap-3"><p role="status">Ringing…</p><button className="studio-button" onClick={()=>hangup(outgoing)}>Cancel call</button></div>:!connecting&&!incoming&&<div className="grid gap-3"><label className="text-sm">Contact email<input className="block w-full" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="adult@example.com"/></label><label className="text-sm">Call type<select value={kind} onChange={e=>setKind(e.target.value)} className="block w-full"><option value="audio">Voice call</option><option value="video">Video call</option></select></label><button disabled={!ready||busy||!email.trim()} className="studio-button studio-button--primary" onClick={start}><Phone size={16}/> {busy?'Calling…':'Start call'}</button></div>}
 </section>;
}
