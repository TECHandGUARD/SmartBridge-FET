import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {uuidResource} from '@/lib/catalogue-privacy';
import {toast} from 'sonner';
const timeout=()=>AbortSignal.timeout(12000);
export default function useResourceBookmarks(user,resourceIds,enabled=true){
 const key=[...new Set(resourceIds.filter(uuidResource))].sort().join(',');
 const scope=user?.id+':'+key;
 const [snapshot,setSnapshot]=useState({scope:'',items:new Set(),status:'loading'}),[busy,setBusy]=useState(new Set());
 const current=useRef(scope),generation=useRef(0),locks=useRef(new Set()),mounted=useRef(true);current.current=scope;
 const verified=snapshot.scope===scope?snapshot:{items:new Set(),status:'loading'};
 const load=useCallback(async()=>{
  const epoch=++generation.current;setSnapshot({scope,items:new Set(),status:'loading'});
  if(!enabled||!user?.id){setSnapshot({scope,items:new Set(),status:'disabled'});return;}
  const ids=key?key.split(','):[];
  try{
   const chunks=[];for(let i=0;i<ids.length;i+=50)chunks.push(ids.slice(i,i+50));
   const result=await Promise.all(chunks.map(group=>supabase.from('resource_bookmarks').select('resource_id').eq('user_id',user.id).in('resource_id',group).limit(501).abortSignal(timeout())));
   if(result.some((r,i)=>r.error||!Array.isArray(r.data)||r.data.length>500||r.data.some(x=>!chunks[i].includes(x.resource_id))))throw Error('Bookmark status not verified');
   if(epoch===generation.current&&current.current===scope)setSnapshot({scope,items:new Set(result.flatMap(r=>r.data.map(x=>x.resource_id))),status:'ready'});
  }catch{if(epoch===generation.current&&current.current===scope)setSnapshot({scope,items:new Set(),status:'error'});}
 },[scope,key,user?.id,enabled]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;generation.current++;};},[]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 const toggle=useCallback(async resource=>{
  if(!enabled||!user?.id||!uuidResource(resource.id)||verified.status!=='ready'||!key.split(',').includes(resource.id)||locks.current.has(resource.id))return;
  const id=resource.id,desired=!verified.items.has(id),epoch=generation.current;
  const active=()=>epoch===generation.current&&current.current===scope;
  locks.current.add(id);setBusy(v=>new Set([...v,id]));
  const read=async()=>{
   const {data,error}=await supabase.from('resource_bookmarks').select('id,user_id,resource_id').eq('user_id',user.id).eq('resource_id',id).limit(501).abortSignal(timeout());
   if(error||!Array.isArray(data)||data.length>500||data.some(r=>r.user_id!==user.id||r.resource_id!==id))throw Error('Unverified bookmark');
   return data;
  };
  try{
   const before=await read();if(!active())return;
   if(desired&&!before.length){
    // Unique request ID and exact owner readback; never delete by mutable email.
    try{await supabase.from('resource_bookmarks').insert({id:crypto.randomUUID(),user_id:user.id,user_email:user.email,resource_uuid:id,resource_id:id,resource_title:resource.title,subject:resource.subject,grade:resource.grade,created_at:new Date().toISOString()}).abortSignal(timeout());}catch{/* A lost response or concurrent bookmark can still be confirmed by the owned readback. */}
   }else if(!desired&&before.length){
    if(before.length!==1){toast.warning('Multiple saved entries exist. Remove individual entries from your Bookmarks list.');return;}
    try{await supabase.from('resource_bookmarks').delete().eq('id',before[0].id).eq('user_id',user.id).eq('resource_id',id).abortSignal(timeout());}catch{/* Verify final state instead of reporting success from error alone. */}
   }
   if(!active())return;
   const after=await read();if(!active())return;
   if(Boolean(after.length)!==desired)throw Error('Bookmark not confirmed');
   setSnapshot(previous=>{if(previous.scope!==scope||previous.status!=='ready')return previous;const items=new Set(previous.items);if(desired)items.add(id);else items.delete(id);return {...previous,items};});
   toast.success(desired?'Resource bookmarked.':'Bookmark removed.');
  }catch{if(active()){toast.error('Bookmark change not confirmed. Refresh bookmark status and retry.');setSnapshot({scope,items:new Set(),status:'error'});}}
  finally{locks.current.delete(id);if(mounted.current)setBusy(v=>{const next=new Set(v);next.delete(id);return next;});}
 },[enabled,user?.id,user?.email,key,scope,verified.status,verified.items]);
 return {bookmarked:verified.items,bookmarkStatus:verified.status,bookmarkBusy:busy,toggleBookmark:toggle,reloadBookmarks:load};
}
