import {useCallback,useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {withTimeout} from '@/lib/auth-utils';
import {Button} from '@/components/ui/button';
import {Bell,Shield,AlertCircle,Loader2} from 'lucide-react';

export default function AdminAlertBell({compact=false}){
 const {user,isAdmin}=useAuth();
 const [mobile,setMobile]=useState(()=>typeof window!=='undefined'&&!window.matchMedia('(min-width: 1024px)').matches);
 useEffect(()=>{const media=window.matchMedia('(min-width: 1024px)'),change=()=>setMobile(!media.matches);media.addEventListener('change',change);change();return()=>media.removeEventListener('change',change);},[]);
 return isAdmin&&user?.id&&compact===mobile?<PendingTutorAlerts key={user.id} compact={compact}/>:null;
}
function PendingTutorAlerts({compact}){
 const [open,setOpen]=useState(false),[count,setCount]=useState(null);
 const [list,setList]=useState([]),[status,setStatus]=useState('idle');
 const [countFailed,setCountFailed]=useState(false),[financeCount,setFinanceCount]=useState(null),[financeFailed,setFinanceFailed]=useState(false);
 const panel=useRef(null),generation=useRef(0),countGeneration=useRef(0);
 const loadCount=useCallback(async()=>{
  const current=++countGeneration.current;
  const [tutor,finance]=await Promise.allSettled([
   withTimeout(supabase.from('users').select('id',{count:'exact',head:true}).eq('role','tutor_pending').eq('is_active',true),5000),
   withTimeout(supabase.rpc('yoco_admin_money_pending_count'),5000)
  ]);
  if(current!==countGeneration.current)return;
  const tutorCount=tutor.status==='fulfilled'&&!tutor.value.error&&Number.isSafeInteger(tutor.value.count)&&tutor.value.count>=0?tutor.value.count:null;
  const pendingFinance=finance.status==='fulfilled'&&!finance.value.error&&Number.isSafeInteger(finance.value.data)&&finance.value.data>=0?finance.value.data:null;
  setCount(tutorCount);setCountFailed(tutorCount===null);
  setFinanceCount(pendingFinance);setFinanceFailed(pendingFinance===null);
 },[]);
 const loadList=useCallback(async()=>{
  const current=++generation.current;setStatus('loading');setList([]);
  try{
   const {data,error}=await withTimeout(supabase.from('users').select('id,full_name,tutor_type,created_at').eq('role','tutor_pending').eq('is_active',true).order('created_at',{ascending:false}).order('id').limit(20),5000);
   if(error||!Array.isArray(data)||data.some(row=>!row?.id))throw Error('Unavailable');
   if(current===generation.current){setList(data);setStatus('ready');}
  }catch{if(current===generation.current)setStatus('error');}
 },[]);
 useEffect(()=>{
  const check=()=>{if(document.visibilityState==='visible')void loadCount();};
  check();const timer=setInterval(check,60_000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  return()=>{++countGeneration.current;clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};
 },[loadCount]);
 useEffect(()=>{
  if(!open){++generation.current;return;}
  void loadCount();void loadList();
  const handler=e=>{if(panel.current&&!panel.current.contains(e.target))setOpen(false);};
  const escape=e=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('mousedown',handler);document.addEventListener('keydown',escape);
  return()=>{++generation.current;document.removeEventListener('mousedown',handler);document.removeEventListener('keydown',escape);};
 },[open,loadCount,loadList]);
 const total=(count||0)+(financeCount||0);
 const label='Admin alerts: '+(financeCount===null?'finance count unavailable':financeCount+' finance awaiting decision')+', '+(count===null?'tutor count unavailable':count+' tutor pending');
 return <div className="relative" ref={panel}>
  <Button type="button" variant="ghost" size="icon" className="relative h-[44px] w-[44px] shrink-0" aria-label={label} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
   <Bell className="w-[20px] h-[20px]" aria-hidden="true"/>
   {total>0?<span className="absolute top-0 right-0 min-w-5 rounded-full bg-destructive px-1 text-center text-xs text-destructive-foreground">{total>99?'99+':total}</span>:(countFailed||financeFailed)&&<AlertCircle className="absolute top-1 right-1 h-3.5 w-3.5 text-destructive"/>}
  </Button>
  {open&&<section aria-label="Admin review alerts" className={(compact?'fixed inset-x-2 top-[calc(56px+env(safe-area-inset-top))] w-auto':'absolute right-0 top-full mt-2 w-80')+' rounded-xl border bg-card shadow-lg z-50 overflow-hidden'}>
   <div className="p-3 border-b space-y-2"><h3 className="font-semibold">Private finance approvals</h3><p className="text-sm">{financeFailed?'Pending finance count unavailable':financeCount===null?'Checking finance requests…':financeCount+' finance requests awaiting decision'}</p><p className="text-xs text-muted-foreground">Admin review only; a request is not a transfer.</p><Button asChild variant="outline" size="sm"><Link to="/admin?section=payouts" onClick={()=>setOpen(false)}>Open financial review</Link></Button></div><div className="p-3 border-b space-y-1"><p className="flex items-center gap-2 font-semibold"><Shield className="h-4 w-4 text-primary"/>Pending tutor applications</p><p className="text-xs text-muted-foreground">{countFailed?'Pending count unavailable':count===null?'Checking count…':count+' active accounts pending review'}</p></div>
   <div className="p-3 space-y-3 max-h-80 overflow-y-auto">
    {status==='loading'?<p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin"/>Checking applications…</p>:status==='error'?<p role="alert" className="text-sm">Applications could not be loaded.</p>:list.length===0?<p className="text-sm text-muted-foreground">No pending applications in the loaded records.</p>:<>
     <p className="text-xs text-muted-foreground">Showing up to 20 latest registered accounts. Submitted category is not verification.</p>
     <ul className="space-y-2">{list.map(a=><li key={a.id} className="min-w-0 rounded border p-2"><p className="break-words text-sm font-medium">{a.full_name||'Tutor applicant'}</p><p className="text-xs text-muted-foreground">{a.tutor_type==='sace_tutor'?'SACE tutor (submitted category)':a.tutor_type==='student_tutor'?'Student tutor (submitted category)':'Category not confirmed'}</p></li>)}</ul>
    </>}
    <Button variant="outline" size="sm" onClick={()=>{void loadCount();void loadList();}}>Refresh applications</Button>
   </div>
   <div className="border-t p-3"><Button asChild className="w-full" size="sm"><Link to="/admin?section=registrations" onClick={()=>setOpen(false)}>Open registration review</Link></Button></div>
  </section>}
 </div>;
}
