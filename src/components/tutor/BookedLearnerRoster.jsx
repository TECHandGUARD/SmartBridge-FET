import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
const LIMIT=200;
const FIELDS='id,tutor_id,student_id,student_name,subject,date,status';
export default function BookedLearnerRoster({user}){return user?.id?<Roster key={user.id+':'+user.role} userId={user.id}/>:null;}
function Roster({userId}){
 const [state,setState]=useState('loading'),[rows,setRows]=useState([]),[capped,setCapped]=useState(false),[search,setSearch]=useState('');const generation=useRef(0);
 const load=useCallback(async()=>{
  const run=++generation.current;setState('loading');setRows([]);setCapped(false);
  try{const {data,error}=await supabase.from('tutor_bookings').select(FIELDS).eq('tutor_id',userId).in('status',['confirmed','completed']).order('date',{ascending:false}).order('id').limit(LIMIT+1).abortSignal(AbortSignal.timeout(12000)).retry(false);
   if(error||!Array.isArray(data)||data.length>LIMIT+1||data.some(b=>!b?.id||b.tutor_id!==userId||!['confirmed','completed'].includes(b.status))||new Set(data.map(b=>b.id)).size!==data.length)throw Error('Unavailable');
   if(run===generation.current){setRows(data.slice(0,LIMIT));setCapped(data.length>LIMIT);setState('ready');}}
  catch{if(run===generation.current)setState('error');}
 },[userId]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 const learners=useMemo(()=>{const map=new Map();for(const b of rows){if(!b.student_id)continue;let x=map.get(b.student_id);if(!x){x={id:b.student_id,name:b.student_name?.trim()||'Booked learner',subjects:new Set(),confirmed:0,completed:0,lastRecorded:b.date||null};map.set(b.student_id,x);}if(b.subject)x.subjects.add(b.subject);if(b.status==='confirmed')x.confirmed++;else x.completed++;}return [...map.values()];},[rows]);
 const visible=learners.filter(x=>[x.name,...x.subjects].some(v=>v.toLowerCase().includes(search.trim().toLowerCase())));
 return <section aria-label="Booked learners" className="space-y-4 min-w-0"><Card className="min-w-0"><CardHeader className="px-3 sm:px-6"><CardTitle>My booked learners</CardTitle><p className="text-sm text-muted-foreground">A limited roster from your own confirmed and completed bookings, grouped by learner identifier, not email address. No private learner profiles, school records, contact details or sensitive tutor notes are accessed. Counts describe recorded sessions only, not attendance or academic mastery.</p></CardHeader><CardContent className="space-y-3 px-3 sm:px-6"><Button variant="outline" disabled={state==='loading'} onClick={load}>Refresh booked learners</Button>{state==='loading'&&<p role="status">Checking your booked learners…</p>}{state==='error'&&<p role="alert">The booked learner roster could not be verified.</p>}{state==='ready'&&<><p className="text-sm">{learners.length} linked learners in the latest {rows.length} confirmed/completed booking records{capped?' (sample capped at 200)':''}.</p>{rows.some(r=>!r.student_id)&&<p className="text-xs">Some older bookings have no verified learner identifier and are excluded from this roster.</p>}<label className="block text-sm">Find a booked learner<Input aria-label="Find a booked learner" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Booking display name or subject"/></label></>}</CardContent></Card>
 {state==='ready'&&(!visible.length?<p role="status" className="text-sm">No matching linked learners in this loaded sample.</p>:<div className="grid gap-3 md:grid-cols-2">{visible.map(x=><Card key={x.id} className="min-w-0"><CardContent className="pt-4 space-y-2 text-sm break-words px-3 sm:px-6"><h3 className="font-semibold">{x.name}</h3><p>{[...x.subjects].join(', ')||'Subject not recorded'}</p><p>{x.confirmed} confirmed · {x.completed} recorded completed</p><p className="text-xs text-muted-foreground">Latest recorded date: {x.lastRecorded||'Not recorded'}</p></CardContent></Card>)}</div>)}
 <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/tutor-dashboard/bookings">Manage booking requests</Link></Button><Button asChild variant="outline"><Link to="/tutor-dashboard/lesson-planner">Open lesson planner</Link></Button></div>
 <p className="text-xs text-muted-foreground">Expanded learner notes and progress-sharing require a separately reviewed privacy and safeguarding release.</p></section>;
}
