import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';
import {useLocation,useNavigate} from 'react-router-dom';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {bookingDateInSouthAfrica} from '@/lib/booking-session';
import {CLASSROOM_TONES,CLASSROOM_VOLUME_LEVELS,normalizeClassroomVolume,classroomRingAllowedOnPath,classroomRingCandidate,playClassroomTone,RING_GRACE_MS} from '@/lib/classroom-rings';

const tick=30_000;
const tomorrow=86_400_000;
const defaultTone=CLASSROOM_TONES[0].id;
const safeRead=(key)=>{
  try {return JSON.parse(localStorage.getItem(key));} catch {return null;}
};
const safeSave=(key,value)=>{
  try {localStorage.setItem(key,JSON.stringify(value));} catch { /* use tab memory */ }
};

export default function ClassroomRing({userId, participantColumn}) {
  const preferenceKey='smartbridge-classroom-ring:'+userId;
  const playedKey=preferenceKey+':played';
  const location=useLocation(),navigate=useNavigate();
  const outsideRoom=classroomRingAllowedOnPath(location.pathname);
  const [open,setOpen]=useState(false), [note,setNote]=useState('');
  const [soundReady,setSoundReady]=useState(false);
  const [preference,setPreference]=useState(()=>{
    const saved=safeRead(preferenceKey);
    return {enabled:saved?.enabled===true,tone:CLASSROOM_TONES.some(t=>t.id===saved?.tone)?saved.tone:defaultTone,volume:normalizeClassroomVolume(saved?.volume)};
  });
  const audio=useRef(null),delivered=useRef({}),allowedPath=useRef(outsideRoom),currentPreference=useRef(preference);
  const toastIds=useRef(new Set());
  allowedPath.current=outsideRoom;
  currentPreference.current=preference;
  const update=next=>{currentPreference.current=next;setPreference(next);safeSave(preferenceKey,next);};
  const play=(ctx,tone,volume)=>{try{return playClassroomTone(ctx,tone,volume);}catch{return false;}};
  const silence=()=>{const ctx=audio.current;audio.current=null;setSoundReady(false);if(ctx){ctx.onstatechange=null;ctx.close().catch(()=>{});}};
  const armAudio=useCallback(async()=>{
    try{
      const Audio=window.AudioContext||Reflect.get(window,'webkitAudioContext');
      if(!Audio)return null;
      if(!audio.current || audio.current.state==='closed'){
        const ctx=new Audio();
        audio.current=ctx;
        ctx.onstatechange=()=>{if(audio.current===ctx)setSoundReady(ctx.state==='running');};
      }
      const ctx=audio.current;
      await ctx.resume();
      if(audio.current!==ctx)return null;
      setSoundReady(ctx.state==='running');
      return ctx;
    }catch{setSoundReady(false);return null;}
  },[]);
  // Autoplay permission is per tab. After a reload or OS suspension, a normal
  // trusted gesture can re-arm the sound silently; no call or media capture.
  useEffect(()=>{
    if(!preference.enabled||!outsideRoom)return;
    const rearm=event=>{
      if(event.isTrusted&&currentPreference.current.enabled&&allowedPath.current&&document.visibilityState==='visible'&&audio.current?.state!=='running')void armAudio();
    };
    document.addEventListener('pointerup',rearm,true);
    document.addEventListener('keydown',rearm,true);
    return ()=>{
      document.removeEventListener('pointerup',rearm,true);
      document.removeEventListener('keydown',rearm,true);
    };
  },[preference.enabled,outsideRoom,armAudio]);
  const preview=async()=>{
    const ctx=await armAudio();
    if(!play(ctx,preference.tone,preference.volume))setNote('This browser blocked the preview. The on-screen reminder still works.');
    else setNote('Tone preview played.');
  };
  const toggle=async()=>{
    const next={...preference,enabled:!preference.enabled};
    update(next);setNote('');
    if(!next.enabled){silence();for(const id of toastIds.current)toast.dismiss(id);toastIds.current.clear();return;}
    const ctx=await armAudio();
    if(currentPreference.current.enabled && !play(ctx,next.tone,next.volume))setNote('Sound is blocked in this tab. The on-screen reminder is on.');
  };
  useEffect(()=>()=>{
    const ctx=audio.current;audio.current=null;if(ctx){ctx.onstatechange=null;ctx.close().catch(()=>{});}
    for(const id of toastIds.current)toast.dismiss(id);
  },[]);
  useEffect(()=>{
    if(!outsideRoom){
      for(const id of toastIds.current)toast.dismiss(id);
      toastIds.current.clear();
    }
  },[outsideRoom]);
  useEffect(()=>{
    if(!preference.enabled || !outsideRoom)return;
    let dead=false, busy=false, timer=null;
    const visible=()=>!dead&&allowedPath.current&&currentPreference.current.enabled&&document.visibilityState==='visible'&&navigator.onLine!==false;
    const wasDelivered=key=>Boolean(delivered.current[key]||safeRead(playedKey)?.[key]);
    const notify=async caseRow=>{
      const {data,error}=await withTimeout(supabase.rpc('can_ring_scheduled_classroom',{booking_key:caseRow.id}),8000);
      if(error||data!==true||!visible())return;
      const claim=()=>{
        if(!visible()||wasDelivered(caseRow.key)||Date.now()<caseRow.starts||Date.now()>caseRow.starts+RING_GRACE_MS)return;
        const now=Date.now();
        const known={...safeRead(playedKey),...delivered.current};
        delivered.current=Object.fromEntries(Object.entries(known).filter(([,time])=>Number.isFinite(time)&&time>now-tomorrow));
        delivered.current[caseRow.key]=now;
        safeSave(playedKey,delivered.current);
        const sounded=play(audio.current,currentPreference.current.tone,currentPreference.current.volume);
        const id=toast('Your lesson is starting',{
          description:sounded ? (caseRow.subject||'SmartBridge classroom') : 'Sound may be blocked in this tab. You can still join.',
          duration:15000,action:{label:'Join classroom',onClick:()=>navigate(caseRow.link)},
          onDismiss:()=>toastIds.current.delete(id),onAutoClose:()=>toastIds.current.delete(id)
        });
        toastIds.current.add(id);
      };
      if(navigator.locks?.request)await navigator.locks.request(preferenceKey,{ifAvailable:true},lock=>{if(lock)claim();});
      else claim();
    };
    const check=async()=>{
      clearTimeout(timer);
      if(!visible()||busy)return;
      busy=true;
      let delay=tick;
      try{
        const now=Date.now();
        const query=supabase.from('tutor_bookings')
          .select('id,tutor_id,student_id,status,amount,payment_status,subject,date,time,start_time,end_time,duration_hours,session_link')
          .eq(participantColumn==='tutor_id'?'tutor_id':'student_id',userId).eq('status','confirmed')
          .gte('date',bookingDateInSouthAfrica(now-tomorrow)).lte('date',bookingDateInSouthAfrica(now+tomorrow))
          .order('date').order('time').limit(120);
        const {data,error}=await withTimeout(query,8000);
        if(error)throw error;
        if(!visible())return;
        const afterRead=Date.now();
        const cases=(data||[]).map(row=>classroomRingCandidate(row,userId,afterRead)).filter(Boolean)
          .filter(row=>!wasDelivered(row.key)).sort((a,b)=>a.starts-b.starts);
        // A second booking never overlaps the current tone. Other due bookings can ring on the next poll.
        const due=cases.find(row=>row.starts<=afterRead);
        if(due)await notify(due);
        const next=cases.find(row=>row.starts>afterRead);
        if(next)delay=Math.min(tick,Math.max(100,next.starts-Date.now()));
      }catch{delay=60_000;}
      finally{
        busy=false;
        if(visible())timer=setTimeout(check,delay);
      }
    };
    const onStorage=event=>{
      if(event.key!==preferenceKey)return;
      const next=safeRead(preferenceKey);
      if(next?.enabled!==true)silence();
      setPreference(prev=>({enabled:next?.enabled===true,tone:CLASSROOM_TONES.some(t=>t.id===next?.tone)?next.tone:prev.tone,volume:normalizeClassroomVolume(next?.volume)}));
    };
    check();
    document.addEventListener('visibilitychange',check);window.addEventListener('online',check);window.addEventListener('offline',check);
    window.addEventListener('storage',onStorage);
    return ()=>{
      dead=true;clearTimeout(timer);
      document.removeEventListener('visibilitychange',check);window.removeEventListener('online',check);window.removeEventListener('offline',check);window.removeEventListener('storage',onStorage);
    };
  },[outsideRoom,preference.enabled,participantColumn,userId,navigate,playedKey,preferenceKey]);
  return <aside className="mx-auto w-full max-w-7xl px-4 py-2" aria-label="Classroom reminders">
    <Button type="button" size="sm" variant="outline" className="min-h-11" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Bell aria-hidden="true" size={16}/> Classroom ring · {preference.enabled?'on':'off'}
    </Button>
    {preference.enabled&&!soundReady&&!open&&<p className="mt-1 text-xs text-muted-foreground" role="status">Visual reminders on. Tap to re-enable sound in this tab.</p>}
    {open&&<div className="my-2 max-w-lg space-y-2 rounded-xl border p-4">
      <p className="text-sm text-muted-foreground">A short ring when your lesson starts while this SmartBridge tab is open and visible. It won’t join the call or use your microphone or camera.</p>
      <label className="block text-sm font-medium" htmlFor="classroom-tone">Ring tone</label>
      <select id="classroom-tone" className="min-h-11 rounded-lg border bg-background px-3" value={preference.tone} onChange={e=>update({...preference,tone:e.target.value})}>
        {CLASSROOM_TONES.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <label className="block text-sm font-medium" htmlFor="classroom-ring-volume">Ringtone volume</label>
      <select id="classroom-ring-volume" className="min-h-11 rounded-lg border bg-background px-3" value={preference.volume} onChange={e=>update({...preference,volume:normalizeClassroomVolume(e.target.value)})}>
        {CLASSROOM_VOLUME_LEVELS.map(level=><option key={level.id} value={level.id}>{level.label}</option>)}
      </select>
      <p className="text-xs text-muted-foreground">Start at High and adjust to a comfortable level. Your device controls the final speaker volume.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11" onClick={toggle}>{preference.enabled?'Turn off classroom ring':'Enable classroom ring'}</Button>
        <Button type="button" className="min-h-11" variant="outline" onClick={preview}>Preview tone</Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">{note||(preference.enabled?(soundReady?'Sound armed for this visible tab.':'Visual reminders on. Tap or preview a tone to re-enable sound in this tab.'):'Enable the ring to receive a reminder.')}</p>
    </div>}
  </aside>;
}
