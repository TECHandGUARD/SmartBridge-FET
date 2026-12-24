import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Calendar, Loader2, Plus, RefreshCw} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Input} from '@/components/ui/input';
import {toast} from 'sonner';
import {WEEKDAYS,minuteOfDay,clockTime,validInterval,intervalConflict,halfHourIntervals} from '@/lib/tutor-availability';
const FIELDS='id,day_of_week,start_time,end_time,notes,is_available,timezone,recurrence_type,updated_at';
const LIMIT=500;
const initial={day_of_week:'Monday',start_time:'09:00',end_time:'17:00',notes:'',is_available:true};
const deadline=()=>AbortSignal.timeout(15000);
const weeklySast=slot=>slot.timezone==='Africa/Johannesburg'&&slot.recurrence_type==='weekly';
const displayTime=value=>minuteOfDay(value)===null?'Invalid time':clockTime(minuteOfDay(value));
export default function TutorAvailabilityManager({user}){
  if(!user?.id||!user?.email)return null;
  return <ScopedAvailability key={user.id+':'+user.email} user={user}/>;
}
function ScopedAvailability({user}){
  const [slots,setSlots]=useState([]),[status,setStatus]=useState('loading'),[truncated,setTruncated]=useState(false);
  const [form,setForm]=useState(initial),[mode,setMode]=useState(null),[editing,setEditing]=useState(null);
  const [copyFrom,setCopyFrom]=useState('Monday'),[copyTo,setCopyTo]=useState('Tuesday');
  const [saving,setSaving]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(null);
  const generation=useRef(0),busy=useRef(false),attempt=useRef(null);
  const refresh=useCallback(async()=>{
    const token=++generation.current;setStatus('loading');setError(null);setSlots([]);
    try{
      const {data,error:dbError}=await supabase.from('tutor_availability').select(FIELDS).eq('tutor_id',user.id).order('day_of_week').order('start_time').order('id').limit(LIMIT+1).abortSignal(deadline());
      if(dbError||!Array.isArray(data)||data.some(s=>!s?.id||!WEEKDAYS.includes(s.day_of_week)))throw Error('Unavailable');
      if(token!==generation.current)return;
      let visible=data;
      if(attempt.current){
        const ids=attempt.current.map(row=>row.id);
        const {data:existing,error:lookupError}=await supabase.from('tutor_availability').select(FIELDS).eq('tutor_id',user.id).in('id',ids).abortSignal(deadline());
        if(lookupError||!Array.isArray(existing)||existing.some(row=>!ids.includes(row.id)))throw Error('Unconfirmed');
        if(token!==generation.current)return;
        if(existing.length===ids.length){
          visible=[...data,...existing.filter(row=>!data.some(s=>s.id===row.id))];attempt.current=null;setPending(false);setMode(null);setForm(initial);toast.success('Previous availability save confirmed.');
        }else if(existing.length>0){setError('Only part of the previous save could be verified. Review the saved slots; no automatic retry.');}
      }
      setSlots(visible.slice(0,LIMIT));setTruncated(visible.length>LIMIT);setStatus('ready');
    }catch{if(token===generation.current){setStatus('error');setError('Availability could not be verified. Refresh before changing your schedule.');}}
  },[user.id]);
  useEffect(()=>{void refresh();return()=>{generation.current++;};},[refresh]);
  const ready=status==='ready'&&!truncated&&!error;
  const legacyActive=slots.some(s=>s.is_available===true&&!weeklySast(s));
  const start=()=>{
    if(!ready||busy.current||attempt.current)return false;
    busy.current=true;setSaving(true);setError(null);return true;
  };
  const finish=()=>{busy.current=false;setSaving(false);};
  const unconfirmed=()=>{
    setStatus('error');setError('We could not confirm the change. Refresh your schedule before retrying.');setSlots([]);
    if(!attempt.current){setMode(null);setEditing(null);setForm(initial);}
  };
  const candidateRows=useMemo(()=>{
    if(mode==='bulk')return halfHourIntervals(form.day_of_week,form.start_time,form.end_time);
    if(mode==='copy'&&copyFrom!==copyTo){
      return slots.filter(s=>s.day_of_week===copyFrom&&s.is_available===true&&weeklySast(s)&&validInterval(s.day_of_week,s.start_time,s.end_time)).map(s=>({day_of_week:copyTo,start_time:displayTime(s.start_time),end_time:displayTime(s.end_time),is_available:true,notes:s.notes||null}));
    }
    return [];
  },[mode,form,copyFrom,copyTo,slots]);
  const usableRows=useMemo(()=>{
    const accepted=[];
    for(const row of candidateRows){if(!intervalConflict([...slots,...accepted],row.day_of_week,row.start_time,row.end_time))accepted.push(row);}
    return accepted;
  },[candidateRows,slots]);
  const submitRows=async(rows)=>{
    if(!start())return;
    if(!rows.length||rows.length+slots.length>LIMIT||legacyActive){finish();toast.error('Choose a valid interval within the display limit. Pause legacy active schedules before adding slots.');return;}
    const request=rows.map(row=>({...row,id:crypto.randomUUID(),tutor_email:user.email,tutor_id:user.id,timezone:'Africa/Johannesburg',recurrence_type:'weekly'}));
    attempt.current=request;setPending(true);
    await sendInsert(request);
  };
  const sendInsert=async(request)=>{
    try{
      const {data,error:dbError}=await supabase.from('tutor_availability').insert(request).select(FIELDS).abortSignal(deadline());
      if(dbError||!Array.isArray(data)||data.length!==request.length||request.some(row=>!data.some(s=>s.id===row.id)))throw Error('Unconfirmed');
      attempt.current=null;setPending(false);setMode(null);setForm(initial);toast.success('Availability saved.');await refresh();
    }catch{unconfirmed();}finally{finish();}
  };
  const retryInsert=async()=>{
    if(!attempt.current||busy.current||status!=='ready'||error||truncated||legacyActive)return;
    // Refuse retry if another active interval now overlaps the original request.
    if(attempt.current.some(row=>intervalConflict(slots,row.day_of_week,row.start_time,row.end_time))){
      setError('The schedule changed. Review slots before creating another.');return;
    }
    busy.current=true;setSaving(true);await sendInsert(attempt.current);
  };
  const updateSlot=async(slot,patch)=>{
    if(!start())return;
    try{
      let query=supabase.from('tutor_availability').update(patch).eq('id',slot.id).eq('tutor_id',user.id);
      query=slot.updated_at==null?query.is('updated_at',null):query.eq('updated_at',slot.updated_at);
      const {data,error:dbError}=await query.select(FIELDS).abortSignal(deadline()).maybeSingle();
      if(dbError||data?.id!==slot.id)throw Error('Unconfirmed');
      setMode(null);setEditing(null);setForm(initial);toast.success('Availability updated.');await refresh();
    }catch{unconfirmed();}finally{finish();}
  };
  const removeSlot=async slot=>{
    // Exact owned deletion remains available to reduce an oversized schedule.
    if(status!=='ready'||error||busy.current||attempt.current)return;
    busy.current=true;setSaving(true);
    try{
      let query=supabase.from('tutor_availability').delete().eq('id',slot.id).eq('tutor_id',user.id);
      query=slot.updated_at==null?query.is('updated_at',null):query.eq('updated_at',slot.updated_at);
      const {data,error:dbError}=await query.select('id').abortSignal(deadline()).maybeSingle();
      if(dbError||data?.id!==slot.id)throw Error('Unconfirmed');
      toast.success('Availability removed.');await refresh();
    }catch{unconfirmed();}finally{finish();}
  };
  const saveForm=()=>{
    if(!validInterval(form.day_of_week,form.start_time,form.end_time)||form.notes.length>300){toast.error('Choose a weekday and valid start/end time. Notes must be 300 characters or less.');return;}
    if(form.is_available&&(legacyActive||intervalConflict(slots,form.day_of_week,form.start_time,form.end_time,editing?.id))){toast.error('This overlaps another available slot. Choose a different time.');return;}
    const row={...form,start_time:displayTime(form.start_time),end_time:displayTime(form.end_time),notes:form.notes.trim()||null};
    if(editing)void updateSlot(editing,row);else void submitRows([row]);
  };
  const toggle=slot=>{
    if(slot.is_available!==true&&(!weeklySast(slot)||legacyActive||intervalConflict(slots,slot.day_of_week,slot.start_time,slot.end_time,slot.id))){toast.error('This time overlaps another available slot.');return;}
    void updateSlot(slot,{is_available:slot.is_available!==true});
  };
  const openMode=next=>{setMode(next);setEditing(null);setForm(initial);};
  const blocked=!ready||saving||pending;
  const addBlocked=blocked||legacyActive;
  return <Card className="border-border min-w-0">
    <CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base flex items-center gap-2"><Calendar className="w-4 h-4"/> My availability</CardTitle><Button variant="outline" size="sm" disabled={saving||status==='loading'} onClick={refresh}><RefreshCw className="w-4 h-4 mr-1"/> Refresh</Button></div>
      <p className="text-sm text-muted-foreground">Weekly preferences in South African time (SAST). These do not automatically approve or prevent booking requests. Review requests before confirming a session.</p>
    </CardHeader>
    <CardContent className="space-y-4">
      {status==='loading'&&<p role="status" className="flex gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Checking availability…</p>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {status==='ready'&&legacyActive&&<p role="alert" className="text-sm">An active legacy slot has a different or unspecified schedule type/timezone. Pause or remove it before creating new weekly SAST preferences.</p>}
      {status==='ready'&&truncated&&<p role="alert" className="text-sm">Showing the first 500 slots. Remove unused slots and refresh before adding or editing.</p>}
      {status==='ready'&&pending&&<div className="space-y-2"><p role="status">A previous save is unconfirmed. Refresh before retrying the same request.</p><Button disabled={saving||!!error||truncated} onClick={retryInsert}>Retry same slots</Button><Button variant="outline" disabled={saving} onClick={()=>{attempt.current=null;setPending(false);setMode(null);void refresh();}}>Leave save unconfirmed</Button></div>}
      <div className="flex gap-2 flex-wrap"><Button size="sm" disabled={addBlocked} onClick={()=>openMode('single')}><Plus className="w-4 h-4 mr-1"/> Add slot</Button><Button size="sm" variant="outline" disabled={addBlocked} onClick={()=>openMode('bulk')}>Bulk add 30-min slots</Button><Button size="sm" variant="outline" disabled={addBlocked} onClick={()=>openMode('copy')}>Copy day</Button></div>
      {mode&&!pending&&<div className="rounded-lg border p-3 space-y-3">
        {mode==='copy'?<><label className="block text-sm">Copy from<select className="block w-full border rounded p-2 bg-background" value={copyFrom} onChange={e=>setCopyFrom(e.target.value)}>{WEEKDAYS.map(d=><option key={d}>{d}</option>)}</select></label><label className="block text-sm">Copy to<select className="block w-full border rounded p-2 bg-background" value={copyTo} onChange={e=>setCopyTo(e.target.value)}>{WEEKDAYS.map(d=><option key={d}>{d}</option>)}</select></label></>:<><label className="block text-sm">Weekday<select className="block w-full border rounded p-2 bg-background" value={form.day_of_week} onChange={e=>setForm(f=>({...f,day_of_week:e.target.value}))}>{WEEKDAYS.map(d=><option key={d}>{d}</option>)}</select></label><div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><label className="text-sm">Start time (SAST)<Input type="time" value={form.start_time} onChange={e=>setForm(f=>({...f,start_time:e.target.value}))} /></label><label className="text-sm">End time (SAST)<Input type="time" value={form.end_time} onChange={e=>setForm(f=>({...f,end_time:e.target.value}))}/></label></div>{mode==='single'&&<label className="block text-sm">Private note (optional)<Input maxLength={300} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))}/></label>}</>}
        {mode!=='single'&&<p className="text-sm">{usableRows.length} non-overlapping slots to add; {candidateRows.length-usableRows.length} overlap(s) skipped. {mode==='bulk'?'Use half-hour start/end boundaries.':''}</p>}
        <div className="flex gap-2"><Button disabled={addBlocked||(mode!=='single'&&!usableRows.length)} onClick={()=>mode==='single'?saveForm():void submitRows(usableRows)}>{editing?'Save changes':mode==='single'?'Save slot':'Save slots'}</Button><Button variant="outline" disabled={saving} onClick={()=>setMode(null)}>Cancel</Button></div>
      </div>}
      {status==='ready'&&<><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{WEEKDAYS.map(day=><div key={day} className="rounded border p-2"><p className="text-xs text-muted-foreground">{day}</p><p className="text-sm font-medium">{slots.filter(s=>s.day_of_week===day&&s.is_available===true).length} available preferences</p></div>)}</div>
      {!slots.length&&<p className="text-sm text-muted-foreground">No availability preferences set yet.</p>}
      {WEEKDAYS.map(day=>{const rows=slots.filter(s=>s.day_of_week===day);return rows.length?<section key={day} aria-label={day} className="space-y-2"><h3 className="font-semibold text-sm">{day}</h3>{rows.map(slot=><div key={slot.id} className="border rounded-lg p-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"><div className="min-w-0"><p className="text-sm font-medium">{displayTime(slot.start_time)} – {displayTime(slot.end_time)} {weeklySast(slot)?'SAST':'(legacy schedule)'}</p><Badge variant="outline">{slot.is_available===true?'Available preference':'Unavailable preference'}</Badge>{slot.notes&&<p className="text-xs text-muted-foreground break-words">{slot.notes}</p>}</div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={addBlocked||!weeklySast(slot)} onClick={()=>{setEditing(slot);setMode('single');setForm({day_of_week:slot.day_of_week,start_time:displayTime(slot.start_time),end_time:displayTime(slot.end_time),notes:slot.notes||'',is_available:slot.is_available===true});}}>Edit</Button><Button size="sm" variant="outline" disabled={blocked||(slot.is_available!==true&&(legacyActive||!weeklySast(slot)))} onClick={()=>toggle(slot)}>{slot.is_available===true?'Pause':'Enable'}</Button><Button size="sm" variant="outline" disabled={saving||pending||!!error} onClick={()=>removeSlot(slot)}>Remove</Button></div></div>)}</section>:null;})}</>}
    </CardContent>
  </Card>;
}
