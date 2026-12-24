import {useCallback,useEffect,useSyncExternalStore} from 'react';
import {useQuery} from '@tanstack/react-query';
import {supabase} from '@/lib/supabaseClient';
const subscribers=new Set();let timer,clockRevision=0;
const getMinute=()=>Math.floor(Date.now()/60000);
const snapshot=()=>getMinute()+':'+clockRevision;
const notify=()=>{clockRevision++;for(const cb of subscribers)cb();};
function schedule(){clearTimeout(timer);if(subscribers.size)timer=setTimeout(()=>{notify();schedule();},60000-Date.now()%60000+20);}
function subscribe(cb){
 subscribers.add(cb);
 if(subscribers.size===1){schedule();window.addEventListener('focus',notify);document.addEventListener('visibilitychange',notify);}
 return()=>{subscribers.delete(cb);if(!subscribers.size){clearTimeout(timer);window.removeEventListener('focus',notify);document.removeEventListener('visibilitychange',notify);}};
}
export const premiumAccessQueryKey=['premium-entitlement'];
const dayInSast=now=>new Date(now+2*3600000).toISOString().slice(0,10);
function trialDays(startValue,now){
 const start=new Date(startValue||'').getTime();if(!Number.isFinite(start)||start>now)return 0;
 return Math.max(0,Math.ceil((start+3*86400000-now)/86400000));
}
async function paidEntitlement(actor,day,signal){
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 const deadline=setTimeout(abort,15000);
 try{
  const {data,error}=await supabase.from('subscriptions').select('id,status,start_date,end_date')
   .eq('user_id',actor).eq('plan','premium').eq('status','active').lte('start_date',day).gte('end_date',day)
   .order('id').limit(1).abortSignal(controller.signal).retry(false);
  if(error||controller.signal.aborted||!Array.isArray(data)||data.length>1)throw Error('Entitlement unavailable');
  return {paid:data.length===1};
 }finally{clearTimeout(deadline);signal.removeEventListener('abort',abort);}
}
// All consumers share one current-account read. Database policies remain the access boundary.
export default function usePremiumAccess(user){
 useSyncExternalStore(subscribe,snapshot,snapshot);
 const now=Date.now(),day=dayInSast(now),active=Boolean(user?.id&&user?.is_active!==false);
 const admin=active&&(user?.is_super_admin===true||user?.role==='admin');
 const enabled=active&&!admin;
 const query=useQuery({queryKey:[...premiumAccessQueryKey,user?.id||null,user?.role||null,user?.is_premium===true,day],
  enabled,queryFn:({signal})=>paidEntitlement(user.id,day,signal),
  staleTime:30000,gcTime:60000,retry:false,refetchOnMount:true,refetchOnWindowFocus:true,refetchOnReconnect:true
 });
 const started=new Date(user?.trial_started_at||'').getTime();
 useEffect(()=>{const remaining=started+3*86400000-Date.now();if(!enabled||!Number.isFinite(remaining)||remaining<=0||remaining>3*86400000)return;const timeout=setTimeout(notify,remaining+20);return()=>clearTimeout(timeout);},[enabled,started]);
 const refresh=useCallback(()=>enabled?query.refetch():Promise.resolve(null),[enabled,query.refetch]);
 if(!active)return {isPremium:false,isOnTrial:false,trialDaysLeft:0,loading:false,error:null,refresh,checkAccess:refresh};
 if(admin)return {isPremium:true,isOnTrial:false,trialDaysLeft:0,loading:false,error:null,refresh,checkAccess:refresh};
 const verified=!!query.data&&!query.error,paid=verified&&query.data.paid===true,days=verified&&!paid?trialDays(user.trial_started_at,now):0;
 return {isPremium:paid||days>0,isOnTrial:!paid&&days>0,trialDaysLeft:days,loading:query.isPending||query.isFetching,error:query.error,refresh,checkAccess:refresh};
}
