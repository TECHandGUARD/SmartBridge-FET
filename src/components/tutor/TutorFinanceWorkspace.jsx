import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import MoneyRequestActions,{useMoneyRequestStatuses,MoneyRequestAvailability} from '@/components/finance/MoneyRequestActions';
const LIMIT=200;
const FIELDS='id,tutor_id,booking_reference,subject,date,status,payment_status,payment_mode,amount,amount_paid,platform_fee,tutor_net,payout_status,sponsorship_allocation_id,currency';
const exactCents=v=>{if(!['number','string'].includes(typeof v)||!/^(0|[1-9]\d{0,10})(\.\d{1,2})?$/.test(String(v)))return null;const [a,b='']=String(v).split('.'),c=Number(a)*100+Number(b.padEnd(2,'0'));return Number.isSafeInteger(c)?c:null;};
const money=(c)=>Number.isSafeInteger(c)?new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(c/100):'Not verified';
const fieldValue=(b,key)=>b.currency==='ZAR'?exactCents(b[key]):null;
function sum(rows,key){const values=rows.map(b=>fieldValue(b,key));if(values.some(v=>v===null))return null;const total=values.reduce((a,b)=>a+b,0);return Number.isSafeInteger(total)?total:null;}
const livePaid=b=>b.payment_mode==='live'&&b.payment_status==='paid'&&!b.sponsorship_allocation_id;
const sponsored=b=>b.payment_status==='sponsored'||!!b.sponsorship_allocation_id;
function classification(b){if(b.payment_mode==='test'||b.payment_status==='test_paid')return 'Test — no real earnings';if(sponsored(b))return 'Sponsored session — separate funding';if(b.status==='cancelled'&&livePaid(b))return 'Cancelled with receipt — refund review separate';if(livePaid(b)&&b.status==='completed')return 'Live paid completed session';return 'Other booking / payment state';}
const transferLabel={paid:'Transfer marked recorded; bank not verified here',pending:'Payout pending',blocked:'Payout blocked',not_due:'Not due'};
export default function TutorFinanceWorkspace({user}){return user?.id?<Workspace key={user.id+':'+user.role} userId={user.id}/>:null;}
function Workspace({userId}){
 const [state,setState]=useState('loading'),[rows,setRows]=useState([]),[capped,setCapped]=useState(false),[filter,setFilter]=useState('all'),[shown,setShown]=useState(30);const generation=useRef(0);
 const load=useCallback(async()=>{
  const run=++generation.current;setState('loading');setRows([]);setCapped(false);
  try{const {data,error}=await supabase.from('tutor_bookings').select(FIELDS).eq('tutor_id',userId).order('date',{ascending:false}).order('id').limit(LIMIT+1).abortSignal(AbortSignal.timeout(12000)).retry(false);
   if(error||!Array.isArray(data)||data.length>LIMIT+1||data.some(b=>!b?.id||b.tutor_id!==userId)||new Set(data.map(b=>b.id)).size!==data.length)throw Error('Unavailable');
   if(run===generation.current){setRows(data.slice(0,LIMIT));setCapped(data.length>LIMIT);setState('ready');}}
  catch{if(run===generation.current)setState('error');}
 },[userId]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 const completed=useMemo(()=>rows.filter(b=>livePaid(b)&&b.status==='completed'),[rows]);
 const recorded=completed.filter(b=>b.payout_status==='paid'),pending=completed.filter(b=>b.payout_status==='pending'),blocked=completed.filter(b=>b.payout_status==='blocked');
 const statuses=useMoneyRequestStatuses(completed,userId);
 const filtered=rows.filter(b=>filter==='all'||filter==='live'&&livePaid(b)||filter==='test'&&(b.payment_mode==='test'||b.payment_status==='test_paid')||filter==='sponsored'&&sponsored(b));
 return <section aria-label="Tutor earnings and payout requests" className="space-y-4 min-w-0"><Card className="min-w-0"><CardHeader className="px-3 sm:px-6"><CardTitle>Earnings and payout requests</CardTitle><p className="text-sm text-muted-foreground">Amounts come from your recorded bookings, not a bank statement. Eligible Yoco payout requests are reviewed before any transfer.</p></CardHeader><CardContent className="space-y-3 px-3 sm:px-6"><Button variant="outline" disabled={state==='loading'} onClick={load}>Refresh booking amounts</Button>{state==='loading'&&<p role="status">Checking your recorded booking amounts…</p>}{state==='error'&&<p role="alert">Your financial booking records could not be verified. No totals or payout eligibility are assumed.</p>}{state==='ready'&&<><p className="text-xs text-muted-foreground">Latest {rows.length} booking records{capped?' (sample capped at 200)':''}. Gross receipts, stored net and marked transfers are separate.</p><dl className="grid grid-cols-2 lg:grid-cols-3 gap-2">{[
 ['Live paid completed sessions',completed.length],['Gross recorded receipts',money(sum(completed,'amount_paid'))],['Stored tutor net for these sessions',money(sum(completed,'tutor_net'))],['Payout pending (stored net)',money(sum(pending,'tutor_net'))],['Transfer recorded (stored net)',money(sum(recorded,'tutor_net'))],['Blocked payout records',blocked.length]
 ].map(([label,value])=><div key={label} className="rounded border p-2 sm:p-3 min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold text-base sm:text-lg break-words tabular-nums">{value}</dd></div>)}</dl><p className="text-xs">Test, sponsored and cancelled sessions do not form part of the completed live receipt totals. An approved request does not prove bank settlement.</p></>}</CardContent></Card>
 {state==='ready'&&<><MoneyRequestAvailability request={statuses}/><div className="flex flex-wrap gap-2"><label className="text-sm">Booking payment category<select value={filter} onChange={e=>{setFilter(e.target.value);setShown(30);}} className="block border rounded p-2 bg-background"><option value="all">All records</option><option value="live">Live paid records</option><option value="sponsored">Sponsored records</option><option value="test">Test records</option></select></label><Button asChild variant="outline"><Link to="/tutor-dashboard/bookings">Open booking requests</Link></Button></div>
 {!filtered.length?<p role="status" className="text-sm">No matching booking records in this loaded sample.</p>:<div className="grid gap-3 md:grid-cols-2">{filtered.slice(0,shown).map(b=><Card key={b.id} className="min-w-0"><CardContent className="pt-4 space-y-2 text-sm break-words px-3 sm:px-6"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{b.subject||'Subject not recorded'} · {b.date||'Date not recorded'}</p><Badge variant="outline">{b.status||'Status unverified'}</Badge></div><p>{classification(b)}</p><p className="text-xs">Booking reference: {b.booking_reference||'Not recorded'}</p><dl className="grid grid-cols-2 gap-2 text-xs">{[['Stored booking price','amount'],['Recorded paid amount','amount_paid'],['Stored platform fee','platform_fee'],['Stored tutor net','tutor_net']].map(([label,key])=><div key={key}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold">{money(fieldValue(b,key))}</dd></div>)}</dl>{livePaid(b)&&b.status==='completed'?<><p className="text-xs">{transferLabel[b.payout_status]||'Payout status not verified'}</p><MoneyRequestActions booking={b} status={statuses.statuses[b.id]} refresh={statuses.refresh} viewerId={userId} onlyKind="payout"/></>:<p className="text-xs text-muted-foreground">Not included in completed live payout totals.</p>}</CardContent></Card>)}</div>}{shown<filtered.length&&<Button variant="outline" onClick={()=>setShown(x=>x+30)}>Show more booking records</Button>}</>}
 </section>;
}
