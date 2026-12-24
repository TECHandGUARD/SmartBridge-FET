import {useCallback,useEffect,useState,useRef} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
const jobNames={study:'Study reminders','session-24h':'Session reminders (24 hours)','session-1h':'Session reminders (1 hour)',nbt:'NBT reminders',deadlines:'Application deadlines',subscriptions:'Subscription expiry','weekly-parents':'Weekly parent reports',alerts:'Administrator alerts'};
const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})+' SAST':'Not recorded';
const count=n=>typeof n==='string'&&/^\d+$/.test(n)?Number(n):n;
function validated(data){
 if(!data||typeof data.monitoring_configured!=='boolean'||typeof data.scheduler_ready!=='boolean'||!Array.isArray(data.jobs)||data.jobs.length>100||data.jobs.some(j=>typeof j.key!=='string'||typeof j.enabled!=='boolean')||new Set(data.jobs.map(j=>j.key)).size!==data.jobs.length)throw Error('Protected operations response not verified.');
 const failures=count(data.recent_errors);
 return {...data,recent_errors:Number.isSafeInteger(failures)&&failures>=0?failures:null,events:Array.isArray(data.events)?data.events.slice(0,20):data.events===null?[]:null};
}
export default function OperationsPanel(){const {user}=useAuth();return user?.id?<OperationsWorkspace key={user.id} actor={user.id}/>:null;}
function OperationsWorkspace({actor}){
 const [status,setStatus]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[saving,setSaving]=useState(''),[loading,setLoading]=useState(true);const generation=useRef(0),lock=useRef(false);
 const fetchStatus=useCallback(async()=>{const {data,error}=await withTimeout(supabase.functions.invoke('operations-status',{body:{}}));if(error)throw error;return validated(data);},[]);
 const load=useCallback(async()=>{const run=++generation.current;setStatus(null);setError('');setLoading(true);try{const result=await fetchStatus();if(run===generation.current)setStatus(result);}catch{if(run===generation.current)setError('Operations status unavailable. Refresh before relying on scheduler information.');}finally{if(run===generation.current)setLoading(false);}},[fetchStatus]);
 useEffect(()=>{load();return()=>{++generation.current;};},[load]);
 const toggle=async(job)=>{
  if(lock.current||loading||!status||!job.enabled&&!status.scheduler_ready)return;
  const next=!job.enabled;if(!window.confirm(next?'Enable this scheduled job? It may send operational notifications or perform scheduled account work. Confirm its configuration and budget first.':'Disable this scheduled job? Its normal automated reminders or account maintenance may pause.'))return;
  lock.current=true;setSaving(job.key);setNotice('');setError('');
  try{const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==actor)throw Error('Administrator account changed.');
   const before=await fetchStatus();setStatus(before);
   if(before.jobs.find(j=>j.key===job.key)?.enabled!==job.enabled||next&&!before.scheduler_ready)throw Error('Job or scheduler settings changed. Review the current status.');
   const changed=await withTimeout(supabase.functions.invoke('operations-status',{body:{action:'set-job',job_key:job.key,enabled:next}})).catch(error=>({error,data:null}));
   let returned=null;try{if(!changed.error)returned=validated(changed.data);}catch{/* verify separately */}
   const current=await fetchStatus();setStatus(current);
   if(current.jobs.find(j=>j.key===job.key)?.enabled!==next)throw Error('Job setting was not verified. Review the current status.');
   setNotice(returned?.jobs.find(j=>j.key===job.key)?.enabled===next?'Job setting recorded. This is not proof of a successful run.':'Current setting matches; the individual response could not be verified. Do not repeat the action.');
  }catch(e){setError(e.message||'Job setting not verified.');}
  finally{lock.current=false;setSaving('');}
 };
 return <section aria-label="Platform operations" className="space-y-4"><div className="flex flex-wrap justify-between gap-2"><h2 className="text-xl font-bold">Operations</h2><Button variant="outline" disabled={loading||!!saving} onClick={load}>Refresh</Button></div>
 <p className="text-sm text-muted-foreground">Settings and recorded operational events are not an uptime guarantee. <Link to="/admin/security" className="underline">Verify your authenticator</Link> before changing protected settings.</p>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{loading?<p role="status">Checking operations…</p>:status?<>
 <p>Server monitoring: {status.monitoring_configured?'configured':'not configured'}. Scheduler: {status.scheduler_ready?'configured':'not configured'}. Recorded failures in the last day: {status.recent_errors??'Not verified'}.</p>
 <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left p-2">Job</th><th className="text-left p-2">Status</th><th className="text-left p-2">Last completed</th><th className="p-2">Action</th></tr></thead><tbody>{status.jobs.map(job=><tr key={job.key}><td className="p-2">{jobNames[job.key]||job.key}</td><td className="p-2">{job.enabled?job.status||'No verified run':'Disabled'}</td><td className="p-2">{date(job.last_finished)}</td><td className="p-2"><Button size="sm" variant="outline" disabled={!!saving||(!job.enabled&&!status.scheduler_ready)} onClick={()=>toggle(job)}>{job.enabled?'Disable':'Enable'}</Button></td></tr>)}</tbody></table></div>
 <h3 className="font-bold">Recent events (latest 20)</h3>{status.events===null?<p>Operational events not verified.</p>:status.events.length?<ul className="space-y-1">{status.events.map((event,index)=><li key={index} className="text-sm break-words">{String(event?.source||'Unknown')}: {String(event?.code||'Unknown')} {event?.http_status??''} · {date(event?.created_at)}</li>)}</ul>:<p>No events in the loaded sample. This does not prove every service is healthy.</p>}
 </>:null}</section>;
}
