import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {bookingRows} from '@/lib/booking-projections';
import {bookingDateInSouthAfrica} from '@/lib/booking-session';
export const CALENDAR_FIELDS='id,tutor_id,student_name,subject,date,time,duration_hours,status';
export const TUTOR_SCHEDULE_FIELDS=CALENDAR_FIELDS+',start_time,end_time,amount,payment_status,session_link';
export const dateShift=(value,days)=>{const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
export const monthStart=(value,delta=0)=>{const d=new Date(value.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,10);};
export function useSastToday(){const [today,setToday]=useState(bookingDateInSouthAfrica);useEffect(()=>{const check=()=>setToday(bookingDateInSouthAfrica());const timer=setInterval(check,30000);document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};},[]);return today;}
export function useTutorSchedule(owner,start,end,{upcoming=false,limit=100}={}){
 const key=[owner,start,end,upcoming,limit].join(':');
 const [snapshot,setSnapshot]=useState({key:'',rows:[],status:'loading',capped:false});
 const seq=useRef(0),active=useRef(null);
 const reload=useCallback(async(quiet=false)=>{
  if(!owner||active.current?.key===key)return;const run=++seq.current,controller=new AbortController();active.current?.controller.abort();active.current={key,controller};
  if(!quiet)setSnapshot({key,rows:[],status:'loading',capped:false});
  const timeout=setTimeout(()=>controller.abort(),12000);
  try{
   let q=supabase.from('tutor_bookings').select(upcoming?TUTOR_SCHEDULE_FIELDS:CALENDAR_FIELDS).eq('tutor_id',owner).gte('date',start).lt('date',end);
   if(upcoming)q=q.in('status',['pending','confirmed']);
   const {data,error}=await q.order('date').order('time').order('id').limit(limit+1).abortSignal(controller.signal).retry(false);
   if(error||!Array.isArray(data)||data.length>limit+1)throw Error('Unavailable');
   const rows=bookingRows(data,owner,'tutor');
   if(rows.some(b=>typeof b.date!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(b.date)||b.date<start||b.date>=end||upcoming&&!['confirmed','pending'].includes(b.status)))throw Error('Unavailable');
   if(run===seq.current)setSnapshot({key,rows:rows.slice(0,limit),status:'ready',capped:rows.length>limit});
  }catch{if(run===seq.current)setSnapshot({key,rows:[],status:'error',capped:false});}
  finally{clearTimeout(timeout);if(run===seq.current)active.current=null;}
 },[owner,start,end,key,upcoming,limit]);
 useEffect(()=>{
  void reload();
  const check=()=>{if(document.visibilityState==='visible')void reload(true);};const timer=setInterval(check,30000);
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  return()=>{++seq.current;active.current?.controller.abort();active.current=null;clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);};
 },[reload]);
 return {...(snapshot.key===key?snapshot:{rows:[],status:'loading',capped:false}),reload};
}
