import {useState,useEffect,useCallback,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {SUBJECTS} from '@/lib/subjects';
import {curriculumCheckpoints,exactCheckpoint} from '@/lib/curriculum-checkpoints';
import {Card,CardHeader,CardTitle,CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Progress} from '@/components/ui/progress';
import {BookOpen,CheckCircle2,Circle,ExternalLink} from 'lucide-react';
const FIELDS='id,student_id,subject,topic_id,completed';
const scoped=(data,actor,subject)=>Array.isArray(data)&&data.length<=500&&data.every(r=>r?.student_id===actor&&r.subject===subject&&typeof r.topic_id==='string'&&typeof r.completed==='boolean')&&new Set(data.map(r=>r.topic_id)).size===data.length;
export default function SyllabusTopicTracker({user,profile}){
 if(!user?.id)return null;
 const subjects=SUBJECTS.filter(s=>profile?.grade&&s.grades.includes(profile.grade)&&profile.subjects?.includes(s.code));
 if(profile?.track==='postschool')return <Card><CardHeader><CardTitle>Study Topic Tracker</CardTitle></CardHeader><CardContent><p className="text-sm">This school curriculum planner covers Grades 10–12. Use the study planner for your college or university work.</p></CardContent></Card>;
 if(!profile?.grade||!subjects.length)return <Card><CardHeader><CardTitle>Study Topic Tracker</CardTitle></CardHeader><CardContent><p className="text-sm">Choose your grade and subjects in your study profile before using the school curriculum checklist.</p></CardContent></Card>;
 return <Tracker key={user.id+':'+profile.grade+':'+subjects.map(s=>s.code).join(',')} user={user} grade={profile.grade} subjects={subjects}/>;
}
function Tracker({user,grade,subjects}){
 const [code,setCode]=useState(subjects[0].code),[term,setTerm]=useState(1),[snapshot,setSnapshot]=useState({key:'',rows:[],state:'loading'}),[message,setMessage]=useState(''),[saving,setSaving]=useState(false);
 const generation=useRef(0),lock=useRef(false);
 const plan=curriculumCheckpoints(code,grade,term),subject=subjects.find(s=>s.code===code),key=user.id+':'+subject.name;
 const scope=snapshot.key===key&&snapshot.state==='verified',checklist=scope?snapshot.rows:[];
 const completed=plan?.topics.filter(t=>checklist.some(r=>exactCheckpoint(r,user.id,subject.name,t.id))).length||0;
 const earlier=scope?checklist.filter(r=>r.completed&&!r.topic_id.startsWith('atp1-')).length:0;
 const read=useCallback(async()=>{
  const {data,error}=await withTimeout(supabase.from('syllabus_progress').select(FIELDS).eq('student_id',user.id).eq('subject',subject.name).limit(501).retry(false));
  if(error||!scoped(data,user.id,subject.name))throw Error('Study records unavailable.');return data;
 },[user.id,subject.name]);
 const load=useCallback(async()=>{const run=++generation.current;setSnapshot({key,rows:[],state:'loading'});setMessage('');
  try{const rows=await read();if(run===generation.current)setSnapshot({key,rows,state:'verified'});}catch{if(run===generation.current)setSnapshot({key,rows:[],state:'error'});}
 },[read,key]);
 useEffect(()=>{load();return()=>{++generation.current;};},[load]);
 const toggle=async topic=>{
  if(!scope||lock.current||!plan?.topics.some(x=>x.id===topic))return;
  lock.current=true;setSaving(true);setMessage('');const run=generation.current;const wasChecked=checklist.some(r=>exactCheckpoint(r,user.id,subject.name,topic));
  try{
   const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==user.id||!identity.user.email)throw Error('Sign in again to save your checklist.');
   if(wasChecked){
    await withTimeout(supabase.from('syllabus_progress').delete().eq('student_id',user.id).eq('subject',subject.name).eq('topic_id',topic).select('id').retry(false)).catch(()=>null);
   }else{
    await withTimeout(supabase.from('syllabus_progress').upsert({student_id:user.id,student_email:identity.user.email,subject:subject.name,topic_id:topic,completed:true,completed_at:new Date().toISOString()},{onConflict:'student_id,subject,topic_id'}).select(FIELDS).retry(false)).catch(()=>null);
   }
   // Exact own persisted result, not an optimistic toast or an unrelated activity log.
   const rows=await read();if(rows.some(r=>exactCheckpoint(r,user.id,subject.name,topic))===wasChecked)throw Error('Change not confirmed. Refresh your study checklist.');
   if(run===generation.current){setSnapshot({key,rows,state:'verified'});setMessage(wasChecked?'Study checkpoint reopened.':'Study checkpoint saved.');}
  }catch(e){if(run===generation.current){setSnapshot({key,rows:[],state:'error'});setMessage(e.message||'Change not confirmed.');}}
  finally{lock.current=false;setSaving(false);}
 };
 return <Card className="min-w-0" role="region" aria-label="Personal curriculum study checkpoints"><CardHeader className="space-y-2">
 <CardTitle className="text-base flex items-center gap-2"><BookOpen className="w-5 h-5 text-primary shrink-0"/> Study Topic Tracker</CardTitle><p className="text-sm text-muted-foreground">Personal study checkpoints for your selected {grade} subjects. They are not official assessment marks, teacher verification, or a complete syllabus.</p>
 </CardHeader><CardContent className="space-y-4">
 <div className="grid sm:grid-cols-2 gap-3">
 <label className="block text-sm">Study subject<select aria-label="Checklist subject" className="w-full min-h-11 border rounded-md bg-background p-2" value={code} disabled={saving} onChange={e=>{setCode(e.target.value);setMessage('');}}>{subjects.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
 <label className="block text-sm">Study term<select aria-label="Checklist term" className="w-full min-h-11 border rounded-md bg-background p-2" value={term} disabled={saving} onChange={e=>{setTerm(Number(e.target.value));setMessage('');}}>{[1,2,3,4].map(t=><option key={t} value={t}>Term {t}</option>)}</select></label>
 </div>
 {plan?<><div className="bg-muted/50 rounded-lg p-3 space-y-2 text-sm"><p>{plan.note}</p><a className="inline-flex items-center gap-2 underline break-words" href={plan.sourceURL} target="_blank" rel="noopener noreferrer">Official DBE annual teaching plan · PDF page {plan.page}<ExternalLink className="w-4 h-4 shrink-0"/></a><p className="text-xs text-muted-foreground">Compare with your teacher’s current plan and any school-specific adjustments. Select the term you want to study.</p></div>
 {scope?<div className="space-y-2"><div className="flex justify-between gap-2 text-sm"><span>Self-recorded study checkpoints</span><strong>{completed} of {plan.topics.length}</strong></div><Progress value={100*completed/plan.topics.length} aria-label="Study checklist completion"/></div>:<div role={snapshot.state==='error'?'alert':'status'} className="border rounded-lg p-3 text-sm">{snapshot.state==='error'?<>Study checklist could not be verified. <Button variant="outline" size="sm" onClick={load}>Retry checklist</Button></>:'Checking your saved study checkpoints…'}</div>}
 <div className="space-y-2">{plan.topics.map(t=>{const checked=scope&&checklist.some(r=>exactCheckpoint(r,user.id,subject.name,t.id));return <button type="button" key={t.id} role="checkbox" aria-label={t.label} aria-checked={checked} disabled={!scope||saving} onClick={()=>toggle(t.id)} className="w-full flex items-center gap-3 rounded-lg border p-3 text-left text-sm min-h-11 disabled:opacity-60 disabled:cursor-not-allowed">{checked?<CheckCircle2 className="w-5 h-5 text-green-600 shrink-0"/>:<Circle className="w-5 h-5 text-muted-foreground shrink-0"/>}<span className="break-words">{t.label}</span></button>;})}</div>
 {earlier>0&&<p className="text-xs text-muted-foreground">{earlier} earlier unscoped checklist record{earlier===1?' is':'s are'} preserved; not counted as grade-specific study completion.</p>}</>:<p role="status">A verified term reference is not available for this subject.</p>}
 {saving&&<p role="status">Checking saved result…</p>}{message&&<p role="status" className="text-sm">{message}</p>}
 </CardContent></Card>;
}
