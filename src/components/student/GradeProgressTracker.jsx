import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { SUBJECTS } from '@/lib/subjects';
import { readStudyProfile } from '@/components/student/LearnerStudyProfile';
import { Link } from 'react-router-dom';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {withTimeout} from '@/lib/auth-utils';
import {learnerStudyActivityKey} from '@/hooks/useLearnerStudyActivity';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, Plus, BookOpen, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
const GRADES = ['Grade 10', 'Grade 11', 'Grade 12'];
const progressKey=id=>['subject-study-progress',id];
function pendingKey(id){return 'smartbridge-study-log-pending:'+id;}
function readPending(id){
 try{
  const raw=JSON.parse(sessionStorage.getItem(pendingKey(id)));
  if(raw&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.id)&&SUBJECTS.some(s=>s.name===raw.subject)&&GRADES.includes(raw.grade))return raw;
 }catch{/* storage may be unavailable */}
 return null;
}
function storePending(id,pending){
 try{
  if(pending)sessionStorage.setItem(pendingKey(id),JSON.stringify(pending));
  else sessionStorage.removeItem(pendingKey(id));
 }catch{/* in-memory request ID still protects retries within this workspace */}
}
export default function GradeProgressTracker({user}) {
 return user?.id?<SubjectStudyProgress key={user.id} user={user}/>:null;
}
function SubjectStudyProgress({user}) {
  const queryClient=useQueryClient();
  const writeInFlight=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const profile=readStudyProfile(user?.user_metadata?.learner_study_profile);
  const preferred=SUBJECTS.filter(s=>profile.subjects.includes(s.code));
  const initialForm=()=>({subject:preferred[0]?.name||'',grade:profile.grade||''});
  const [pending,setPending]=useState(()=>readPending(user.id));
  const [showForm,setShowForm]=useState(()=>Boolean(pending));
  const [saving,setSaving]=useState(false);
  const [writeError,setWriteError]=useState(null);
  const [form,setForm]=useState(()=>pending?{subject:pending.subject,grade:pending.grade}:initialForm());
  const {data:progress=[],isLoading:loading,error:readFailure,isFetching,refetch}=useQuery({
    queryKey:progressKey(user.id),retry:false,
    queryFn:async({signal})=>{
      const {data,error}=await withTimeout(supabase.from('study_progress').select('id,subject,grade,study_sessions,last_access').eq('student_id',user.id).order('subject').limit(100).abortSignal(signal),10000);
      if(error||!Array.isArray(data)||data.some(row=>!row?.id||typeof row.subject!=='string'||!row.subject.trim()||typeof row.grade!=='string'||!(typeof row.study_sessions==='number'||(typeof row.study_sessions==='string'&&/^\d+$/.test(row.study_sessions)))||!Number.isSafeInteger(Number(row.study_sessions))||Number(row.study_sessions)<0))throw new Error('Study activity unavailable');
      return data;
    }
  });
  const save=async()=>{
    if(writeInFlight.current)return;
    if(!SUBJECTS.some(s=>s.name===form.subject)||!GRADES.includes(form.grade)){toast.error('Choose a subject and grade');return;}
    writeInFlight.current=true;
    setSaving(true);setWriteError(null);
    const request=pending||{...form,id:crypto.randomUUID()};
    setPending(request);storePending(user.id,request);
    try{
      // A timeout does not prove the server rejected the write. Keep the same request ID across reload and retry.
      const {data,error}=await withTimeout(supabase.rpc('log_study_session',{
        chosen_subject:request.subject,chosen_grade:request.grade,request_id:request.id
      }),10000);
      if(error||data!==request.id)throw new Error('Confirmation unavailable');
      if(readPending(user.id)?.id===request.id)storePending(user.id,null);
      void queryClient.invalidateQueries({queryKey:learnerStudyActivityKey(user.id)});
      void queryClient.invalidateQueries({queryKey:progressKey(user.id)});
      if(mounted.current){setPending(null);setShowForm(false);setForm(initialForm());toast.success('Study session logged! 🎉');}
    }catch{
      if(mounted.current)setWriteError('We could not confirm that your log was saved. Retry this same log; it will not be counted twice if it was already saved.');
    }finally{
      writeInFlight.current=false;
      if(mounted.current)setSaving(false);
    }
  };
  const gradeColor = grade => {
    if(!GRADES.includes(grade))return 'bg-muted text-muted-foreground';
    if (grade === 'Grade 12') return 'bg-primary/10 text-primary dark:bg-primary/20';
    if (grade === 'Grade 11') return 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300';
    return 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-300';
  };
  if (loading) {
    return <Card className="border-border">
        <CardContent className="flex justify-center py-8" role="status" aria-label="Loading tracked subjects">
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        </CardContent>
      </Card>;
  }
  return <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg font-playfair flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" /> My Progress
          </CardTitle>
          <Button size="sm" variant="outline" className="gap-1 min-h-11" onClick={() => {if(!showForm&&!pending)setForm(initialForm());setShowForm(!showForm);}} disabled={saving}>
            <Plus className="w-3.5 h-3.5" /> Track
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{readFailure?'Tracked subjects unavailable.':progress.length===100?'Showing up to 100 tracked subjects.':progress.length+' tracked subject'+(progress.length!==1?'s':'')+'.'} Logged study activity is not an assessment score or mastery rating.</p>
      </CardHeader>

      <CardContent>
        {}
        {readFailure&&<div role="alert" className="mb-4 rounded-lg border border-destructive/30 p-3 space-y-2">
          <p className="text-sm">Tracked subjects could not be loaded. Other learner tools remain available.</p>
          <Button size="sm" variant="outline" onClick={()=>void refetch()} disabled={isFetching}>Refresh activity</Button>
        </div>}
        {writeError&&<p role="alert" className="mb-3 text-sm text-destructive">{writeError}</p>}
        {pending&&!writeError&&!saving&&<p role="status" className="mb-3 text-sm">A previous study log needs confirmation. Retry the same session before recording another.</p>}
        {}
        {showForm && <div className="bg-muted/50 rounded-xl p-4 mb-4 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium">Subject *</label>
              <Select disabled={Boolean(pending)||saving} value={form.subject} onValueChange={v => setForm(f => ({
            ...f,
            subject: v
          }))}>
                <SelectTrigger className="min-h-11" aria-label="Study session subject">
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  {[...preferred,...SUBJECTS.filter(s=>!profile.subjects.includes(s.code))].map(s => <SelectItem key={s.code} value={s.name}>{s.icon} {s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Grade *</label>
              <Select disabled={Boolean(pending)||saving} value={form.grade} onValueChange={v => setForm(f => ({
            ...f,
            grade: v
          }))}>
                <SelectTrigger className="min-h-11" aria-label="Study session grade">
                  <SelectValue placeholder="Choose grade" />
                </SelectTrigger>
                <SelectContent>
                  {GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" className="w-full min-h-11 bg-primary" onClick={save} disabled={saving || !form.subject || !form.grade}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              {saving ? 'Saving...' : pending?'Retry same log':'Log Study Session'}
            </Button>
          </div>}

        {}
        {readFailure ? null : progress.length === 0 ? <div className="text-center py-8">
            <BookOpen className="w-10 h-10 text-muted-foreground mx-auto mb-2 opacity-30" />
            <p className="text-sm text-muted-foreground">No progress tracked yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Click Track after you study. You can use the learning resources independently.</p>
          </div> : <div className="space-y-3">
            {progress.map(p => {
          const sub = SUBJECTS.find(s => s.name === p.subject);
          const sessions = Number(p.study_sessions);
          return <div key={p.id} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      {sub?.icon || '📚'} {p.subject}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge className={`text-xs ${gradeColor(p.grade)}`}>{GRADES.includes(p.grade)?p.grade:'Grade not confirmed'}</Badge>
                      <span className="text-xs text-muted-foreground">{sessions} session{sessions !== 1 ? 's' : ''}</span>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Completed logs across this subject; grade is the latest tracked grade.</p>
                  {}
                  {p.last_access && <p className="text-[10px] text-muted-foreground">
                      Last logged: {p.last_access}
                    </p>}
                </div>;
        })}
          </div>}
      <Link to="/resources-library" className="mt-4 inline-block text-sm font-medium text-primary underline">Continue studying with resources</Link>
      </CardContent>
    </Card>;
}
