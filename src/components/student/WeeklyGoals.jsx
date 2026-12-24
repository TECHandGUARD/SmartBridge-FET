import {Badge} from '@/components/ui/badge';
import { useCallback, useRef } from 'react';
import { getWeekStartDateString, computeProgressValue, goalWeekBounds } from '@/lib/weekly-goals';
import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Target, Plus, Trash2, ChevronDown, ChevronUp, Loader2, AlertCircle, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { SUBJECTS } from '@/lib/subjects';
const FIELDS = 'id,goal_type,subject,target,week_start,label';
const GOAL_LIMIT = 100;
const METRIC_LIMIT = 500;
const deadline = () => AbortSignal.timeout(15000);
const UserProps = {
  email: PropTypes.string.isRequired,
  id: PropTypes.string
};
const propTypes = {
  user: PropTypes.shape(UserProps).isRequired
};
const GOAL_TYPES = [{
  value: 'quizzes_completed',
  label: 'Quizzes Completed',
  unit: 'quizzes',
  icon: '🧩'
}, {
  value: 'study_sessions',
  label: 'Study Sessions',
  unit: 'sessions',
  icon: '📚'
}, {
  value: 'subjects_studied',
  label: 'Subjects Studied',
  unit: 'subjects',
  icon: '🌟'
}, {
  value: 'tutoring_sessions',
  label: 'Tutoring Sessions',
  unit: 'sessions',
  icon: '👨‍🏫'
}];
const SUBJECT_OPTIONS = ['All', ...SUBJECTS.map(subject => subject.name)];
const initialForm = {goal_type: 'quizzes_completed', subject: 'All', target: '3', label: ''};
export default function WeeklyGoals({user}) {
  const [week, setWeek] = useState(getWeekStartDateString);
  useEffect(() => {
    const refreshWeek = () => setWeek(getWeekStartDateString());
    const timer = setInterval(refreshWeek, 60000);
    window.addEventListener('focus', refreshWeek);
    return () => {clearInterval(timer); window.removeEventListener('focus', refreshWeek);};
  }, []);
  if (!user?.id || !user?.email) return null;
  return <ScopedWeeklyGoals key={user.id + ':' + user.email + ':' + week} userId={user.id} email={user.email} currentMondayStr={week} />;
}
function ScopedWeeklyGoals({userId, email, currentMondayStr}) {
  const [goals, setGoals] = useState([]);
  const [metrics, setMetrics] = useState({quizzes:null, progress:null, bookings:null});
  const [loading, setLoading] = useState(true);
  const [verified, setVerified] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [form, setForm] = useState(initialForm);
  const busy = useRef(false);
  const generation = useRef(0);
  const fetchWeeklyMetricsPipeline = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true);setVerified(false);setError(null);
    setGoals([]);setMetrics({quizzes:null,progress:null,bookings:null});
    const {start, end, endDate} = goalWeekBounds(currentMondayStr);
    try {
      const [g,q,p,b] = await Promise.allSettled([
        supabase.from('weekly_goals').select(FIELDS).eq('student_id',userId).eq('week_start',currentMondayStr).order('id').limit(GOAL_LIMIT+1).abortSignal(deadline()),
        supabase.from('quiz_results').select('completed_at,subject,status').eq('student_id',userId).eq('status','completed').gte('completed_at',start).lt('completed_at',end).limit(METRIC_LIMIT+1).abortSignal(deadline()),
        supabase.from('study_sessions').select('date,subject,is_completed').eq('student_id',userId).eq('is_completed',true).gte('date',currentMondayStr).lt('date',endDate).limit(METRIC_LIMIT+1).abortSignal(deadline()),
        supabase.from('tutor_bookings').select('status,date,subject').eq('student_id',userId).eq('status','completed').gte('date',currentMondayStr).lt('date',endDate).limit(METRIC_LIMIT+1).abortSignal(deadline())
      ]);
      if (current !== generation.current) return;
      const rows = result => result.status === 'fulfilled' && !result.value.error && Array.isArray(result.value.data) ? result.value.data : null;
      const gRows=rows(g);
      if (gRows === null) {setTruncated(false);setError('Weekly goals could not be loaded. Retry before making changes.');return;}
      setGoals(gRows.slice(0,GOAL_LIMIT));setTruncated(gRows.length>GOAL_LIMIT);setVerified(true);
      const metric = result => {const list=rows(result);return list && list.length<=METRIC_LIMIT ? list : null;};
      const next={quizzes:metric(q),progress:metric(p),bookings:metric(b)};
      setMetrics(next);
      if (Object.values(next).includes(null)) setError('Some activity totals are unavailable or exceed the safe display limit. Retry to refresh; missing activity is not zero.');
    } catch {
      if(current===generation.current) setError('Weekly goals could not be loaded. Retry before making changes.');
    } finally {if(current===generation.current)setLoading(false);}
  }, [userId,currentMondayStr]);
  useEffect(() => {fetchWeeklyMetricsPipeline();return()=>{generation.current+=1;};},[fetchWeeklyMetricsPipeline]);
  const begin=()=>{if(busy.current||!verified||loading)return false;busy.current=true;setIsSubmitting(true);setError(null);return true;};
  const finish=()=>{busy.current=false;setIsSubmitting(false);};
  const unconfirmed=()=>{setVerified(false);setError('We could not confirm the change. Retry loading your goals before making another change.');};
  const handleAddGoalSubmit = async e => {
    e.preventDefault();
    const targetNum=Number(form.target);
    if (!Number.isInteger(targetNum)||targetNum<1||targetNum>500||!GOAL_TYPES.some(t=>t.value===form.goal_type)||!SUBJECT_OPTIONS.includes(form.subject)||form.label.trim().length>100) {
      setError('Choose a goal type, subject, and a whole-number target from 1 to 500. Keep the label under 101 characters.');return;
    }
    if(truncated||goals.length>=GOAL_LIMIT)return;
    const subject=form.subject==='All'?'':form.subject;
    const computedLabel=form.label.trim()||GOAL_TYPES.find(t=>t.value===form.goal_type).label+(subject?' ('+subject+')':'');
    if(goals.some(g=>g.goal_type===form.goal_type&&(g.subject||'')===subject)){setError('This goal type and subject are already saved for the current week. Remove the existing goal before replacing it.');return;}
    if(!begin())return;
    try{
      const {data,error:dbError}=await supabase.from('weekly_goals').insert([{student_email:email,student_id:userId,goal_type:form.goal_type,subject,target:targetNum,week_start:currentMondayStr,label:computedLabel}]).select(FIELDS).abortSignal(deadline()).single();
      if(dbError||!data?.id)throw new Error('Unconfirmed');
      setGoals(prev=>[...prev,data]);setForm(initialForm);setShowForm(false);toast.success('Weekly goal saved');
    }catch{unconfirmed();}finally{finish();}
  };
  const handleDeleteGoal=async id=>{
    if(!begin())return;
    try{
      const {data,error:dbError}=await supabase.from('weekly_goals').delete().eq('id',id).eq('student_id',userId).eq('week_start',currentMondayStr).select('id').abortSignal(deadline());
      if(dbError||data?.length!==1||data[0].id!==id)throw new Error('Unconfirmed');
      setGoals(prev=>prev.filter(g=>g.id!==id));toast.success('Goal removed');if(truncated)await fetchWeeklyMetricsPipeline();
    }catch{unconfirmed();}finally{finish();}
  };
  if (loading) {
    return <Card className="border-border shadow-md max-w-xl mx-auto bg-card">
        <CardContent className="flex flex-col items-center justify-center py-12 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span className="text-xs text-muted-foreground">Loading goals...</span>
        </CardContent>
      </Card>;
  }
  return <Card className="border-border shadow-md max-w-xl mx-auto bg-card">
      <CardHeader className="pb-3 border-b bg-muted/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
            <Target className="w-4 h-4 text-primary shrink-0" /> Weekly Goals
            <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
              <Shield className="w-3 h-3 text-green-500" /> Tracked
            </Badge>
          </CardTitle>
          <div className="flex items-center gap-1.5">
            <Button type="button" size="sm" variant="outline" className="h-8 text-xs font-bold px-2.5" disabled={!verified || isSubmitting || goals.length>=GOAL_LIMIT} onClick={() => setShowForm(prev => !prev)}>
              <Plus className="w-3.5 h-3.5" /> {showForm ? 'Cancel' : 'Add Goal'}
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setExpanded(prev => !prev)}>
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
          </div>
        </div>
        <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide mt-0.5">
          Week of {currentMondayStr} (SAST)
        </p>
      </CardHeader>

      {expanded && <CardContent className="space-y-4 pt-4">
          {}
          {error && <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-[11px] font-medium flex items-center gap-2 dark:bg-red-950/20 dark:border-red-800 dark:text-red-300">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{error}</span>
              <button type="button" disabled={isSubmitting} onClick={fetchWeeklyMetricsPipeline} className="ml-auto text-primary hover:underline font-medium text-xs">
                Retry
              </button>
            </div>}

          {}
          {showForm && verified && <form onSubmit={handleAddGoalSubmit} className="bg-muted/30 border border-border rounded-xl p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider">
                    Goal Type *
                  </Label>
                  <Select value={form.goal_type} onValueChange={v => setForm({
              ...form,
              goal_type: v
            })}>
                    <SelectTrigger className="text-xs h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GOAL_TYPES.map(t => <SelectItem key={t.value} value={t.value}>
                          {t.icon} {t.label}
                        </SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider">
                    Subject
                  </Label>
                  <Select value={form.subject} onValueChange={v => setForm({
              ...form,
              subject: v
            })}>
                    <SelectTrigger className="text-xs h-8">
                      <SelectValue placeholder="All subjects" />
                    </SelectTrigger>
                    <SelectContent>
                      {SUBJECT_OPTIONS.map(s => <SelectItem key={s} value={s}>
                          {s === 'All' ? '📚 All subjects' : s}
                        </SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider">Target</Label>
                  <Input type="number" min={1} max={500} step={1} value={form.target} onChange={e => setForm({
              ...form,
              target: e.target.value
            })} className="text-xs h-8" placeholder="e.g., 5" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-wider">Custom Label</Label>
                  <Input maxLength={100} value={form.label} onChange={e => setForm({
              ...form,
              label: e.target.value
            })} className="text-xs h-8" placeholder="Optional custom name" />
                </div>
              </div>

              <Button type="submit" disabled={isSubmitting || !verified || goals.length>=GOAL_LIMIT} className="w-full bg-primary text-primary-foreground text-xs h-8">
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                {isSubmitting ? 'Saving...' : 'Save Goal'}
              </Button>
            </form>}

          {}
          {(truncated||goals.length>=GOAL_LIMIT)&&<p className="text-xs text-muted-foreground">Showing at most 100 goals. Remove a goal before adding another.</p>}
          {verified && goals.length === 0 ? <div className="text-center py-6 border border-dashed border-border rounded-xl bg-muted/20">
              <Target className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-30" />
              <p className="text-xs text-muted-foreground">
                No goals set for this week. Click <span className="font-bold">"Add Goal"</span> to get started! 🎯
              </p>
            </div> : <div className="space-y-3">
              {goals.map(goal => {
          const goalType = GOAL_TYPES.find(t => t.value === goal.goal_type);
          const source = goal.goal_type==='quizzes_completed'?metrics.quizzes:goal.goal_type==='tutoring_sessions'?metrics.bookings:metrics.progress;
          const validTarget = Number.isInteger(Number(goal.target)) && Number(goal.target)>0;
          const current = source && validTarget ? computeProgressValue(goal, metrics.quizzes||[], metrics.progress||[], metrics.bookings||[]) : null;
          const pct = current===null?null:Math.min(100,Math.round(current/goal.target*100));
          const done = pct!==null&&pct>=100;
          return <div key={goal.id} className={`rounded-xl border p-3 transition-all ${done ? 'bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800' : 'bg-card border-border'}`}>
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg">{goalType?.icon || '🎯'}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold break-words">{goal.label}</p>
                          {goal.subject && <p className="text-xs text-muted-foreground">{goal.subject}</p>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:shrink-0">
                        <span className={`text-xs font-bold ${done ? 'text-green-600' : 'text-foreground'}`}>
                          {current===null?'Unavailable':current+'/'+goal.target}
                          <span className="font-normal text-muted-foreground ml-1">{goalType?.unit}</span>
                        </span>
                        {done && <span className="text-green-600 text-sm">✅</span>}
                        <Button disabled={!verified || isSubmitting} variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-destructive hover:bg-red-50 dark:hover:bg-red-950/20" onClick={() => handleDeleteGoal(goal.id)} title="Delete goal">
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                    {pct!==null&&<Progress value={pct} className={`h-2 ${done ? '[&>div]:bg-green-500' : '[&>div]:bg-primary'}`} />}
                    <p className="text-xs text-muted-foreground mt-1">
                      {pct===null?'Activity total unavailable. Your goal is still saved.':done ? '🎉 Goal complete!' : `${pct}% — ${goal.target - current} more to go`}
                    </p>
                  </div>;
        })}
            </div>}
        </CardContent>}
    </Card>;
}
WeeklyGoals.propTypes = propTypes;
