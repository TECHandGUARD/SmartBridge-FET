import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {withTimeout} from '@/lib/auth-utils';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Badge} from '@/components/ui/badge';
import {Download,Loader2,Shield} from 'lucide-react';

const LIMIT=50;
const fields='id,booking_reference,tutor_name,amount,payout_amount,fee_amount,net_amount,currency,status,payout_date,created_at';
const statusLabel={paid:'Marked paid',pending:'Marked pending',failed:'Marked failed',cancelled:'Marked cancelled'};
function exactRand(value){
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const raw=String(value);if(!/^(0|[1-9]\d{0,10})(\.\d{1,2})?$/.test(raw))return null;
 const [whole,fraction='']=raw.split('.');const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(cents)?cents:null;
}
function amountLabel(value,currency){const cents=exactRand(value);return cents===null||currency!=='ZAR'?'Not verified':new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(cents/100);}
function csvText(value){const raw=String(value??'');let out=raw.replace(/[\r\n\t]/g,' ');if(/^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/u.test(raw.normalize('NFKC')))out='Literal: '+out;return '"'+out.replaceAll('"','""')+'"';}
function csvAmount(value,currency){const cents=exactRand(value);return cents===null||currency!=='ZAR'?'':(cents/100).toFixed(2);}
function toCSV(rows){return [
 ['Booking reference','Tutor','Stored amount (ZAR)','Stored payout amount (ZAR)','Stored fee amount (ZAR)','Stored net amount (ZAR)','Legacy record status','Payout record date'].map(csvText).join(','),
 ...rows.map(x=>[csvText(x.booking_reference),csvText(x.tutor_name),csvAmount(x.amount,x.currency),csvAmount(x.payout_amount,x.currency),csvAmount(x.fee_amount,x.currency),csvAmount(x.net_amount,x.currency),csvText(statusLabel[x.status]||'Status not verified'),csvText(x.payout_date)].join(','))
].join('\r\n');}
export default function PayoutLog(){const {user,isAdmin}=useAuth();return user?.id&&isAdmin?<History key={user.id}/>:null;}
function History(){
 const [state,setState]=useState('checking'),[rows,setRows]=useState([]),[query,setQuery]=useState(''),[attempt,setAttempt]=useState(0);
 const generation=useRef(0);
 const reload=useCallback(()=>setAttempt(n=>n+1),[]);
 useEffect(()=>{
  let dead=false;let timer;const version=++generation.current;setRows([]);setState('checking');
  // Remove existing sensitive state on any sign-in/factor/session event. The
  // actual database remains separately protected by existing RLS.
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event)=>{
   if(event==='INITIAL_SESSION')return;
   ++generation.current;setRows([]);setState('checking');clearTimeout(timer);timer=setTimeout(reload,0);
  });
  (async()=>{try{
   const {data,error}=await withTimeout(supabase.rpc('admin_assurance_status'),5000);
   if(error||typeof data?.verified!=='boolean')throw Error('Verification unavailable');
   if(dead||version!==generation.current)return;
   if(!data.verified){setState('verify');return;}
   const {data:payouts,error:readError}=await withTimeout(supabase.from('tutor_payouts').select(fields).order('created_at',{ascending:false}).order('id').limit(LIMIT),10000);
   if(readError||!Array.isArray(payouts)||payouts.some(x=>!x?.id))throw Error('History unavailable');
   if(!dead&&version===generation.current){setRows(payouts);setState('ready');}
  }catch{if(!dead&&version===generation.current){setRows([]);setState('error');}}})();
  return()=>{dead=true;++generation.current;clearTimeout(timer);subscription.unsubscribe();};
 },[attempt,reload]);
 const visible=useMemo(()=>rows.filter(row=>[row.booking_reference,row.tutor_name,statusLabel[row.status]].some(v=>String(v??'').toLowerCase().includes(query.trim().toLowerCase()))),[rows,query]);
 const exportCSV=()=>{if(state!=='ready'||!visible.length)return;const blob=new Blob([toCSV(visible)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='legacy-payout-record-sample.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4 min-w-0">
  <Card><CardHeader><CardTitle className="font-playfair text-xl flex items-center gap-2"><Shield className="w-5 h-5 text-primary"/>Historical payout records</CardTitle></CardHeader><CardContent className="text-sm space-y-2">
   <p>Read-only legacy records, not verified bank transfers, provider-specific Yoco approval, or a reconciled accounting ledger. “Marked paid” means only that a historical row was marked paid. Stored amount, payout amount, fee and net are separate fields; no guessed totals.</p>
   <p className="text-muted-foreground">The Yoco approval queue and recorded booking transfer evidence remain in the administrator dashboard. Bank details, email addresses, private notes and full bank references are not loaded or exported here.</p>
   <Button variant="outline" asChild><Link to="/admin?section=payouts">Open administrator finance tools</Link></Button>
  </CardContent></Card>
  {state==='checking'?<p role="status" className="flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin"/>Checking administrator verification and payout records…</p>:state==='verify'?<Card><CardContent className="p-4 space-y-3"><p role="alert">A verified authenticator session is required before this financial-history screen loads records. Global MFA is unchanged.</p><Button asChild><Link to="/admin/security">Verify administrator account</Link></Button></CardContent></Card>:state==='error'?<Card><CardContent className="p-4 space-y-2"><p role="alert">Payout history or administrator verification could not be confirmed. No financial records or totals are assumed.</p><Button onClick={reload}>Retry history</Button></CardContent></Card>:<>
   <div className="flex flex-wrap gap-3 items-end"><label className="text-sm">Search loaded records<Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Tutor, booking reference or status"/></label><Button variant="outline" onClick={reload}>Refresh history</Button><Button variant="outline" disabled={!visible.length} onClick={exportCSV}><Download className="w-4 h-4 mr-1"/>Export displayed sample</Button></div>
   <p role="status" className="text-sm text-muted-foreground">Showing {visible.length} of {rows.length} loaded recent legacy rows (up to {LIMIT}). Does not represent all transfers or a bank balance.</p>
   {!visible.length?<p className="border rounded p-4 text-sm">No matching historical records in the loaded sample.</p>:<div className="grid gap-3 md:grid-cols-2">{visible.map(row=><Card key={row.id} className="min-w-0"><CardContent className="p-4 space-y-3">
     <div className="flex flex-wrap justify-between gap-2"><div className="min-w-0"><p className="font-semibold break-words">{row.tutor_name||'Tutor not recorded'}</p><p className="text-xs text-muted-foreground break-all">Booking reference: {row.booking_reference||'Not recorded'}</p></div><Badge variant="outline">{statusLabel[row.status]||'Status not verified'}</Badge></div>
     <dl className="grid grid-cols-2 gap-2">{[['Stored amount',row.amount],['Stored payout amount',row.payout_amount],['Stored fee',row.fee_amount],['Stored net',row.net_amount]].map(([label,value])=><div key={label} className="border rounded p-2"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium text-sm">{amountLabel(value,row.currency)}</dd></div>)}</dl>
     <p className="text-xs text-muted-foreground">Recorded payout date: {row.payout_date||'Not recorded'}. Provider and actual cash settlement not established by this view.</p>
   </CardContent></Card>)}</div>}
  </>}
 </main>;
}
