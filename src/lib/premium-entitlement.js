import {supabase} from '@/lib/supabaseClient';
const flights=new Map();
// A route remount must not start another account/day request. Identity or scope purge
// explicitly aborts this module's outstanding reads before the shared query cache clears.
export function abortPremiumRequests(){
 for(const entry of flights.values())entry.controller.abort();
 flights.clear();
}
export function paidEntitlement(actor,day){
 const key=actor+':'+day;const existing=flights.get(key);
 if(existing)return existing.promise;
 const controller=new AbortController(),entry={controller,promise:null};
 flights.set(key,entry);
 const deadline=setTimeout(()=>controller.abort(),15000);
 entry.promise=(async()=>{
  try{
   const {data,error}=await supabase.from('subscriptions').select('id,status,start_date,end_date')
    .eq('user_id',actor).eq('plan','premium').eq('status','active').lte('start_date',day).gte('end_date',day)
    .order('id').limit(1).abortSignal(controller.signal).retry(false);
   if(error||controller.signal.aborted||!Array.isArray(data)||data.length>1)throw Error('Entitlement unavailable');
   return {paid:data.length===1};
  }finally{clearTimeout(deadline);if(flights.get(key)===entry)flights.delete(key);}
 })();
 return entry.promise;
}
