import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Badge} from '@/components/ui/badge';
import {Card,CardContent} from '@/components/ui/card';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Loader2,MessageCircle,Plus,Trash2,Flag,Heart} from 'lucide-react';
import {toast} from 'sonner';
import {StudyImagePicker,StudyImages,loadStudyImagePaths} from './StudyImages';
const POST_FIELDS='id,room_id,subject,author_name,type,title,body,is_pinned,is_locked,is_hidden,is_archived,reply_count,upvotes,created_at,updated_at,moderation_status';
const REPLY_FIELDS='id,post_id,author_name,body,moderation_status,created_at';
const REPORT_REASONS=['spam','harassment','hate_speech','inappropriate','false_info','privacy','other'];
const PAGE_SIZE=20;

export default function StudyRoomBoard({room,user}) {
 const [posts,setPosts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [form,setForm]=useState({type:'Note',title:'',body:''}),[showForm,setShowForm]=useState(false),[posting,setPosting]=useState(false);
 const [filter,setFilter]=useState('all'),[page,setPage]=useState(0),[hasMore,setHasMore]=useState(false);
 const [replyText,setReplyText]=useState({}),[replyBusy,setReplyBusy]=useState(null),[expanded,setExpanded]=useState(null),[replies,setReplies]=useState({});
 const [postImageFailure,setPostImageFailure]=useState(false),[replyImageFailure,setReplyImageFailure]=useState(null);
 const [postImages,setPostImages]=useState([]),[replyImages,setReplyImages]=useState({}),[imagesBusy,setImagesBusy]=useState(false),[imagePaths,setImagePaths]=useState([]),[imagesReady,setImagesReady]=useState(false);
 const [mine,setMine]=useState(new Set()),[mineReplies,setMineReplies]=useState(new Set());
 const [liked,setLiked]=useState(new Set()),[report,setReport]=useState(null),[reason,setReason]=useState('spam'),[comment,setComment]=useState(''),[reporting,setReporting]=useState(false);
 const [deleting,setDeleting]=useState(null),[deleteBusy,setDeleteBusy]=useState(false);
 const generation=useRef(0),latestLoad=useRef(0),requestKeys=useRef(new Map());
 const [replyLoading,setReplyLoading]=useState({}),[replyErrors,setReplyErrors]=useState({}),[replyMore,setReplyMore]=useState({});
 const replyLoads=useRef(new Map()),reactionBusy=useRef(new Set());
 const admin=user?.is_super_admin===true;
 const keyFor=(scope,content)=>{const previous=requestKeys.current.get(scope);if(previous?.content===content)return previous.id;const id=crypto.randomUUID();requestKeys.current.set(scope,{content,id});return id;};
 const load=useCallback(async(reset=true)=>{
  const epoch=generation.current,serial=++latestLoad.current;const current=()=>epoch===generation.current&&serial===latestLoad.current;setLoading(true);setError('');
  try {
   let query=supabase.from('study_room_posts').select(POST_FIELDS).eq('room_id',room.id).eq('is_archived',false).order('is_pinned',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false});
   if(filter!=='all')query=query.eq('type',filter);
   const offset=reset?0:page*PAGE_SIZE;const {data,error:failure}=await query.range(offset,offset+PAGE_SIZE-1);if(failure)throw failure;
   if(!current())return;
   const own=await supabase.rpc('my_study_content',{chosen_room:room.id,post_ids:(data||[]).map(p=>p.id),reply_ids:[]});if(own.error)throw own.error;if(!current())return;
   setMine(previous=>new Set([...(reset?[]:previous),...(own.data?.posts||[])]));
   try{const images=await loadStudyImagePaths((data||[]).map(p=>p.id),[]);if(current()){setImagesReady(true);setImagePaths(previous=>[...(reset?previous.filter(item=>item.reply_id):previous),...images].filter((item,index,all)=>all.findIndex(x=>x.name===item.name)===index));}}catch{if(current()){setImagesReady(false);setImagePaths(previous=>previous.filter(item=>item.reply_id));}}
   setPosts(previous=>reset?data||[]:[...new Map([...previous,...(data||[])].map(post=>[post.id,post])).values()]);setPage(reset?1:page+1);setHasMore(data?.length===PAGE_SIZE);
   if(data?.length){const result=await supabase.from('study_room_reactions').select('post_id,type').in('post_id',data.map(post=>post.id)).eq('user_id',user.id);if(result.error)throw result.error;if(current())setLiked(previous=>new Set([...(reset?[]:previous),...(result.data||[]).filter(item=>item.type==='heart').map(item=>item.post_id)]));}
     else if(reset&&current())setLiked(new Set());
  }catch{if(current()){setPosts([]);setReplies({});setMine(new Set());setImagePaths([]);setImagesReady(false);setError('Could not load the room. Please retry. Your access may have changed.');}}finally{if(current())setLoading(false);}
 },[room.id,user.id,filter,page]);
 useEffect(()=>{generation.current++;setPosts([]);setReplies({});setExpanded(null);setPage(0);setHasMore(false);setLiked(new Set());setMine(new Set());setMineReplies(new Set());setImagePaths([]);setImagesReady(false);setReplyLoading({});setReplyErrors({});setReplyMore({});replyLoads.current.clear();load(true);return()=>{generation.current++;};},[room.id,filter]);
 useEffect(()=>{
  if(page!==1||showForm||expanded||posting||reporting||deleting||report||loading||error)return;
  const tick=()=>{if(document.visibilityState==='visible')load(true);};
  const timer=setInterval(tick,30000);return()=>clearInterval(timer);
 },[page,showForm,expanded,posting,reporting,deleting,report,loading,error,load]);
 const allowed=async action=>{const {data,error}=await supabase.functions.invoke('check-rate-limit',{body:{action}});if(error)throw new Error('Could not check posting limits. Please retry.');if(!data?.allowed)throw new Error('Please wait before submitting again.');};
 const submitPost=async event=>{
  event.preventDefault();if(posting||imagesBusy||(!form.body.trim()&&!postImages.length))return;setPosting(true);setPostImageFailure(false);
  try {await allowed('posts');const body={room_id:room.id,type:form.type,title:form.title.trim()||null,body:form.body.trim()||'Study image',...(postImages.length?{images:postImages}:{}),request_id:keyFor('post',JSON.stringify([form,postImages]))};const result=await supabase.functions.invoke('moderate-post',{body});if(result.error||!result.data?.id)throw new Error('Post could not be submitted.');requestKeys.current.delete('post');setForm({type:'Note',title:'',body:''});setPostImages([]);setShowForm(false);toast.success(result.data.status==='approved'?'Post published.':'Your earlier submission is awaiting review.');await load(true);}catch(error){if(postImages.length)setPostImageFailure(true);toast.error(error.message);}finally{setPosting(false);}
 };
 const loadReplies=async(id,more=false)=>{
  const epoch=generation.current,serial=Symbol(id);replyLoads.current.set(id,serial);
  const current=()=>epoch===generation.current&&replyLoads.current.get(id)===serial;
  setReplyLoading(previous=>({...previous,[id]:true}));setReplyErrors(previous=>({...previous,[id]:''}));
  const offset=more?(replies[id]||[]).length:0;
  try{
   const {data,error}=await supabase.from('study_room_replies').select(REPLY_FIELDS).eq('post_id',id).order('created_at',{ascending:true}).order('id',{ascending:true}).range(offset,offset+49);
   if(error)throw error;if(!current())return;
   const own=await supabase.rpc('my_study_content',{chosen_room:room.id,post_ids:[],reply_ids:(data||[]).map(r=>r.id)});if(own.error)throw own.error;if(!current())return;
   setMineReplies(previous=>new Set([...previous,...(own.data?.replies||[])]));
   try{const ids=(data||[]).map(r=>r.id);const images=await loadStudyImagePaths([],ids);if(current())setImagePaths(previous=>[...previous.filter(item=>!ids.includes(item.reply_id)),...images]);}catch{if(current())setImagePaths(previous=>previous.filter(item=>!(data||[]).some(r=>r.id===item.reply_id)));}
   setReplies(previous=>({...previous,[id]:more?[...new Map([...(previous[id]||[]),...(data||[])].map(reply=>[reply.id,reply])).values()]:data||[]}));
   setReplyMore(previous=>({...previous,[id]:data?.length===50}));
  }catch{if(current())setReplyErrors(previous=>({...previous,[id]:'Could not load replies. Please retry.'}));}
  finally{if(current())setReplyLoading(previous=>({...previous,[id]:false}));}
 };
 const submitReply=async post=>{
  if(replyBusy||imagesBusy)return;const images=replyImages[post.id]||[];const text=String(replyText[post.id]||'').trim();if(!text&&!images.length)return;setReplyBusy(post.id);setReplyImageFailure(null);
  try {await allowed('replies');const result=await supabase.functions.invoke('moderate-reply',{body:{post_id:post.id,body:text||'Study image',...(images.length?{images}:{}),request_id:keyFor('reply:'+post.id,JSON.stringify([text,images]))}});if(result.error||!result.data?.id)throw new Error('Reply could not be submitted.');requestKeys.current.delete('reply:'+post.id);setReplyText(previous=>({...previous,[post.id]:''}));setReplyImages(previous=>({...previous,[post.id]:[]}));await loadReplies(post.id);toast.success(result.data.status==='approved'?'Reply published.':'Your earlier reply is awaiting review.');}catch(error){if(images.length)setReplyImageFailure(post.id);toast.error(error.message);}finally{setReplyBusy(null);}
 };
 const react=async post=>{
  if(reactionBusy.current.has(post.id))return;reactionBusy.current.add(post.id);
  try {const result=liked.has(post.id)?await supabase.from('study_room_reactions').delete().eq('post_id',post.id).eq('user_id',user.id).eq('type','heart'):await supabase.from('study_room_reactions').insert({post_id:post.id,user_id:user.id,type:'heart'});if(result.error)throw result.error;setLiked(previous=>{const next=new Set(previous);if(next.has(post.id))next.delete(post.id);else next.add(post.id);return next;});}catch{toast.error('Could not update your reaction');}finally{reactionBusy.current.delete(post.id);}
 };
 const submitReport=async event=>{
  event.preventDefault();if(!report||reporting)return;setReporting(true);
  try {await allowed('reports');const result=await supabase.functions.invoke('report-content',{body:{post_id:report.id,...(report.reply_id?{reply_id:report.reply_id}:{}),reason,comment:comment.trim()||null}});if(result.error||!result.data?.approved)throw new Error('Report could not be submitted.');setReport(null);setComment('');toast.success('Report received for administrator review.');}catch(error){toast.error(error.message);}finally{setReporting(false);}
 };
 const review=async(post,decision)=>{const {error}=await supabase.rpc('review_study_content',{kind:'post',target:post.id,decision});if(error){toast.error('Could not change this post');return;}await load(true);};
 const deletePost=async()=>{if(!deleting||deleteBusy)return;setDeleteBusy(true);try{const result=await supabase.rpc('archive_study_post',{target:deleting.id});if(result.error)throw result.error;setDeleting(null);await load(true);toast.success('Post removed from the room');}catch{toast.error('Could not delete the post');}finally{setDeleteBusy(false);}};
 return <section className="space-y-4" aria-label={`${room.name} study board`}>
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{room.name} study board</h2><p className="text-sm text-muted-foreground">Posts and replies appear immediately. Moderators can remove unsafe content. Use your grade, term and topic; never share private contact details.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={loading} onClick={()=>load(true)}>Refresh posts</Button><Button type="button" onClick={()=>setShowForm(previous=>!previous)}><Plus className="w-4 h-4"/>{showForm?'Cancel':'New post'}</Button></div></div>
  {showForm&&<form onSubmit={submitPost} className="space-y-3 rounded-xl border p-4"><label className="block text-sm">Post type<Select value={form.type} onValueChange={type=>setForm(previous=>({...previous,type}))}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="Note">Note</SelectItem><SelectItem value="Question">Question</SelectItem></SelectContent></Select></label><label className="block text-sm">Title<Input maxLength={200} value={form.title} onChange={event=>setForm(previous=>({...previous,title:event.target.value}))}/></label><label className="block text-sm">Your post<Textarea aria-label="Your post" maxLength={10000} value={form.body} onChange={event=>setForm(previous=>({...previous,body:event.target.value}))}/></label>{imagesReady?<StudyImagePicker images={postImages} onChange={setPostImages} onBusy={setImagesBusy} disabled={posting} label="Post images (optional)"/>:<p className="text-xs text-muted-foreground">Image sharing is not available yet.</p>}{postImageFailure&&<p role="alert" className="text-sm">Your draft and images are kept. Retry, or remove the images and publish your text instead.</p>}<Button type="submit" disabled={posting||imagesBusy||(!form.body.trim()&&!postImages.length)}>{posting?<Loader2 className="w-4 h-4 animate-spin"/>:null}Publish post</Button></form>}
  <label className="block text-sm max-w-xs">Show<Select value={filter} onValueChange={setFilter} disabled={posting||Boolean(replyBusy)||deleteBusy||reporting}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All posts</SelectItem><SelectItem value="Note">Notes</SelectItem><SelectItem value="Question">Questions</SelectItem></SelectContent></Select></label>
  {error&&<div role="alert" className="rounded-xl border p-4"><p>{error}</p><Button type="button" variant="outline" onClick={()=>load(true)}>Retry</Button></div>}
  {posts.map(post=><Card key={post.id} className={post.is_hidden?'opacity-60':''}><CardContent className="pt-5 space-y-3"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{post.type}</Badge>{post.moderation_status!=='approved'&&<Badge variant="secondary">{post.moderation_status==='pending'?'Awaiting review':'Not published'}</Badge>}{post.is_hidden&&<Badge variant="destructive">Hidden</Badge>}<span className="text-xs text-muted-foreground">{post.author_name} · {new Date(post.created_at).toLocaleDateString('en-ZA')}</span></div>{post.title&&<h3 className="font-semibold break-words">{post.title}</h3>}<p className="whitespace-pre-wrap break-words">{post.body}</p><StudyImages images={imagePaths.filter(item=>item.post_id===post.id)}/><div className="flex flex-wrap gap-2">{post.moderation_status==='approved'&&!post.is_hidden&&<><Button type="button" size="sm" variant="outline" aria-pressed={liked.has(post.id)} onClick={()=>react(post)}><Heart className="w-4 h-4"/>Like</Button><Button type="button" size="sm" variant="outline" aria-expanded={expanded===post.id} onClick={()=>{if(expanded===post.id){setExpanded(null);}else{setExpanded(post.id);loadReplies(post.id);}}}><MessageCircle className="w-4 h-4"/>Replies ({post.reply_count||0})</Button>{!mine.has(post.id)&&<Button type="button" size="sm" variant="ghost" onClick={()=>setReport(post)}><Flag className="w-4 h-4"/>Report</Button>}</>}{mine.has(post.id)&&<Button type="button" size="sm" variant="ghost" onClick={()=>setDeleting(post)}><Trash2 className="w-4 h-4"/>Delete</Button>}{admin&&<><Button type="button" size="sm" variant="outline" onClick={()=>review(post,post.is_hidden?'visible':'hidden')}>{post.is_hidden?'Show':'Hide'}</Button><Button type="button" size="sm" variant="outline" onClick={()=>review(post,post.is_locked?'unlocked':'locked')}>{post.is_locked?'Unlock replies':'Lock replies'}</Button></>}</div>{expanded===post.id&&<div className="space-y-3 border-t pt-3"><Button type="button" size="sm" variant="outline" disabled={replyLoading[post.id]} onClick={()=>loadReplies(post.id)}>Refresh replies</Button>{(replies[post.id]||[]).map(reply=><div key={reply.id} className="rounded-lg bg-muted p-3"><p className="text-xs font-medium">{reply.author_name}{reply.moderation_status==='pending'?' · Awaiting review':''}</p><p className="whitespace-pre-wrap break-words text-sm">{reply.body}</p><StudyImages images={imagePaths.filter(item=>item.reply_id===reply.id)}/>{reply.moderation_status==='approved'&&!mineReplies.has(reply.id)&&<Button type="button" size="sm" variant="ghost" onClick={()=>setReport({id:post.id,reply_id:reply.id})}><Flag className="w-4 h-4"/>Report reply</Button>}</div>)}{replyLoading[post.id]&&<p role="status" className="text-sm">Loading replies…</p>}{replyErrors[post.id]&&<div role="alert" className="space-y-2"><p>{replyErrors[post.id]}</p><Button type="button" variant="outline" onClick={()=>loadReplies(post.id)}>Retry replies</Button></div>}{!replyLoading[post.id]&&!replyErrors[post.id]&&!(replies[post.id]||[]).length&&<p className="text-sm text-muted-foreground">No replies yet.</p>}{replyMore[post.id]&&<Button type="button" variant="outline" disabled={replyLoading[post.id]} onClick={()=>loadReplies(post.id,true)}>Load more replies</Button>}{!post.is_locked?<div><label className="block text-sm">Your reply<Textarea aria-label="Your reply" maxLength={5000} value={replyText[post.id]||''} onChange={event=>setReplyText(previous=>({...previous,[post.id]:event.target.value}))}/></label>{imagesReady&&<StudyImagePicker images={replyImages[post.id]||[]} onChange={value=>setReplyImages(previous=>({...previous,[post.id]:value}))} onBusy={setImagesBusy} disabled={Boolean(replyBusy)} label="Reply images (optional)"/>}{replyImageFailure===post.id&&<p role="alert" className="text-sm">Your reply draft and images are kept. Retry, or remove the images and publish your text instead.</p>}<Button type="button" className="mt-2" disabled={Boolean(replyBusy)||imagesBusy||(!String(replyText[post.id]||'').trim()&&!(replyImages[post.id]||[]).length)} onClick={()=>submitReply(post)}>Publish reply</Button></div>:<p className="text-sm">Replies are locked.</p>}</div>}</CardContent></Card>)}
  {loading&&<p role="status" className="text-sm">Loading posts…</p>}{!loading&&!error&&!posts.length&&<p className="text-sm text-muted-foreground">No posts yet. Start with a note or question.</p>}{hasMore&&<Button type="button" variant="outline" disabled={loading} onClick={()=>load(false)}>Load more</Button>}
  <Dialog open={Boolean(report)} onOpenChange={open=>{if(!open&&!reporting)setReport(null);}}><DialogContent><DialogHeader><DialogTitle>{report?.reply_id?'Report this reply':'Report this post'}</DialogTitle></DialogHeader><form onSubmit={submitReport} className="space-y-3"><label className="block text-sm">Reason<Select value={reason} onValueChange={setReason}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{REPORT_REASONS.map(value=><SelectItem key={value} value={value}>{value.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></label><label className="block text-sm">Optional explanation<Textarea maxLength={1000} value={comment} onChange={event=>setComment(event.target.value)}/></label><Button type="submit" disabled={reporting}>Submit report</Button></form></DialogContent></Dialog>
  <Dialog open={Boolean(deleting)} onOpenChange={open=>{if(!open&&!deleteBusy)setDeleting(null);}}><DialogContent><DialogHeader><DialogTitle>Remove your post?</DialogTitle></DialogHeader><p>The post and its replies will no longer appear in the room.</p><div className="flex gap-2"><Button type="button" variant="outline" disabled={deleteBusy} onClick={()=>setDeleting(null)}>Cancel</Button><Button type="button" variant="destructive" disabled={deleteBusy} onClick={deletePost}>Remove post</Button></div></DialogContent></Dialog>
 </section>;
}
