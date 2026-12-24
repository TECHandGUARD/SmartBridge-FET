import {useEffect,useState} from 'react';
import {BookOpen,Loader2} from 'lucide-react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {sastDate,shiftDate} from '@/lib/learner-study-activity';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
const LIMIT=1000;
// Administrative activity sample, not an academic ranking or contact list.
export default function StudentLeaderboard(){
 /** @typedef {{status:'loading'}|{status:'error'}|{status:'ready',start:string,today:string,count:number,learners:number,subjects:[string,number][],capped:boolean}} ActivityState */
 const [state,setState]=useState(/** @type {ActivityState} */({status:'loading'}));
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const abort=new AbortController();setState({status:'loading'});
  (async()=>{try{
   const today=sastDate(),start=shiftDate(today,-29);
   const {data,error}=await withTimeout(supabase.from('study_sessions').select('student_id,subject,date').eq('is_completed',true).gte('date',start).lte('date',today).order('date',{ascending:false}).order('id',{ascending:false}).limit(LIMIT).abortSignal(abort.signal),10000);
   if(error||!Array.isArray(data)||data.some(row=>typeof row.student_id!=='string'||!row.student_id||typeof row.subject!=='string'||!row.subject||typeof row.date!=='string'||row.date<start||row.date>today))throw new Error('Activity unavailable');
   if(abort.signal.aborted)return;
   // Only aggregate counts survive the request; no learner names or emails.
   const subjectCounts=new Map(),learners=new Set();
   for(const row of data){learners.add(row.student_id);subjectCounts.set(row.subject,(subjectCounts.get(row.subject)||0)+1);}
   setState({status:'ready',start,today,count:data.length,learners:learners.size,subjects:[...subjectCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),capped:data.length===LIMIT});
  }catch{if(!abort.signal.aborted)setState({status:'error'});}})();
  return()=>abort.abort();
 },[attempt]);
 return <Card className="min-w-0"><CardHeader><CardTitle className="font-playfair flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary"/>Learner study activity</CardTitle><p className="text-sm text-muted-foreground">Completed study logs in the last 30 days, not academic performance, time studied, or exam marks. No individual learner rankings.</p></CardHeader>
  <CardContent>
   {state.status==='loading'?<p role="status" className="flex items-center gap-2 py-4"><Loader2 className="h-5 w-5 animate-spin"/>Loading study activity…</p>:state.status==='error'?<div role="alert" className="space-y-2"><p>Study activity could not be loaded. Totals are unavailable.</p><Button variant="outline" onClick={()=>setAttempt(n=>n+1)}>Retry activity</Button></div>:<>
    <p className="text-xs text-muted-foreground">{state.start} to {state.today} (SAST). {state.capped?'Showing the most recent 1,000 completed logs. Counts are for this sample only.':'Counts reflect the loaded records in this period.'}</p>
    <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">{[['Completed logs',state.count],['Learners in sample',state.learners],['Subjects in sample',state.subjects.length]].map(([label,value])=><div key={label} className="rounded border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-2xl font-bold">{value}</dd></div>)}</dl>
    {state.count===0?<p role="status" className="py-4">No completed study logs in this period.</p>:<ul className="mt-4 space-y-2">{state.subjects.map(([name,count])=><li key={name} className="flex justify-between gap-3 text-sm border-b pb-2"><span className="break-words">{name}</span><span className="shrink-0">{count} {count===1?'log':'logs'}</span></li>)}</ul>}
   </>}
  </CardContent>
 </Card>;
}
