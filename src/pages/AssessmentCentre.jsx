import useAssessmentDraft from '@/hooks/useAssessmentDraft';
import {useState,useEffect,useCallback,useRef} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {STEM_ACTIVITIES} from '@/lib/stem-lab';
import {isReleaseFeatureEnabled} from '@/lib/release-scope';
import {labAssignmentActivity,labEvidenceQuestion,linkedLabAssignment} from '@/lib/lab-assignment';
import {useAuth} from '@/lib/AuthContext';
import {supabase} from '@/lib/supabaseClient';
import {toast} from 'sonner';
import {assessmentAnswers,sameAnswers,sastInput,formatAssessmentDate,learnerAssessmentMetadata,learnerAssessmentDetail} from '@/lib/assessment-integrity';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
const emptyQuestion=()=>({type:'written',prompt:'',marks:5,options:['','','',''],correct_index:0});
const fresh=()=>({lab_id:'',title:'',subject:'Mathematics',grade:10,kind:'assignment',student_id:'',instructions:'',opens_at:'',due_at:'',time_limit_minutes:'',questions:[emptyQuestion()]});
const defaultLabPrompt=a=>'Record your model settings, observations and explanation. '+a.record;
const withLab=(f,id)=>{const a=labAssignmentActivity(id),previous=labAssignmentActivity(f.lab_id);if(!a)return {...f,lab_id:''};const first=f.questions[0]||emptyQuestion();const prompt=!first.prompt.trim()||previous&&first.prompt===defaultLabPrompt(previous)?defaultLabPrompt(a):first.prompt;return {...f,lab_id:a.id,kind:'assignment',subject:a.subject,grade:a.grade,time_limit_minutes:'',title:!f.title.trim()||f.title===previous?.title?a.title:f.title,questions:[{...first,type:'written',prompt},...f.questions.slice(1)]};};
const err=()=>toast.error('Request not confirmed. Check the current record before retrying.');
const deadline=()=>AbortSignal.timeout(15000);
const assessmentFields='id,tutor_id,student_id,title,subject,grade,kind,instructions,questions,due_at,opens_at,time_limit_minutes,max_marks,status,moderation_status,moderation_reason,updated_at';
const submissionFields='id,assessment_id,student_id,status,score,feedback,answers,attachment_path';
function TutorCentre({user}){
 const [params]=useSearchParams();
 const [students,setStudents]=useState([]),[items,setItems]=useState([]),[subs,setSubs]=useState([]),[form,setForm]=useState(()=>withLab(fresh(),isReleaseFeatureEnabled('simulations')?params.get('lab'):null)),[busy,setBusy]=useState(false),[marking,setMarking]=useState({});
 const [error,setError]=useState(''),[loading,setLoading]=useState(true),[limited,setLimited]=useState(false),[subError,setSubError]=useState(false),[subLoading,setSubLoading]=useState(false),[subLimited,setSubLimited]=useState(false);
 const gen=useRef(0),subGen=useRef(0),request=useRef(null),lock=useRef(false);
 const load=useCallback(async()=>{
  const run=++gen.current;setLoading(true);setError('');setItems([]);setStudents([]);setSubs([]);setSubError(false);
  try{
   const [a,b]=await Promise.all([supabase.from('tutor_assessments').select(assessmentFields).eq('tutor_id',user.id).order('created_at',{ascending:false}).order('id').limit(201).abortSignal(deadline()),supabase.from('tutor_bookings').select('student_id,student_name').eq('tutor_id',user.id).in('status',['confirmed','completed']).order('id').limit(501).abortSignal(deadline())]);
   if(a.error||b.error||!Array.isArray(a.data)||!Array.isArray(b.data)||a.data.some(x=>x.tutor_id!==user.id||!Array.isArray(x.questions)))throw Error('Unverified');
   if(run!==gen.current)return;
   const eligible=[...new Map(b.data.slice(0,500).filter(x=>x.student_id).map(x=>[x.student_id,{id:x.student_id,name:x.student_name||'Learner'}])).values()];
   setLimited(a.data.length>200||b.data.length>500);setItems(a.data.slice(0,200));setStudents(eligible);setForm(f=>({...f,student_id:eligible.some(x=>x.id===f.student_id)?f.student_id:''}));
  }catch{if(run===gen.current)setError('Assessments or eligible bookings could not be verified.');}
  finally{if(run===gen.current)setLoading(false);}
 },[user.id]);
 useEffect(()=>{void load();return()=>{gen.current++;subGen.current++;};},[load]);
 const loadSubs=useCallback(async()=>{
  const run=++subGen.current;setSubs([]);setSubError(false);setSubLimited(false);
  if(!items.length){setSubLoading(false);return;}setSubLoading(true);
  try{
   const ids=items.map(x=>x.id);
   // Only completed/submitted work is retrieved by the marking interface.
   const {data,error}=await supabase.from('tutor_assessment_submissions').select(submissionFields).in('assessment_id',ids).in('status',['submitted','marked']).order('id').limit(501).abortSignal(deadline());
   if(error||!Array.isArray(data)||data.some(x=>!items.some(a=>a.id===x.assessment_id&&a.student_id===x.student_id)||!['submitted','marked'].includes(x.status)))throw Error('Unverified');
   if(run===subGen.current){setSubs(data.slice(0,500));setSubLimited(data.length>500);}
  }catch{if(run===subGen.current)setSubError(true);}
  finally{if(run===subGen.current)setSubLoading(false);}
 },[items]);
 useEffect(()=>{void loadSubs();return()=>{subGen.current++;};},[loadSubs]);
 const mutate=async fn=>{if(lock.current)return;lock.current=true;setBusy(true);try{await fn();}catch{err();}finally{lock.current=false;setBusy(false);}};
 const change=(k,v)=>setForm(f=>({...f,[k]:v}));
 const chooseLab=id=>setForm(f=>withLab(f,id));
 const question=(i,k,v)=>setForm(f=>({...f,questions:f.questions.map((q,j)=>j===i?{...q,[k]:v}:q)}));
 const save=()=>mutate(async()=>{
  if(loading||error||!students.some(s=>s.id===form.student_id)||form.title.trim().length<3||form.subject.trim().length<2||!form.opens_at||!form.due_at||form.questions.some(q=>q.prompt.trim().length<3||(q.type==='mcq'&&(q.options.some(o=>!o.trim())||new Set(q.options.map(o=>o.trim().toLowerCase())).size!==4))))return toast.error('Complete required fields, valid questions and four distinct options.');
  let opens,due;try{opens=sastInput(form.opens_at);due=sastInput(form.due_at);}catch{return toast.error('Choose valid South African dates and times.');}
  if(Date.parse(due)<=Date.parse(opens)||Date.parse(due)<=Date.now())return toast.error('Choose valid opening and future due dates.');
  const timeLimit=form.time_limit_minutes?Number(form.time_limit_minutes):null;
  const max_marks=form.questions.reduce((sum,q)=>sum+Number(q.marks),0);
  if((timeLimit!==null&&(!Number.isInteger(timeLimit)||timeLimit<5||timeLimit>240))||max_marks>500||max_marks<1||!Number.isInteger(max_marks)||form.questions.some(q=>!Number.isInteger(Number(q.marks))||Number(q.marks)<1||Number(q.marks)>100))return toast.error('Check marks and optional 5–240 minute time limit.');
  const questions=form.questions.map(q=>q.type==='mcq'?{type:q.type,prompt:q.prompt.trim(),marks:Number(q.marks),options:q.options.map(o=>o.trim()),correct_index:Number(q.correct_index)}:{type:'written',prompt:q.prompt.trim(),marks:Number(q.marks)});
  if(form.lab_id){const a=labAssignmentActivity(form.lab_id);if(!isReleaseFeatureEnabled('simulations')||!a||form.kind!=='assignment'||a.subject!==form.subject||a.grade!==Number(form.grade)||questions[0]?.type!=='written')return toast.error('Keep the selected experiment’s grade, subject and written evidence question.');try{questions[0]=labEvidenceQuestion(a.id,questions[0]);}catch{return toast.error('Choose a valid experiment and evidence question.');}}
  const payload={tutor_id:user.id,student_id:form.student_id,title:form.title.trim(),subject:form.subject.trim(),grade:Number(form.grade),kind:form.kind,instructions:form.instructions,opens_at:opens,due_at:due,time_limit_minutes:timeLimit,questions,max_marks,status:'draft'};
  const key=JSON.stringify(payload);if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  const id=request.current.id;
  const exact=row=>row?.id===id&&row.tutor_id===user.id&&row.student_id===payload.student_id&&row.title===payload.title&&row.subject===payload.subject&&row.grade===payload.grade&&row.kind===payload.kind&&row.instructions===payload.instructions&&Date.parse(row.opens_at)===Date.parse(opens)&&Date.parse(row.due_at)===Date.parse(due)&&row.time_limit_minutes===timeLimit&&row.max_marks===max_marks&&row.status==='draft'&&row.moderation_status==='pending'&&Array.isArray(row.questions)&&row.questions.length===questions.length&&row.questions.every((q,i)=>Object.keys(questions[i]).every(k=>JSON.stringify(q[k])===JSON.stringify(questions[i][k])));
  try{const {data,error}=await supabase.from('tutor_assessments').insert({...payload,id}).select(assessmentFields).abortSignal(deadline()).maybeSingle();if(error||!exact(data))throw Error('Unconfirmed');}
  catch{const {data,error}=await supabase.from('tutor_assessments').select(assessmentFields).eq('id',id).eq('tutor_id',user.id).abortSignal(deadline()).maybeSingle();if(error||!exact(data))throw Error('Unconfirmed');}
  request.current=null;toast.success('Draft created for admin review. You can publish only after approval.');setForm(fresh());await load();
 });
 const changeStatus=(a,status)=>mutate(async()=>{
  const {data,error}=await supabase.from('tutor_assessments').update({status}).eq('id',a.id).eq('tutor_id',user.id).eq('status',a.status).eq('updated_at',a.updated_at).select('id,tutor_id,status').abortSignal(deadline()).maybeSingle();
  if(error||data?.id!==a.id||data.tutor_id!==user.id||data.status!==status){await load();throw Error('Unconfirmed');}
  toast.success(status==='published'?'Assessment published.':'Assessment closed.');await load();
 });
 const resubmit=a=>mutate(async()=>{const {data,error}=await supabase.rpc('request_tutor_assessment_review',{p_assessment:a.id}).abortSignal(deadline());if(error||data!==true){await load();throw Error('Unconfirmed');}toast.success('Sent back for admin review');await load();});
 const mark=(s,a)=>mutate(async()=>{
  const m=marking[s.id]||{},score=m.score===undefined?s.score:m.score,feedback=m.feedback===undefined?s.feedback:m.feedback;
  if(score===null||score===''||!Number.isFinite(Number(score))||Number(score)<0||Number(score)>a.max_marks||Math.abs(Number(score)*100-Math.round(Number(score)*100))>0.00001)return toast.error('Enter a mark within the maximum with at most two decimal places.');
  const {error}=await supabase.rpc('mark_tutor_assessment',{p_submission:s.id,p_score:Number(score),p_feedback:feedback}).abortSignal(deadline());
  const {data,error:readError}=await supabase.from('tutor_assessment_submissions').select('id,assessment_id,student_id,score,feedback,status').eq('id',s.id).eq('assessment_id',a.id).eq('student_id',s.student_id).abortSignal(deadline()).maybeSingle();
  if(readError||data?.id!==s.id||data.status!=='marked'||Number(data.score)!==Number(score)||data.feedback!==feedback){await loadSubs();if(error)throw error;throw Error('Mark not confirmed');}
  setMarking(v=>{const next={...v};delete next[s.id];return next;});toast.success('Mark saved');await loadSubs();
 });
 const openFile=async(s,a)=>{if(!['submitted','marked'].includes(s.status)||typeof s.attachment_path!=='string'||!s.attachment_path.startsWith(a.id+'/'+s.student_id+'/'))return err();
  try{const {data,error}=await supabase.storage.from('tutor-assessments').createSignedUrl(s.attachment_path,60);if(error||typeof data?.signedUrl!=='string'||!data.signedUrl.startsWith('https://'))throw Error('Unavailable');window.open(data.signedUrl,'_blank','noopener,noreferrer');}catch{err();}
 };
 return <div className="w-full min-w-0 space-y-5">
 <Card className="min-w-0 overflow-hidden"><CardHeader><CardTitle>Set an assessment or lab investigation</CardTitle><p className="text-sm text-muted-foreground">Create questions here, save your draft and wait for admin approval before publishing.</p></CardHeader><CardContent className="min-w-0 space-y-4"><fieldset disabled={busy||loading} className="min-w-0 space-y-4">
 <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
 <label>Assigned learner<select className="block min-h-11 min-w-0 w-full rounded border bg-background p-2" value={form.student_id} onChange={e=>change('student_id',e.target.value)}><option value="">Select learner with confirmed booking</option>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 {isReleaseFeatureEnabled('simulations')&&<div className="sm:col-span-2 rounded-xl border bg-muted/30 p-4 space-y-2"><label htmlFor="assigned-lab" className="block font-semibold">SmartBridge Lab experiment (optional)</label><select id="assigned-lab" className="block min-h-11 w-full rounded border bg-background p-2" value={form.lab_id} onChange={e=>chooseLab(e.target.value)}><option value="">No experiment · standard assessment</option>{STEM_ACTIVITIES.map(a=><option key={a.id} value={a.id}>Grade {a.grade} · {a.subject} · {a.title}</option>)}</select>{form.lab_id?<p className="text-sm text-muted-foreground">Learners open the selected lab, record model evidence and submit their written observations for your feedback. The usual admin review applies. <Link className="underline font-semibold text-primary" to={'/stem-lab/'+form.lab_id} target="_blank" rel="noopener noreferrer">Preview experiment (new tab)</Link></p>:<p className="text-sm text-muted-foreground">Choose an experiment to prepare a practical investigation with a written evidence question.</p>}</div>}
 <label>Assessment type<select disabled={!!form.lab_id} className="block border rounded p-2 w-full bg-background" value={form.kind} onChange={e=>change('kind',e.target.value)}>{['quiz','test','assignment','exam'].map(t=><option key={t}>{t}</option>)}</select></label>
 <label className="min-w-0">Title<Input className="mt-1 w-full min-w-0" value={form.title} maxLength={160} onChange={e=>change('title',e.target.value)}/></label>
 <label className="min-w-0">Subject<Input className="mt-1 w-full min-w-0" value={form.subject} disabled={!!form.lab_id} maxLength={100} onChange={e=>change('subject',e.target.value)}/></label>
 <label>Grade<select disabled={!!form.lab_id} className="block border rounded p-2 w-full bg-background" value={form.grade} onChange={e=>change('grade',Number(e.target.value))}>{[10,11,12].map(g=><option key={g} value={g}>{g}</option>)}</select></label>
 <label className="min-w-0">Time limit (minutes, optional)<Input className="mt-1 w-full min-w-0" type="number" min="5" max="240" disabled={!!form.lab_id} value={form.time_limit_minutes} onChange={e=>change('time_limit_minutes',e.target.value)}/></label>
 <label className="min-w-0">Opening time (SAST)<Input className="mt-1 w-full min-w-0" type="datetime-local" value={form.opens_at} onChange={e=>change('opens_at',e.target.value)}/></label>
 <label className="min-w-0">Due date (SAST)<Input className="mt-1 w-full min-w-0" type="datetime-local" value={form.due_at} onChange={e=>change('due_at',e.target.value)}/></label>
 </div><label className="block min-w-0">Instructions<Textarea className="mt-1 w-full min-w-0" maxLength={5000} value={form.instructions} onChange={e=>change('instructions',e.target.value)}/></label>
 {form.questions.map((q,i)=><div key={i} className="min-w-0 space-y-3 rounded border p-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><strong>Question {i+1}</strong><Button variant="outline" disabled={form.questions.length===1||!!form.lab_id&&i===0} onClick={()=>change('questions',form.questions.filter((_,j)=>j!==i))}>Remove</Button></div>
 <Textarea className="w-full min-w-0" placeholder="Question text" maxLength={2000} value={q.prompt} onChange={e=>question(i,'prompt',e.target.value)}/>
 <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7rem]"><select disabled={!!form.lab_id&&i===0} className="min-h-11 max-w-full rounded border bg-background p-2" value={q.type} onChange={e=>question(i,'type',e.target.value)}><option value="written">Written answer</option><option value="mcq">Multiple choice</option></select><Input className="min-w-0 w-full" aria-label="Marks" type="number" min="1" max="100" value={q.marks} onChange={e=>question(i,'marks',e.target.value)}/></div>
 {q.type==='mcq'&&<div className="space-y-2">{q.options.map((v,j)=><Input key={j} aria-label={'Option '+(j+1)} placeholder={'Option '+(j+1)} value={v} onChange={e=>question(i,'options',q.options.map((o,k)=>k===j?e.target.value:o))}/>)}<label>Correct option <select className="border rounded p-2 bg-background" value={q.correct_index} onChange={e=>question(i,'correct_index',Number(e.target.value))}>{[0,1,2,3].map(n=><option key={n} value={n}>{n+1}</option>)}</select></label></div>}
 </div>)}
 <div className="flex flex-col gap-2 sm:flex-row"><Button className="w-full sm:w-auto" variant="outline" disabled={form.questions.length>=50} onClick={()=>change('questions',[...form.questions,emptyQuestion()])}>Add question</Button><Button className="w-full sm:w-auto" disabled={busy||loading||!!error||!students.length} onClick={save}>Save draft</Button></div>
 {loading&&<p role="status">Checking eligible bookings and assessments…</p>}{error&&<div role="alert"><p>{error}</p><Button onClick={load} variant="outline">Retry</Button></div>}{limited&&<p className="text-xs text-muted-foreground">Showing a bounded sample of up to 200 assessments and 500 bookings.</p>}{!loading&&!error&&!students.length&&<p className="text-sm text-muted-foreground">No eligible learner bookings yet. Once a learner has a confirmed or completed booking with you, you can assign them an assessment.</p>}
 </fieldset></CardContent></Card>
 <Card className="min-w-0 overflow-hidden"><CardHeader><CardTitle>Assessment management and marking</CardTitle></CardHeader><CardContent className="space-y-4">
 {!loading&&!error&&!items.length&&<p>No assessments in this verified sample.</p>}{subLoading&&<p role="status">Checking submitted work…</p>}{subError&&<div role="alert"><p>Submitted work could not be verified.</p><Button variant="outline" onClick={loadSubs}>Retry submissions</Button></div>}{subLimited&&<p className="text-xs text-muted-foreground">Showing up to 500 submitted records.</p>}
 {items.map(a=><div key={a.id} className="border rounded p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><div><strong>{a.title}</strong>{linkedLabAssignment(a)&&<p className="text-sm font-semibold text-primary">Lab investigation · {linkedLabAssignment(a).title}</p>}<p>{a.kind} · {a.subject} · {a.max_marks} marks · {a.status} · Review: {a.moderation_status||'pending'}</p>{a.moderation_reason&&<p className="text-sm">Moderator: {a.moderation_reason}</p>}<p className="text-xs">Due {formatAssessmentDate(a.due_at)}</p></div>{a.status==='draft'&&a.moderation_status==='approved'?<Button disabled={busy} onClick={()=>changeStatus(a,'published')}>Publish</Button>:a.status==='draft'&&a.moderation_status==='rejected'?<Button disabled={busy} variant="outline" onClick={()=>resubmit(a)}>Request another review</Button>:a.status==='published'?<Button disabled={busy} variant="outline" onClick={()=>changeStatus(a,'closed')}>Close</Button>:null}</div>
 {subs.filter(s=>s.assessment_id===a.id).map(s=><div key={s.id} className="bg-muted/30 rounded p-3 space-y-2"><p className="text-sm">{students.find(x=>x.id===s.student_id)?.name||'Learner'} · {s.status} {s.score!==null?'· '+s.score+'/'+a.max_marks:''}</p>
 {s.status!=='in_progress'&&<>{a.questions.map((q,i)=><p key={i} className="text-sm"><strong>Question {i+1}:</strong> {q.prompt} — {String(s.answers?.[i]??'No answer')}</p>)}
 {s.attachment_path&&<Button variant="outline" onClick={()=>openFile(s,a)}>View uploaded work</Button>}
 <Input aria-label="Mark" type="number" min="0" max={a.max_marks} placeholder="Score" value={marking[s.id]?.score??s.score??''} onChange={e=>setMarking(m=>({...m,[s.id]:{...m[s.id],score:e.target.value}}))}/>
 <Textarea aria-label="Feedback" placeholder="Tutor feedback" maxLength={5000} value={marking[s.id]?.feedback??s.feedback??''} onChange={e=>setMarking(m=>({...m,[s.id]:{...m[s.id],feedback:e.target.value}}))}/>
 <Button disabled={busy} onClick={()=>mark(s,a)}>Save mark and feedback</Button></>}
 </div>)}</div>)}
 </CardContent></Card></div>;
}
function StudentCentre({user}){
 const draft=useAssessmentDraft();const {answers,setAnswers}=draft;
 const [items,setItems]=useState([]),[current,setCurrent]=useState(null),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[unconfirmed,setUnconfirmed]=useState(false);
 const lock=useRef(false),gen=useRef(0),attempt=useRef(null);
 const load=useCallback(async()=>{const run=++gen.current;setItems([]);setLoading(true);setError('');
  try{const {data,error}=await supabase.rpc('my_tutor_assessments').abortSignal(deadline());if(error||!Array.isArray(data))throw Error('Unverified');
   const metadata=data.map(learnerAssessmentMetadata);if(run===gen.current)setItems(metadata);
  }catch{if(run===gen.current)setError('Your assigned assessments could not be verified.');}
  finally{if(run===gen.current)setLoading(false);}
 },[]);
 useEffect(()=>{void load();return()=>{gen.current++;};},[load]);
 const run=async fn=>{if(lock.current)return;lock.current=true;setBusy(true);try{await fn();}catch{err();}finally{lock.current=false;setBusy(false);}};
 const start=a=>run(async()=>{const {data,error}=await supabase.rpc('start_tutor_assessment',{p_assessment:a.id}).abortSignal(deadline());if(error||typeof data!=='string'||!data)throw Error('Assessment start not confirmed');const {data:list,error:listError}=await supabase.rpc('my_tutor_assessments').abortSignal(deadline());if(listError||!Array.isArray(list))throw Error('Assessment detail unavailable');const detail=learnerAssessmentDetail(list.find(x=>x.id===a.id),a.id);await draft.load(a.id);setCurrent(detail);setFile(null);setUnconfirmed(false);attempt.current=null;});
 const back=()=>run(async()=>{if(unconfirmed)return toast.warning('Check your pending submission before leaving this page.');await draft.persist();draft.close();setCurrent(null);await load();});
 const reopen=()=>run(async()=>{if(!current||!window.confirm('Discard these unsaved local changes and reopen the saved server draft? Copy any unsaved work you need first.'))return;await draft.load(current.id);});
 const finish=async()=>{toast.success('Assessment submission confirmed.');draft.close();setCurrent(null);setFile(null);setUnconfirmed(false);attempt.current=null;await load();};
 const readReceipt=async snapshot=>{
  const {data,error}=await supabase.from('tutor_assessment_submissions').select('id,assessment_id,student_id,status,answers,attachment_path').eq('assessment_id',snapshot.id).eq('student_id',user.id).abortSignal(deadline()).maybeSingle();
  if(error||data?.assessment_id!==snapshot.id||data.student_id!==user.id)throw Error('Could not verify submission');
  if(['submitted','marked'].includes(data.status)){
   if(!sameAnswers(data.answers,snapshot.answers)||data.attachment_path!==snapshot.path)throw Error('A different submission exists. Contact support.');
   return true;
  }
  if(data.status!=='in_progress')throw Error('Could not verify submission');return false;
 };
 const submit=()=>run(async()=>{
  if(!current)return;
  if(!attempt.current){
   if(!window.confirm('Submit your work? You cannot edit it after submitting.'))return;
   await draft.persist();
   const snapshot=assessmentAnswers(answers);
   if(file&&(file.size<1||file.size>10485760||!['application/pdf','image/png','image/jpeg'].includes(file.type)))return toast.error('Use PDF, PNG or JPEG up to 10 MB.');
   const path=file?current.id+'/'+user.id+'/'+crypto.randomUUID()+'.'+(file.type==='application/pdf'?'pdf':file.type==='image/png'?'png':'jpg'):null;
   attempt.current={id:current.id,answers:snapshot,path,file,uploaded:false,submitted:false};
  }
  const snapshot=attempt.current;
  if(snapshot.id!==current.id)throw Error('Assessment changed');
  setUnconfirmed(true);
  try{
   if(snapshot.submitted&&await readReceipt(snapshot)){await finish();return;}
   if(snapshot.file&&!snapshot.uploaded){
    // One durable object path per attempt. An uncertain upload is checked before retry; never create a second object.
    const directory=snapshot.path.slice(0,snapshot.path.lastIndexOf('/')),name=snapshot.path.split('/').at(-1);
    const check=async()=>{const {data,error}=await supabase.storage.from('tutor-assessments').list(directory,{limit:5,search:name});if(error||!Array.isArray(data))throw Error('Attachment not verified');return data.some(o=>o.name===name&&Number(o.metadata?.size)===snapshot.file.size);};
    if(snapshot.uploadAttempted){if(await check())snapshot.uploaded=true;}
    if(!snapshot.uploaded){
     snapshot.uploadAttempted=true;
     const {data,error}=await supabase.storage.from('tutor-assessments').upload(snapshot.path,snapshot.file,{contentType:snapshot.file.type,upsert:false});
     if(error||data?.path!==snapshot.path){if(!await check())throw Error('Attachment not confirmed');}
     snapshot.uploaded=true;
    }
   }
   snapshot.submitted=true;
   const {data,error}=await supabase.rpc('submit_tutor_assessment',{p_assessment:snapshot.id,p_answers:snapshot.answers,p_attachment:snapshot.path}).abortSignal(deadline());
   if(!error&&['submitted','marked'].includes(data?.status)&&Number(data.max_marks)===Number(current.max_marks)){await finish();return;}
   if(await readReceipt(snapshot)){await finish();return;}
   throw Error('Submission is not confirmed; retry the same saved attempt.');
  }catch{toast.error('Submission not confirmed. Your work is kept here. Check or retry the same submission.');}
 });
 return <div className="space-y-4">{current?<Card><CardHeader><CardTitle>{current.title}</CardTitle></CardHeader><CardContent className="space-y-4">
 {current.lab&&<section className="rounded-xl border bg-muted/30 p-4 space-y-2"><h3 className="font-semibold">Assigned experiment: {current.lab.title}</h3><p className="text-sm">Open the experiment in a separate tab, then return here to submit your observations. Model trials and notes are not sent automatically; copy the relevant observations into your answer.</p><Link to={current.lab.path} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">Open assigned experiment (new tab)</Link></section>}
 <p>{current.instructions}</p><div className="rounded-lg border bg-muted/30 p-3"><p className="text-sm" role="status">{draft.status}</p><p className="text-sm">{draft.remaining===null?'':draft.remaining===0?'Time has ended — saved work is preserved.':`Time remaining: ${Math.floor(draft.remaining/60)}m ${draft.remaining%60}s`}</p>{draft.status.startsWith('Not saved')&&(draft.status.includes('another session')?<Button variant="outline" disabled={busy} onClick={reopen}>Reopen saved draft</Button>:<Button variant="outline" disabled={busy} onClick={()=>draft.persist().catch(err)}>Retry saving</Button>)}<p className="mt-1 text-xs text-muted-foreground">Text answers save automatically. Attachments must be selected again after reopening. Keep this page open until it says Saved. A conflicting draft from another tab will never be overwritten automatically.</p></div><p className="text-sm">Due {formatAssessmentDate(current.due_at)}{current.time_limit_minutes?' · Time limit: '+current.time_limit_minutes+' minutes from start':''}</p>
 {current.questions.map((q,i)=><div key={i} className="space-y-2"><strong>{i+1}. {q.prompt} ({q.marks} marks)</strong>{q.type==='mcq'?q.options.map((v,j)=><label key={j} className="flex gap-2"><input disabled={busy||unconfirmed||draft.remaining===0} type="radio" name={'q'+i} checked={answers[i]===String(j)} onChange={()=>setAnswers(a=>({...a,[i]:String(j)}))}/>{v}</label>):<Textarea disabled={busy||unconfirmed||draft.remaining===0} maxLength={10000} value={answers[i]||''} onChange={e=>setAnswers(a=>({...a,[i]:e.target.value}))}/>}</div>)}
 <label>Optional handwritten work (PDF/JPEG/PNG, 10 MB maximum)<Input type="file" disabled={busy||unconfirmed||draft.remaining===0} accept=".pdf,.png,.jpg,.jpeg" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
 <Button disabled={busy||(!unconfirmed&&draft.remaining===0)} onClick={submit}>{unconfirmed?'Check or retry submission':'Submit assessment'}</Button> <Button disabled={busy||unconfirmed} variant="outline" onClick={back}>Save and back</Button>{unconfirmed&&<><p role="status" className="text-sm text-muted-foreground">Submission not yet confirmed. Keep this page open and check the same attempt.</p>{!attempt.current?.submitted&&<Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm('No submission was sent. Return to editing? Any uploaded file may still exist privately.')){attempt.current=null;setUnconfirmed(false);}}}>Return to editing</Button>}</>}
 </CardContent></Card>:<><h2 className="text-xl font-semibold">My assigned assessments</h2>{loading&&<p role="status">Checking assigned assessments…</p>}{error&&<div role="alert"><p>{error}</p><Button onClick={load} variant="outline">Retry</Button></div>}{!loading&&!error&&!items.length&&<p>No assigned assessments yet.</p>}
 {items.map(a=><Card key={a.id}><CardContent className="pt-5 flex flex-wrap justify-between gap-3"><div><strong>{a.title}</strong>{a.lab&&<p className="text-sm font-semibold text-primary">Lab investigation · {a.lab.title}</p>}<p>{a.kind} · {a.subject} · Grade {a.grade} · {a.max_marks} marks</p><p className="text-xs">Opens {formatAssessmentDate(a.opens_at)} · Due {formatAssessmentDate(a.due_at)}</p><p className="text-sm">{a.submission_status||'Not started'}{a.score!=null?' · '+a.score+'/'+a.max_marks:''}</p>{a.submission_status==='marked'&&a.feedback&&<p>Feedback: {a.feedback}</p>}</div>
 {(!a.submission_status||a.submission_status==='in_progress')&&a.status==='published'&&new Date(a.opens_at)<=new Date()&&new Date(a.due_at)>new Date()&&<Button disabled={busy} onClick={()=>start(a)}>{a.submission_status?'Resume':'Start'}</Button>}
 </CardContent></Card>)}</>}</div>;
}
export default function AssessmentCentre(){const {user}=useAuth();if(!user)return <p>Sign in first.</p>;const tutor=['tutor','sace_tutor','student_tutor'].includes(user.role);return <main className="mx-auto w-full max-w-5xl min-w-0 space-y-5 px-3 py-5 pb-24 sm:p-6"><h1 className="break-words text-2xl font-bold sm:text-3xl">Assessment Centre</h1><p className="text-muted-foreground">Tutor-set quizzes, tests, lab investigations, assignments and exams.</p>{tutor?<TutorCentre key={user.id} user={user}/>:user.role==='student'?<StudentCentre key={user.id} user={user}/>:<p>Available to learners and approved tutors.</p>}</main>;}
