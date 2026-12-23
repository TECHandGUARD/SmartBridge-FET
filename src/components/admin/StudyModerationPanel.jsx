import {useCallback,useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
import {Card,CardContent} from '@/components/ui/card';
import {Textarea} from '@/components/ui/textarea';
import {toast} from 'sonner';
const PAGE_SIZE=50;
const EMPTY={rooms:[],posts:[],replies:[],reports:[],recent:[],restrictions:[],report_total:0,can_restrict:false};
export default function StudyModerationPanel(){
 const [queue,setQueue]=useState(EMPTY),[room,setRoom]=useState(''),[offset,setOffset]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[restriction,setRestriction]=useState(null),[reason,setReason]=useState(''),[checked,setChecked]=useState(null);
 const seq=useRef(0),saving=useRef(false);
 const load=useCallback(async()=>{
  const request=++seq.current;setLoading(true);setError('');
  try{const {data,error}=await supabase.rpc('study_control_centre',{chosen_room:room||null,report_offset:offset});if(error||!data||!Array.isArray(data.reports))throw new Error('Could not load the Study Room Control Centre. Check your access and retry.');
   if(request===seq.current){setQueue(data);setChecked(new Date());}
  }catch(e){if(request===seq.current){setQueue(EMPTY);setError(e.message);setChecked(null);}}
  finally{if(request===seq.current)setLoading(false);}
 },[room,offset]);
 useEffect(()=>{load();return()=>{seq.current++;};},[load]);
 useEffect(()=>{if(restriction||busy||loading||error)return;const timer=setInterval(()=>{if(document.visibilityState==='visible'&&!saving.current)load();},60000);return()=>clearInterval(timer);},[load,restriction,busy,loading,error]);
 const review=async(kind,target,decision)=>{
  if(saving.current)return;saving.current=true;setBusy(true);
  try{const {error}=await supabase.rpc('review_study_content',{kind,target,decision});if(error)throw error;toast.success('Review saved');await load();}catch{toast.error('Could not save the review. Refresh and retry.');}finally{saving.current=false;setBusy(false);}
 };
 const restrict=async e=>{
  e.preventDefault();if(!restriction||saving.current||!reason.trim())return;saving.current=true;setBusy(true);
  try{const {data,error}=await supabase.rpc('set_study_member_restriction',{target_kind:restriction.kind,target:restriction.id,restricted:restriction.restricted,reason:reason.trim()});if(error||data!==true)throw new Error();setRestriction(null);setReason('');toast.success(restriction.restricted?'Study Room participation suspended':'Study Room participation restored');await load();}
  catch{toast.error('Could not change participation. Check administrator access and retry.');}finally{saving.current=false;setBusy(false);}
 };
 const beginRestriction=(kind,id,restricted=true)=>{setRestriction({kind,id,restricted});setReason('');};
 const moderationAction=(kind,id)=>kind==='reply'?review('reply',id,'rejected'):review('post',id,'hidden');
 const total=Number(queue.report_total)||0;
 return <section className="space-y-5">
 <div className="flex flex-wrap gap-3 items-start justify-between"><div><h2 className="text-xl font-bold">Study Room Control Centre</h2><p className="text-sm text-muted-foreground">Posts and replies publish immediately. Review recent activity, prioritize reports and remove harmful material. This is human moderation, not 24-hour surveillance.</p></div><Button type="button" variant="outline" disabled={loading||busy} onClick={load}>Refresh</Button></div>
 {checked&&<p role="status" className="text-xs text-muted-foreground">Last checked {checked.toLocaleTimeString('en-ZA')} · refreshes while this page is open.</p>}
 {error&&<p role="alert">{error}</p>}{loading&&<p role="status">Loading review queue…</p>}
 <label className="block text-sm">Study room<select className="mt-1 w-full max-w-xs rounded-md border bg-background p-2" value={room} disabled={busy||Boolean(restriction)} onChange={e=>{setRoom(e.target.value);setOffset(0);}}><option value="">All rooms</option>{queue.rooms?.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 {restriction&&<Card><CardContent className="pt-4"><form onSubmit={restrict} className="space-y-3"><h3 className="font-semibold">{restriction.restricted?'Suspend this member from all Study Rooms?':'Restore this member’s Study Room access?'}</h3><p className="text-sm">This does not suspend their entire SmartBridge account. Record the reason for the audit trail.</p><label className="block text-sm">Reason<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={()=>setRestriction(null)}>Cancel</Button><Button type="submit" variant={restriction.restricted?'destructive':'default'} disabled={busy||!reason.trim()}>{restriction.restricted?'Confirm suspension':'Confirm restoration'}</Button></div></form></CardContent></Card>}
 <section className="space-y-3"><h3 className="font-semibold">Open reports ({total})</h3><p className="text-sm text-muted-foreground">{queue.oldest_report?'Oldest unresolved: '+new Date(queue.oldest_report).toLocaleString('en-ZA'):'No open reports in this view.'} · Showing up to 50 at a time. Safety-related report categories appear first; staff assess each report.</p>
 {queue.reports?.map(item=>{const kind=item.reply_id?'reply':'post',id=item.reply_id||item.post_id;return <Card key={item.id}><CardContent className="pt-4 space-y-3"><p className="text-xs font-semibold">{item.priority?'Priority safety report · ':''}{item.room_id} · {kind} · {item.reason.replaceAll('_',' ')} · {new Date(item.created_at).toLocaleString('en-ZA')}</p>{item.title&&<h4 className="font-semibold break-words">{item.title}</h4>}<p className="whitespace-pre-wrap break-words">{item.body}</p>{item.comment&&<p className="text-sm whitespace-pre-wrap break-words">Report: {item.comment}</p>}<div className="flex flex-wrap gap-2"><Button type="button" disabled={busy||Boolean(restriction)} onClick={()=>moderationAction(kind,id)}>Remove reported {kind}</Button><Button type="button" variant="outline" disabled={busy||Boolean(restriction)} onClick={()=>review('report',item.id,'resolved')}>Resolve report</Button>{queue.can_restrict&&<Button type="button" variant="destructive" disabled={busy||Boolean(restriction)} onClick={()=>beginRestriction(kind,id)}>Suspend member</Button>}</div></CardContent></Card>;})}
 <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={loading||busy||offset===0||Boolean(restriction)} onClick={()=>setOffset(Math.max(0,offset-PAGE_SIZE))}>Previous reports</Button><Button type="button" variant="outline" disabled={loading||busy||offset+PAGE_SIZE>=total||Boolean(restriction)} onClick={()=>setOffset(offset+PAGE_SIZE)}>Next reports</Button></div></section>
 <section className="space-y-3"><h3 className="font-semibold">Recent published activity (up to 50)</h3>{queue.recent?.map(item=><Card key={item.kind+':'+item.id}><CardContent className="pt-4 space-y-2"><p className="text-xs text-muted-foreground">{item.room_id} · {item.kind} · {item.author_name} · {new Date(item.created_at).toLocaleString('en-ZA')}</p>{item.title&&<h4 className="font-semibold break-words">{item.title}</h4>}<p className="whitespace-pre-wrap break-words">{item.body}</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy||Boolean(restriction)} onClick={()=>moderationAction(item.kind,item.id)}>Remove {item.kind}</Button>{queue.can_restrict&&<Button type="button" variant="destructive" disabled={busy||Boolean(restriction)} onClick={()=>beginRestriction(item.kind,item.id)}>Suspend member</Button>}</div></CardContent></Card>)}</section>
 {queue.can_restrict&&<section className="space-y-3"><h3 className="font-semibold">Restricted members (up to 100)</h3>{queue.restrictions?.map(member=><Card key={member.user_id}><CardContent className="pt-4 space-y-2"><p className="font-semibold break-words">{member.full_name||'Member'}</p><p className="text-sm break-words">{member.reason}</p><Button type="button" variant="outline" disabled={busy||Boolean(restriction)} onClick={()=>beginRestriction('member',member.user_id,false)}>Restore access</Button></CardContent></Card>)}</section>}
 {[['posts','post'],['replies','reply']].map(([key,kind])=><section key={key} className="space-y-3"><h3 className="font-semibold">Earlier pending {key} (showing up to 50)</h3>{(queue[key]||[]).map(item=><Card key={item.id}><CardContent className="pt-4 space-y-3"><p className="text-xs text-muted-foreground">{item.author_name} · {new Date(item.created_at).toLocaleString('en-ZA')}</p>{item.title&&<h4 className="font-semibold break-words">{item.title}</h4>}<p className="whitespace-pre-wrap break-words">{item.body}</p><div className="flex flex-wrap gap-2"><Button type="button" disabled={busy||Boolean(restriction)} onClick={()=>review(kind,item.id,'approved')}>Approve</Button><Button type="button" variant="outline" disabled={busy||Boolean(restriction)} onClick={()=>review(kind,item.id,'rejected')}>Reject</Button></div></CardContent></Card>)}</section>)}
 </section>;
}
