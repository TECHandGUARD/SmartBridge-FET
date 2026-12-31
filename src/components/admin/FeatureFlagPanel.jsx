import {useState,useEffect,useRef,useCallback} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {featureAccessQueryKey} from '@/hooks/useFeatureFlags';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Badge} from '@/components/ui/badge';
import {Switch} from '@/components/ui/switch';
import {Label} from '@/components/ui/label';
import {Loader2,Lock,Unlock,Plus,X} from 'lucide-react';
import {toast} from 'sonner';
import {loadStudyImageMode} from '@/components/study/StudyImages';
// This finance control deliberately uses the same audited server RPC as Study moderation.
// Generic per-email overrides must never bypass the organization-wide image lock.
function StudyRoomImageFeature() {
  const [mode, setMode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const load = async () => {
    setLoading(true);
    try { setMode(await loadStudyImageMode()); }
    catch { setMode(null); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async event => {
    event.preventDefault();
    if (decision === null || !reason.trim() || saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('set_study_image_controls', {
        allow_uploads: decision, allow_peer_reads: decision, reason: reason.trim()
      });
      if (error || data !== true) throw new Error('Image control was not saved.');
      setDecision(null);
      setReason('');
      await load();
      toast.success('Study Room image feature updated');
    } catch {
      toast.error('Could not update image sharing. Check administrator access and retry.');
    } finally { setSaving(false); }
  };
  const canManage = mode && Object.hasOwn(mode, 'reserved_bytes');
  const status = mode ? (mode.uploads_enabled && mode.peer_reads_enabled ? 'Active' : !mode.uploads_enabled && !mode.peer_reads_enabled ? 'Locked' : 'Partially restricted') : 'Unavailable';
  return <Card><CardContent className="p-4 space-y-3">
    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-sm">Study Room Image Sharing</h3>{!loading && <Badge variant="outline">{status}</Badge>}</div>
    <p className="text-xs text-muted-foreground">Global financial and safety control. Locking stops new image uploads and learner downloads, not text conversations. Authorized moderators retain evidence; previously downloaded images cannot be recalled.</p>
    {loading ? <p role="status">Checking image controls…</p> : !mode ? <p role="alert" className="text-xs">Image controls are unavailable. Refresh after the Study Room backend is ready.</p> : <>
      <p className="text-xs">Uploads: {mode.uploads_enabled ? 'Enabled' : 'Paused'} · Learner image viewing: {mode.peer_reads_enabled ? 'Enabled' : 'Paused'}</p>
      {canManage && <p className="text-xs text-muted-foreground">Reserved: {(Number(mode.reserved_bytes)/1000000).toFixed(2)} MB / 100 MB pilot. Reserved storage is not the monthly transfer allowance.</p>}
      {!canManage && <p className="text-xs">Full administrator access is required to change this feature.</p>}
      {canManage && (decision === null ? <div className="flex flex-wrap gap-2">
        {status !== 'Locked' && <Button type="button" variant="outline" size="sm" onClick={() => {setDecision(false);setReason('');}}>Lock image sharing</Button>}
        {status !== 'Active' && <Button type="button" variant="outline" size="sm" onClick={() => {setDecision(true);setReason('');}}>Unlock image sharing</Button>}
        <Button type="button" variant="ghost" size="sm" onClick={() => void load()}>Refresh image status</Button>
      </div> : <form onSubmit={save} className="space-y-2">
        <Label htmlFor="study-image-feature-reason">Reason for feature change</Label>
        <Input id="study-image-feature-reason" required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} disabled={saving} placeholder="e.g. Review company transfer allowance"/>
        <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setDecision(null)}>Cancel feature change</Button><Button type="submit" size="sm" disabled={saving || !reason.trim()}>{decision ? 'Confirm unlock' : 'Confirm lock'}</Button></div>
      </form>)}
    </>}
    {!loading && !mode && <Button type="button" variant="outline" size="sm" onClick={() => void load()}>Retry image controls</Button>}
  </CardContent></Card>;
}

const DEFAULT_FEATURES = [{
  feature_key: 'quiz',
  label: 'Practice Quizzes',
  description: 'AI-generated quizzes for students',
  is_enabled: true
}, {
  feature_key: 'study_rooms',
  label: 'Group Study Rooms',
  description: 'Collaborative study room boards',
  is_enabled: true
}, {
  feature_key: 'tutors',
  label: 'Tutor Booking',
  description: 'Students can browse and book tutors',
  is_enabled: true
}, {
  feature_key: 'forum',
  label: 'Community Forum',
  description: 'Signed-in community discussion forum',
  is_enabled: true
}, {
  feature_key: 'resources_library',
  label: 'Resources Library',
  description: 'Download study materials and CAPS docs',
  is_enabled: true
}, {
  feature_key: 'video_lessons',
  label: 'Video Lessons',
  description: 'Video lesson library',
  is_enabled: true
}, {
  feature_key: 'opportunities',
  label: 'Student Opportunities',
  description: 'University applications, bursaries, NBT',
  is_enabled: true
}, {
  feature_key: 'ai_assistant',
  label: 'AI Assistant',
  description: 'AI study and opportunities assistant chat',
  is_enabled: true
}, {
  feature_key: 'bursaries',
  label: 'Bursary Finder',
  description: 'Bursary search and recommendations',
  is_enabled: true
}, {
  feature_key: 'tutor_dashboard',
  label: 'Tutor Dashboard',
  description: 'Full tutor management dashboard',
  is_enabled: true
}, {
  feature_key: 'parent_dashboard',
  label: 'Parent Dashboard',
  description: 'Parent child-monitoring dashboard',
  is_enabled: true
}, {
  feature_key: 'counselor_dashboard',
  label: 'Counselor Dashboard',
  description: 'School counselor portal',
  is_enabled: true
}, {
  feature_key: 'premium_upgrade',
  label: 'Premium Upgrade',
  description: 'Allow users to upgrade to premium',
  is_enabled: true
}];

// Only Opportunities is wired end-to-end to FeatureAccessGate and restrictive
// catalogue RLS in 20261119010000_secure_feature_access.sql. Do not present
// unconnected rows as security controls or save a pretend lock.
const supported=DEFAULT_FEATURES.find(f=>f.feature_key==='opportunities');
const fields='id,feature_key,label,description,is_enabled,locked_message,disabled_for_emails,enabled_for_emails,updated_at';
const normalizeEmail=raw=>raw.trim().toLowerCase();
const emailLooksValid=value=>/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)&&value.length<=254;
function draftFrom(flag){return {locked_message:flag.locked_message||'',disabled_for_emails:[...(flag.disabled_for_emails||[])],enabled_for_emails:[...(flag.enabled_for_emails||[])]};}
export default function FeatureFlagPanel(){
 const {user}=useAuth();
 return <FeatureControls key={(user?.id||'signed-out')+':'+(user?.role||'')} />;
}
function FeatureControls(){
 const qc=useQueryClient();
 const [flag,setFlag]=useState(null),[draft,setDraft]=useState(null);
 const [state,setState]=useState('loading'),[saving,setSaving]=useState(false),[failure,setFailure]=useState('');
 const [entries,setEntries]=useState({enabled_for_emails:'',disabled_for_emails:''});
 const generation=useRef(0),mounted=useRef(false),writing=useRef(false);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;++generation.current;};},[]);
 const load=useCallback(async()=>{
  const version=++generation.current;setState('loading');setFailure('');
  try{
   const {data,error}=await withTimeout(supabase.from('feature_toggles').select(fields).eq('feature_key','opportunities').maybeSingle(),10000);
   if(error||(data!==null&&(data?.feature_key!=='opportunities'||typeof data.is_enabled!=='boolean'||!data.id||
    ![data.disabled_for_emails,data.enabled_for_emails].every(v=>v===null||Array.isArray(v)&&v.every(x=>typeof x==='string')))))throw new Error('Settings unavailable');
   if(version!==generation.current)return;
   const value=data||{...supported,locked_message:'',disabled_for_emails:[],enabled_for_emails:[]};
   setFlag(value);setDraft(draftFrom(value));setState('ready');
  }catch{if(version===generation.current){setFlag(null);setDraft(null);setState('error');}}
 },[]);
 useEffect(()=>{void load();return ()=>{++generation.current;};},[load]);
 const save=async changes=>{
  if(state!=='ready'||!flag||writing.current)return;
  writing.current=true;setSaving(true);setFailure('');
  try{
   const update={...changes,updated_at:new Date().toISOString()};
   let result;
   if(flag.id){
    let query=supabase.from('feature_toggles').update(update).eq('id',flag.id).eq('feature_key','opportunities');
    query=flag.updated_at?query.eq('updated_at',flag.updated_at):query.is('updated_at',null);
    result=await withTimeout(query.select(fields).maybeSingle(),10000);
   }else{
    result=await withTimeout(supabase.from('feature_toggles').insert({...supported,...draftFrom(flag),...update}).select(fields).single(),10000);
   }
   const {data,error}=result;
   if(error||!data?.id||data.feature_key!=='opportunities'||Object.entries(changes).some(([k,v])=>JSON.stringify(data[k])!==JSON.stringify(v)))throw new Error('Settings not confirmed');
   if(!mounted.current)return;
   setFlag(data);setDraft(previous=>({...previous,...Object.fromEntries(Object.keys(changes).filter(k=>k in previous).map(k=>[k,data[k]]))}));
   void qc.invalidateQueries({queryKey:featureAccessQueryKey});
   toast.success('Opportunities settings saved');
  }catch{
   if(mounted.current){setFailure('The change could not be confirmed. Reload the current settings before trying again.');setState('unconfirmed');}
  }finally{writing.current=false;if(mounted.current)setSaving(false);}
 };
 const addEmail=field=>{
  const email=normalizeEmail(entries[field]);
  if(!emailLooksValid(email)){toast.error('Enter a valid email address.');return;}
  const other=field==='enabled_for_emails'?'disabled_for_emails':'enabled_for_emails';
  if(draft[other].some(x=>normalizeEmail(x)===email)){toast.error('Remove this address from the other list first. A block takes priority.');return;}
  setDraft(previous=>({...previous,[field]:previous[field].some(x=>normalizeEmail(x)===email)?previous[field]:[...previous[field],email]}));
  setEntries(previous=>({...previous,[field]:''}));
 };
 const removeEmail=(field,email)=>setDraft(previous=>({...previous,[field]:previous[field].filter(x=>x!==email)}));
 const dirtyMessage=flag&&draft&&draft.locked_message!==(flag.locked_message||'');
 const dirtyOverrides=flag&&draft&&['enabled_for_emails','disabled_for_emails'].some(k=>JSON.stringify(draft[k])!==JSON.stringify(flag[k]||[]));
 const disabled=saving||state!=='ready';
 return <section aria-label="Feature access controls" className="space-y-4 min-w-0">
  <div className="rounded-lg border p-3 text-sm space-y-1"><p className="font-semibold">Access controls checked against the application and database</p><p>Opportunities is connected to its release gate and protected catalogue. Study Room image sharing has its own server-enforced financial control. Other switches are not yet connected end to end, so changing them would not guarantee access is locked.</p></div>
  {state==='loading'?<div role="status" className="flex items-center gap-2 py-4"><Loader2 className="h-5 w-5 animate-spin"/>Loading access settings…</div>:state==='error'?<Card><CardContent className="py-4 space-y-2"><p role="alert">Access settings could not be loaded. No default status is assumed.</p><Button variant="outline" onClick={load}>Retry settings</Button></CardContent></Card>:flag&&draft&&<Card className="min-w-0">
   <CardHeader className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="text-lg">Student Opportunities</CardTitle><Badge variant="outline">Connected access control</Badge></div>
   <p className="text-sm text-muted-foreground">The default applies to eligible accounts. Premium or trial access and role requirements still apply. Specific user blocks take precedence over allows.</p>
   <div className="flex flex-wrap gap-3 items-center"><Badge variant="outline">{flag.is_enabled?<Unlock className="h-4 w-4 mr-1"/>:<Lock className="h-4 w-4 mr-1"/>}{flag.is_enabled?'Default enabled':'Default locked'}</Badge><Switch aria-label="Default Opportunities access" checked={flag.is_enabled} disabled={disabled} onCheckedChange={value=>void save({is_enabled:value})}/>{saving&&<Loader2 className="w-4 h-4 animate-spin"/>}</div>
   {!flag.id&&<p className="text-xs text-muted-foreground">No saved override. The verified server default is enabled.</p>}
   </CardHeader>
   <CardContent className="space-y-4 min-w-0">
    {failure&&<div role="alert" className="rounded border p-3 space-y-2"><p>{failure}</p><Button variant="outline" onClick={load}>Reload current settings</Button></div>}
    <div className="space-y-2"><Label htmlFor="opportunity-lock-message">Message shown when access is locked</Label><Input id="opportunity-lock-message" maxLength={500} disabled={disabled} value={draft.locked_message} onChange={e=>setDraft(prev=>({...prev,locked_message:e.target.value}))}/><Button variant="outline" disabled={disabled||!dirtyMessage} onClick={()=>void save({locked_message:draft.locked_message})}>Save message</Button></div>
    <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
     {['disabled_for_emails','enabled_for_emails'].map(field=><div key={field} className="space-y-2"><Label htmlFor={'opportunity-'+field}>{field==='disabled_for_emails'?'Block specific users':'Allow specific users'}</Label><div className="flex gap-2"><Input id={'opportunity-'+field} type="email" placeholder="name@example.com" className="min-w-0" value={entries[field]} disabled={disabled} onChange={e=>setEntries(prev=>({...prev,[field]:e.target.value}))} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addEmail(field);}}}/><Button variant="outline" disabled={disabled} aria-label={field==='disabled_for_emails'?'Add blocked user':'Add allowed user'} onClick={()=>addEmail(field)}><Plus className="h-4 w-4"/></Button></div>
      <ul className="space-y-1">{draft[field].map(email=><li key={email} className="flex flex-wrap items-center justify-between gap-2 rounded border px-2 py-1 text-xs"><span className="break-all">{email}</span><Button type="button" size="icon" variant="ghost" disabled={disabled} aria-label={'Remove '+email} onClick={()=>removeEmail(field,email)}><X className="h-4 w-4"/></Button></li>)}</ul>
     </div>)}
    </div>
    <Button disabled={disabled||!dirtyOverrides} onClick={()=>void save({enabled_for_emails:draft.enabled_for_emails,disabled_for_emails:draft.disabled_for_emails})}>Save user overrides</Button>
   </CardContent>
  </Card>}
  <StudyRoomImageFeature/>
  <Card><CardHeader><CardTitle className="text-lg">Controls awaiting server enforcement</CardTitle><p className="text-sm text-muted-foreground">These are not currently verified security controls. Existing settings are preserved; no unsupported switch is changed here.</p></CardHeader><CardContent><ul className="grid gap-3 sm:grid-cols-2">{DEFAULT_FEATURES.filter(f=>f.feature_key!=='opportunities').map(f=><li key={f.feature_key} className="min-w-0 rounded border p-3"><p className="font-medium text-sm">{f.label}</p><Badge variant="secondary" className="mt-1 whitespace-normal">Not connected to access enforcement</Badge></li>)}</ul><p className="mt-3 text-xs text-muted-foreground">Any additional stored custom switches remain unchanged and require verification before they are used as access controls.</p></CardContent></Card>
 </section>;
}
