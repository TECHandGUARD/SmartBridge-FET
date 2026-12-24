import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabase';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Settings,RefreshCw} from 'lucide-react';
const LEGACY=new Set(['ai_guardrails','ai_welcome_message','ai_suggestions','exam_term_dates']);
const CONSUMERS={
 chat_suggestions:'Chat configuration suggestions',
 chat_welcome_message:'Chat configuration welcome text',
 study_assistant_quick_prompts:'Chat configuration study prompts',
 master_tutor_guardrail:'Legacy opportunities assistant prompt (not a security boundary)',
 tutor_verification_config:'Tutor verification interface settings (not proof of verified credentials)',
 tutor_profile_config:'Tutor profile interface settings'
};
const MAX=100;
function validate(rows){
 if(!Array.isArray(rows)||rows.length>MAX+1||rows.some(r=>!r?.id||typeof r.key!=='string'||typeof r.is_active!=='boolean'||(r.label!=null&&typeof r.label!=='string'))||new Set(rows.map(r=>r.id)).size!==rows.length||new Set(rows.map(r=>r.key)).size!==rows.length)throw Error('Configuration records unavailable');
 return rows;
}
export default function SystemConfigPanel(){
 const [state,setState]=useState('loading'),[rows,setRows]=useState([]),[capped,setCapped]=useState(false);const generation=useRef(0);
 const load=useCallback(async()=>{
  const version=++generation.current;setState('loading');setRows([]);setCapped(false);
  try{const r=await supabase.from('system_configuration').select('id,key,label,is_active,updated_at').order('key').order('id').limit(MAX+1).abortSignal(AbortSignal.timeout(12000)).retry(false);
   if(r.error)throw Error('Unavailable');const result=validate(r.data);if(version===generation.current){setRows(result.slice(0,MAX));setCapped(result.length>MAX);setState('ready');}}
  catch{if(version===generation.current)setState('error');}
 },[]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 return <section aria-label="System configuration inventory" className="space-y-3 min-w-0">
 <div className="flex flex-wrap gap-2 justify-between items-center"><div className="flex items-center gap-2"><Settings className="w-5 h-5 text-primary"/><div><h3 className="font-semibold text-sm">AI & platform configuration inventory</h3><p className="text-xs text-muted-foreground">Stored settings are not proof of active runtime policy.</p></div></div><Button variant="outline" size="sm" disabled={state==='loading'} onClick={load}><RefreshCw className="w-4 h-4 mr-1"/> Refresh settings</Button></div>
 <Card><CardContent className="pt-4 text-sm space-y-2"><p className="font-medium">Read-only until each setting is verified.</p><p>Viewing this page does not create defaults or change existing records. Unverified values and switches are not editable here. Safety rules, curriculum dates and access require a tested implementation and explicit release approval.</p></CardContent></Card>
 {state==='loading'?<p role="status">Checking stored system settings…</p>:state==='error'?<div role="alert" className="rounded border p-3 space-y-2"><p>Settings could not be verified. No default values are assumed.</p><Button variant="outline" size="sm" onClick={load}>Retry settings</Button></div>:rows.length?<><p className="text-xs text-muted-foreground">Showing {capped?'first ':''}{rows.length} stored setting records; active flags describe only the database.</p>{rows.map(r=><Card key={r.id} className="min-w-0"><CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-sm break-all">{r.label||r.key}</CardTitle><Badge variant="outline">{r.is_active?'Stored active flag':'Stored inactive flag'}</Badge></div></CardHeader><CardContent className="space-y-1 text-xs"><code className="block break-all">{r.key}</code><p>{LEGACY.has(r.key)?'Legacy default; not a verified runtime control.':CONSUMERS[r.key]?CONSUMERS[r.key]+'; runtime impact requires verification.':'Custom setting; runtime consumer not verified.'}</p></CardContent></Card>)}</>:<p role="status" className="text-sm text-muted-foreground">No stored configuration records were returned. Nothing was seeded or activated.</p>}
 </section>;
}
