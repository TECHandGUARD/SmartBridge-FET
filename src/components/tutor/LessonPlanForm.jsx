import {curriculumCheckpoints} from '@/lib/curriculum-checkpoints';
import {lessonTopicIssue,validateLessonDraft,lessonPlanningTemplate} from '@/lib/lesson-draft-safety';
import { AlertCircle, Shield } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { SUBJECTS } from '@/lib/subjects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, X, Loader2, Save, ArrowLeft, Sparkles, Copy, Eye } from 'lucide-react';
import { toast } from 'sonner';
const appName = import.meta.env.VITE_APP_NAME || 'SmartBridge FET';
const deadline=()=>AbortSignal.timeout(15000);
const PLAN_FIELDS='id,tutor_id,tutor_email,student_id,student_email,student_name,session_title,session_date,subject,grade,objectives,resources_used,homework_assigned,status,booking_id,student_progress_id,notes,reflection_notes,updated_at';
const REFLECTION_FIELDS='id,lesson_plan_id,tutor_id,preparation_notes,what_went_well,areas_for_improvement,next_session_goals,confidence_rating,updated_at';
const matchesFields=(row,payload)=>!!row&&Object.keys(payload).filter(k=>k!=='updated_at').every(k=>JSON.stringify(row[k]??null)===JSON.stringify(payload[k]??null));
const STATUS_OPTIONS = [{
  value: 'draft',
  label: 'Draft',
  color: 'bg-muted text-muted-foreground dark:bg-muted/50'
}, {
  value: 'planned',
  label: 'Planned',
  color: 'bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
}, {
  value: 'completed',
  label: 'Completed',
  color: 'bg-green-100 text-green-700 dark:bg-green-950/30 dark:text-green-300'
}];
const blankReflection={what_went_well:'',areas_for_improvement:'',next_session_goals:[],confidence_rating:''};
export default function LessonPlanForm({
  user,
  plan,
  students,
  upcomingBookings = [],
  onSaved,
  onCancel
}) {
  const [savedPlanId,setSavedPlanId]=useState(plan?.id||null);
  const newPlanId=useRef(crypto.randomUUID());
  const expectedUpdated=useRef(plan?.updated_at||null);
  const reflectionExpected=useRef(null);
  const writeBusy=useRef(false);
  const dirtyRef=useRef(false);
  const isEditing = !!savedPlanId;
  const [saving, setSaving] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);
  const aiLock=useRef(false);const [aiTopic,setAiTopic]=useState(''),[providerApproved,setProviderApproved]=useState(false),[aiPreview,setAiPreview]=useState(null),[term,setTerm]=useState(1);
  const [previewMode, setPreviewMode] = useState(false);
  const [objectiveInput, setObjectiveInput] = useState('');
  const [resourceInput, setResourceInput] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    session_title: plan?.session_title || '',
    student_id: plan?.student_id || '',
    student_email: plan?.student_email || '',
    student_name: plan?.student_name || '',
    session_date: plan?.session_date || new Date(Date.now()+2*3600000).toISOString().slice(0,10),
    subject: plan?.subject || '',
    grade: plan?.grade || '',
    objectives: plan?.objectives || [],
    resources_used: plan?.resources_used || [],
    homework_assigned: plan?.homework_assigned || '',
    notes: plan?.notes || '',
    status: plan?.status || 'draft',
    booking_id: plan?.booking_id || ''
  });
  const [reflection, setReflection] = useState({
    what_went_well: '',
    areas_for_improvement: '',
    next_session_goals: [],
    confidence_rating: ''
  });
  const [reflectionLoading, setReflectionLoading] = useState(!!plan?.id);
  const [reflectionLoadError, setReflectionLoadError] = useState(false);
  const set=(key,val)=>{dirtyRef.current=true;setForm(prev=>({...prev,[key]:val}));};
  const setReflectionField=(key,value)=>{dirtyRef.current=true;setReflection(prev=>({...prev,[key]:value}));};

  useEffect(() => {
    let active = true;
    if (!plan?.id || !user?.id) {
      setReflectionLoading(false);
      return () => { active = false; };
    }
    setReflectionLoading(true);
    setReflectionLoadError(false);

    const loadPrivateReflection = async () => {
      try {
        const { data, error: reflectionError } = await supabase
          .from('tutor_lesson_reflections')
          .select(REFLECTION_FIELDS)
          .eq('lesson_plan_id', plan.id)
          .eq('tutor_id', user.id)
          .abortSignal(deadline()).maybeSingle();
        if (!active) return;
        if (reflectionError) {
          setReflectionLoadError(true);
          setError('Private reflection could not be loaded. Saving is disabled to protect your existing notes.');
          return;
        }
        if (data) {
          reflectionExpected.current={id:data.id,updated_at:data.updated_at};
          setReflection({
            what_went_well: data.what_went_well || '',
            areas_for_improvement: data.areas_for_improvement || '',
            next_session_goals: data.next_session_goals || [],
            confidence_rating: data.confidence_rating ? String(data.confidence_rating) : ''
          });
          setForm(prev=>({...prev,notes:data.preparation_notes||''}));
        } else {
          // No learner-linked or private reflection contents are persisted to browser storage.
          reflectionExpected.current=null;setReflection({...blankReflection});setForm(prev=>({...prev,notes:''}));
        }
      } catch (reflectionError) {
        if (!active) return;
        console.error('Could not load private tutor reflection:', reflectionError);
        setReflectionLoadError(true);
        setError('Private reflection could not be loaded. Saving is disabled to protect your existing notes.');
      } finally {
        if (active) setReflectionLoading(false);
      }
    };

    loadPrivateReflection();
    return () => { active = false; };
  }, [plan?.id, plan?.student_id, plan?.session_title, user?.id, user?.email]);
  // Learner-linked drafts and private reflection remain in memory until an explicit account save.
  // Older email-keyed device drafts are deliberately not read, transferred or deleted.
  useEffect(()=>{
    const warn=event=>{if(!saving&&dirtyRef.current){event.preventDefault();event.returnValue='';}};
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[form,reflection,saving]);
  const addObjective = () => {
    if (!objectiveInput.trim()) return;
    set('objectives', [...form.objectives, objectiveInput.trim()]);
    setObjectiveInput('');
  };
  const removeObjective = i => set('objectives', form.objectives.filter((_, idx) => idx !== i));
  const addResource = () => {
    if (!resourceInput.trim()) return;
    set('resources_used', [...form.resources_used, resourceInput.trim()]);
    setResourceInput('');
  };
  const removeResource = i => set('resources_used', form.resources_used.filter((_, idx) => idx !== i));
  const selectStudent = studentId => {
    const student = students.find(item => item.id === studentId);
    if (!student) return;
    set('student_id', studentId);
    set('student_email', student.email);
    set('student_name', student.name || student.email || 'Learner');
    set('booking_id', '');
    set('session_date', '');
  };
  const selectBooking = bookingId => {
    const booking = upcomingBookings.find(b => b.id === bookingId);
    if (booking) {
      set('booking_id', bookingId);
      set('student_id', booking.student_id);
      set('student_email', booking.student_email);
      set('student_name', booking.student_name || booking.student_email);
      set('subject', booking.subject);
      set('session_date', booking.date);
      toast.success('Linked to booking! You can now edit details if needed.');
    }
  };
  const applyTemplate=()=>{
    const template=lessonPlanningTemplate(form.subject,form.grade,term,selectedTemplate);
    if(!template)return;
    if((form.objectives.length||form.resources_used.length||form.homework_assigned)&&!window.confirm('Replace the objectives, resources and homework with this editable planning scaffold? Your private notes remain unchanged.'))return;
    setForm(prev=>({...prev,session_title:template.title,objectives:template.objectives,resources_used:template.resources,homework_assigned:template.homework}));
    setSelectedTemplate('');toast.success('Curriculum-linked planning scaffold loaded. Review before teaching.');
  };
  const generateWithAI=async()=>{
    if(aiLock.current||!providerApproved)return;
    const issue=lessonTopicIssue(aiTopic,form.subject,form.grade);if(issue){setError(issue);return;}
    const context={subject:form.subject,grade:form.grade,topic:aiTopic.trim()};aiLock.current=true;setGeneratingAI(true);setProviderApproved(false);setError(null);setAiPreview(null);
    try{const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==user?.id)throw Error('Tutor account changed.');
      const {data,error}=await supabase.functions.invoke('generate-lesson-plan',{body:{...context,curriculum:'CAPS'},signal:AbortSignal.timeout(45000)});
      if(error)throw Error('AI draft not verified. Check your configured allowance and retry only if appropriate.');
      setAiPreview({context,draft:validateLessonDraft(data)});
    }catch(e){setError(e.message||'AI draft unavailable.');}finally{aiLock.current=false;setGeneratingAI(false);}
  };
  const applyAiDraft=()=>{
    if(!aiPreview||aiPreview.context.subject!==form.subject||aiPreview.context.grade!==form.grade){setError('Subject or grade changed. Generate a new matching draft.');return;}
    if(!window.confirm('Apply these reviewed draft objectives, resources and homework? Existing private notes will not be changed.'))return;
    const draft=aiPreview.draft;setForm(prev=>({...prev,objectives:draft.objectives,resources_used:draft.resources,homework_assigned:draft.homework}));setAiPreview(null);toast.success('Reviewed draft applied. Check curriculum and resources before sharing.');
  };

  const duplicatePlan=()=>{
    if(saving||reflectionLoading||reflectionLoadError)return;
    setSavedPlanId(null);newPlanId.current=crypto.randomUUID();expectedUpdated.current=null;reflectionExpected.current=null;dirtyRef.current=true;
    setForm({...form,session_title:form.session_title+' (Copy)',status:'draft',booking_id:'',notes:''});
    setReflection({...blankReflection});
    toast.info('New copy prepared. Private reflection was not copied.');
  };
  const handleSave = async () => {
    if(writeBusy.current||reflectionLoading||reflectionLoadError)return;
    if (!form.session_title || !form.student_id || !form.student_email || !form.subject || !['Grade 10','Grade 11','Grade 12'].includes(form.grade)) {
      toast.error('Please fill in title, learner, subject and exact school grade.');
      return;
    }
    if(!students.some(s=>s.id===form.student_id&&s.email===form.student_email)||!/^\d{4}-\d{2}-\d{2}$/.test(form.session_date||'')){toast.error('Choose a currently linked booked learner and a valid session date.');return;}
    writeBusy.current=true;setSaving(true);
    setError(null);
    try {
      const payload = {
        tutor_email: user.email,
        tutor_id: user.id,
        session_title: form.session_title,
        student_id: form.student_id,
        student_email: form.student_email,
        student_name: form.student_name,
        session_date: form.session_date || null,
        subject: form.subject,
        grade: form.grade,
        objectives: form.objectives,
        resources_used: form.resources_used,
        homework_assigned: form.homework_assigned,
        notes: null,
        reflection_notes: null,
        status: form.status,
        booking_id: form.booking_id || null,
        updated_at: new Date().toISOString()
      };
      const { data: progressRecord, error: progressError } = await supabase
        .from('study_progress')
        .select('id')
        .eq('student_id', form.student_id)
        .eq('subject', form.subject)
        .eq('grade', form.grade).abortSignal(deadline()).maybeSingle();
      if(!progressError&&progressRecord?.id)payload.student_progress_id=progressRecord.id;

      const requestedId=savedPlanId||newPlanId.current;
      const readPlan=async()=>{
        const {data,error}=await supabase.from('lesson_plans').select(PLAN_FIELDS).eq('id',requestedId).eq('tutor_id',user.id).abortSignal(deadline()).maybeSingle();
        if(error)throw Error('Previous lesson save could not be verified. Keep this form open and retry.');
        return data;
      };
      const current=await readPlan();
      let result=current&&matchesFields(current,payload)?current:null;
      if(!result&&current){
        if(!savedPlanId||expectedUpdated.current!==current.updated_at)throw Error('The saved lesson changed or an earlier save has different contents. Review the saved copy before overwriting.');
        const update=await supabase.from('lesson_plans').update(payload).eq('id',requestedId).eq('tutor_id',user.id).eq('updated_at',expectedUpdated.current).select(PLAN_FIELDS).abortSignal(deadline()).maybeSingle();
        if(!update.error&&matchesFields(update.data,payload))result=update.data;
      }else if(!result&&!current&&!savedPlanId){
        const insert=await supabase.from('lesson_plans').insert({...payload,id:requestedId,created_at:new Date().toISOString()}).select(PLAN_FIELDS).abortSignal(deadline()).single();
        if(!insert.error&&matchesFields(insert.data,payload))result=insert.data;
      }
      if(!result){const verified=await readPlan();if(matchesFields(verified,payload))result=verified;}
      if(!result||result.id!==requestedId)throw Error('Lesson plan save was not confirmed. Keep this form open and retry the same draft.');
      const persistedPlanId=result.id;setSavedPlanId(persistedPlanId);expectedUpdated.current=result.updated_at||null;
      const reflectionPayload = {
        lesson_plan_id: persistedPlanId,
        tutor_id: user.id,
        preparation_notes: String(form.notes || '').trim() || null,
        what_went_well: String(reflection.what_went_well || '').trim() || null,
        areas_for_improvement: String(reflection.areas_for_improvement || '').trim() || null,
        next_session_goals: (Array.isArray(reflection.next_session_goals) ? reflection.next_session_goals : []).map(goal => String(goal).trim()).filter(Boolean),
        confidence_rating: reflection.confidence_rating ? Number(reflection.confidence_rating) : null,
        updated_at: new Date().toISOString()
      };
      const hasPrivateReflection = Boolean(
        reflectionPayload.preparation_notes ||
        reflectionPayload.what_went_well ||
        reflectionPayload.areas_for_improvement ||
        reflectionPayload.next_session_goals.length ||
        reflectionPayload.confidence_rating
      );
      const readReflection=async()=>{
        const {data,error}=await supabase.from('tutor_lesson_reflections').select(REFLECTION_FIELDS).eq('lesson_plan_id',persistedPlanId).eq('tutor_id',user.id).abortSignal(deadline()).maybeSingle();
        if(error)throw Error('Lesson plan is saved, but the private reflection could not be verified. Keep your notes in this open form and retry.');
        return data;
      };
      const savedReflection=await readReflection();
      let reflected=hasPrivateReflection?matchesFields(savedReflection,reflectionPayload):!savedReflection;
      if(!reflected){
        const expected=reflectionExpected.current;
        if(savedReflection&&(!expected||savedReflection.id!==expected.id||savedReflection.updated_at!==expected.updated_at))throw Error('Lesson plan is saved; the separate private reflection changed. Your local notes are kept. Review the saved reflection before overwriting.');
        if(hasPrivateReflection){
          const change=savedReflection?supabase.from('tutor_lesson_reflections').update(reflectionPayload).eq('id',savedReflection.id).eq('lesson_plan_id',persistedPlanId).eq('tutor_id',user.id).eq('updated_at',expected.updated_at):supabase.from('tutor_lesson_reflections').insert(reflectionPayload);
          await change.select(REFLECTION_FIELDS).abortSignal(deadline()).maybeSingle();
        }else if(savedReflection)await supabase.from('tutor_lesson_reflections').delete().eq('id',savedReflection.id).eq('lesson_plan_id',persistedPlanId).eq('tutor_id',user.id).eq('updated_at',expected.updated_at).select('id').abortSignal(deadline()).maybeSingle();
        const verified=await readReflection();reflected=hasPrivateReflection?matchesFields(verified,reflectionPayload):!verified;
        if(reflected)reflectionExpected.current=verified?{id:verified.id,updated_at:verified.updated_at}:null;
      }
      if(!reflected)throw Error('Lesson plan is saved, but the private reflection was not confirmed. Keep your notes in this form; retry after checking the saved copy.');
      dirtyRef.current=false;toast.success('Lesson plan saved to your account.');
      onSaved?.();
    } catch (err) {
      setError(err?.message||'Lesson plan could not be confirmed. Your edits remain in this form.');
      toast.error('Lesson plan save not confirmed.');
    } finally {
      writeBusy.current=false;setSaving(false);
    }
  };
  const validation = {
    title: form.session_title.trim().length > 0,
    student: !!form.student_id && !!form.student_email,
    subject: !!form.subject,
    objectives: form.objectives.length > 0
  };
  const isValid=validation.title&&validation.student&&validation.subject&&['Grade 10','Grade 11','Grade 12'].includes(form.grade);
  const subjectCode=SUBJECTS.find(s=>s.name===form.subject)?.code;const templatePlan=curriculumCheckpoints(subjectCode,form.grade,term);const availableTemplates=templatePlan?.topics||[];
  if (previewMode) {
    return <Card className="border-primary/20 shadow-md">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setPreviewMode(false)}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <CardTitle className="text-base font-playfair">Lesson Plan Preview</CardTitle>
            </div>
            <div className="flex gap-2">

              <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
                <Shield className="w-3 h-3 text-green-500" /> Tutor preview
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 max-h-[70vh] overflow-y-auto">
        <p className="text-xs text-muted-foreground">Learner-linked drafts and private reflection are kept only in this open form until you save to your account. Older browser drafts are not loaded automatically. Save before leaving this page.</p>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            <div className="bg-muted/30 rounded-lg p-4 mb-4 dark:bg-muted/10">
              <h2 className="text-lg font-semibold mb-2">{form.session_title || 'Untitled Lesson'}</h2>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <p><strong>Student:</strong> {form.student_name || form.student_email || 'Not selected'}</p>
                <p><strong>Subject:</strong> {form.subject || 'Not selected'} | <strong>Grade:</strong> {form.grade}</p>
                <p><strong>Date:</strong> {form.session_date || 'TBD'}</p>
                <p><strong>Status:</strong> {STATUS_OPTIONS.find(s => s.value === form.status)?.label}</p>
              </div>
            </div>

            <h3 className="text-md font-semibold mt-4 mb-2">🎯 Learning Objectives</h3>
            {form.objectives.length > 0 ? <ul className="list-disc pl-5 space-y-1">
                {form.objectives.map((obj, i) => <li key={i}>{obj}</li>)}
              </ul> : <p className="text-muted-foreground italic">No objectives added yet.</p>}

            <h3 className="text-md font-semibold mt-4 mb-2">📚 Resources / Materials</h3>
            {form.resources_used.length > 0 ? <ul className="list-disc pl-5 space-y-1">
                {form.resources_used.map((res, i) => <li key={i}>{res}</li>)}
              </ul> : <p className="text-muted-foreground italic">No resources listed.</p>}

            <h3 className="text-md font-semibold mt-4 mb-2">✏️ Homework</h3>
            <p>{form.homework_assigned || 'No homework assigned'}</p>

            {(form.notes || reflection.what_went_well || reflection.areas_for_improvement || reflection.next_session_goals.length) && <>
                <h3 className="text-md font-semibold mt-4 mb-2">🔒 Tutor-only reflection</h3>
                {form.notes && <p className="text-muted-foreground whitespace-pre-wrap">{form.notes}</p>}
                {reflection.what_went_well && <p><strong>What went well:</strong> {reflection.what_went_well}</p>}
                {reflection.areas_for_improvement && <p><strong>To adjust:</strong> {reflection.areas_for_improvement}</p>}
                {reflection.next_session_goals.length > 0 && <p><strong>Next session goals:</strong> {reflection.next_session_goals.join('; ')}</p>}
                {reflection.confidence_rating && <p><strong>Tutor confidence:</strong> {reflection.confidence_rating}/5</p>}
              </>}
          </div>

          <div className="flex gap-3 pt-4">
            <Button onClick={() => setPreviewMode(false)} variant="outline" className="flex-1">
              Back to Edit
            </Button>
            <Button onClick={handleSave} disabled={saving || !isValid || reflectionLoading || reflectionLoadError} className="bg-primary gap-2 flex-1">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving…' : isEditing ? 'Update Plan' : 'Save Plan'}
            </Button>
          </div>
        </CardContent>
      </Card>;
  }
  return <Card className="border-primary/20 shadow-md">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Back to lesson plans" onClick={onCancel}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <CardTitle role="heading" aria-level={2} className="text-base font-playfair">
              {isEditing ? 'Edit Lesson Plan' : 'New Lesson Plan'}
            </CardTitle>
            <Badge variant="outline" className="text-[9px] text-muted-foreground flex items-center gap-1">
              <Shield className="w-3 h-3 text-green-500" /> Tutor workspace
            </Badge>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" disabled={saving||reflectionLoading||reflectionLoadError} onClick={duplicatePlan}>
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => setPreviewMode(true)}>
              <Eye className="w-3.5 h-3.5" /> Preview
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs border-purple-300 text-purple-700 hover:bg-purple-50 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-950/20" onClick={()=>document.getElementById('lesson-ai-topic')?.focus()} disabled={generatingAI}>
              <Sparkles className="w-3.5 h-3.5" />
              {generatingAI ? 'Generating...' : 'AI draft tools'}
            </Button>
          </div>
        </div>

        {}

        <div className="flex gap-2 mt-2 flex-wrap">
          <Badge variant={validation.title ? "default" : "outline"} className="text-[10px]">
            {validation.title ? "✅" : "⬚"} Title
          </Badge>
          <Badge variant={validation.student ? "default" : "outline"} className="text-[10px]">
            {validation.student ? "✅" : "⬚"} Student
          </Badge>
          <Badge variant={validation.subject ? "default" : "outline"} className="text-[10px]">
            {validation.subject ? "✅" : "⬚"} Subject
          </Badge>
          <Badge variant={validation.objectives ? "default" : "outline"} className="text-[10px]">
            {validation.objectives ? "✅" : "⬚"} Objectives
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 max-h-[70vh] overflow-y-auto">
        <p className="text-xs text-muted-foreground">Learner-linked drafts and private reflection are kept only in this open form until you save to your account. Older browser drafts are not loaded automatically. Save before leaving this page.</p>

        {}
        {error && <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 dark:bg-red-950/20 dark:border-red-800">
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
            <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>
          </div>}

        {}
        {upcomingBookings.length > 0 && !isEditing && <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 dark:bg-blue-950/20 dark:border-blue-800">
        
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-2">📅 Link to an Upcoming Booking</p>
            <Select value={form.booking_id} onValueChange={selectBooking}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select a booking to auto-fill details..." />
              </SelectTrigger>
              <SelectContent>
                {upcomingBookings.map(b => <SelectItem key={b.id} value={b.id}>
                    {b.date} - {b.subject} with {b.student_name || b.student_email}
                  </SelectItem>)}
              </SelectContent>
            </Select>
          </div>}

        {}


        {}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Session Title *</Label>
            <Input placeholder="e.g. Intro to Trigonometry" value={form.session_title} onChange={e => set('session_title', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Student *</Label>
            <Select value={form.student_id} onValueChange={selectStudent}>
              <SelectTrigger aria-label="Linked learner">
                <SelectValue placeholder="Select student" />
              </SelectTrigger>
              <SelectContent>
                {students.map(student => <SelectItem key={student.id} value={student.id}>{student.name || student.email || 'Learner'}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label>Subject *</Label>
            <Select value={form.subject} onValueChange={v => set('subject', v)}>
              <SelectTrigger aria-label="Lesson subject">
                <SelectValue placeholder="Subject" />
              </SelectTrigger>
              <SelectContent>
                {SUBJECTS.map(s => <SelectItem key={s.code} value={s.name}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Grade *</Label>
            <Select value={form.grade} onValueChange={v => set('grade', v)}>
              <SelectTrigger aria-label="Lesson grade">
                <SelectValue placeholder="Choose exact grade" />
              </SelectTrigger>
              <SelectContent>
                {['Grade 10', 'Grade 11', 'Grade 12'].map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Session Date</Label>
            <Input type="date" aria-label="Session date (SAST)" value={form.session_date} onChange={e => set('session_date', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={v => set('status', v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {}
        {form.subject&&form.grade && <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 dark:bg-purple-950/20 dark:border-purple-800">
            <p className="text-xs font-semibold text-purple-700 dark:text-purple-300 mb-2">📋 Quick Templates</p>
            <div className="flex flex-wrap gap-2 items-end">
              <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                <SelectTrigger aria-label="Curriculum checkpoint template" className="min-h-10 h-auto text-xs w-full min-w-0 sm:flex-1 [&>span]:whitespace-normal [&>span]:text-left">
                  <SelectValue placeholder="Choose a curriculum study checkpoint…" />
                </SelectTrigger>
                <SelectContent>
                  {availableTemplates.map(t=><SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <label className="text-xs">Term<select aria-label="Lesson template term" className="block border rounded p-1 bg-background" value={term} onChange={e=>{setTerm(Number(e.target.value));setSelectedTemplate('');}}>{[1,2,3,4].map(t=><option key={t} value={t}>Term {t}</option>)}</select></label><Button size="sm" variant="outline" className="h-8 text-xs" onClick={applyTemplate} disabled={!selectedTemplate}>
                Apply
              </Button>
            </div>
          </div>}
        <section aria-label="Reviewable AI lesson draft" role="region" className="border rounded-xl p-3 mt-4 space-y-3">
          <h3 className="font-semibold text-sm">Optional AI-assisted lesson draft</h3><p className="text-xs text-muted-foreground">Select the exact subject and grade above. Enter only a general educational topic; do not use the learner’s name, session title or private teaching notes. The topic and indexed excerpts may be sent to the configured external AI provider and may consume an allowance. Output is a draft and its source references are not proof of CAPS alignment.</p>
          <label className="block text-sm" htmlFor="lesson-ai-topic">Educational topic only<Input id="lesson-ai-topic" maxLength={500} value={aiTopic} onChange={e=>{setAiTopic(e.target.value);setAiPreview(null);}} disabled={generatingAI}/></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={providerApproved} disabled={generatingAI} onChange={e=>setProviderApproved(e.target.checked)}/>I have permission to use the configured AI allowance and have entered no private learner information.</label>
          <Button type="button" onClick={generateWithAI} disabled={generatingAI||!providerApproved||!aiTopic.trim()||!form.subject||!form.grade}>{generatingAI?'Preparing draft…':'Generate reviewable draft'}</Button>
          {aiPreview&&<div className="space-y-2 bg-muted/40 rounded p-3 break-words"><p className="font-semibold text-sm">{aiPreview.context.grade} {aiPreview.context.subject} · {aiPreview.context.topic}</p><p className="text-sm">Check each suggestion before use. No content is applied automatically.</p><ul className="text-sm list-disc pl-5">{aiPreview.draft.objectives.map((v,i)=><li key={i}>{v}</li>)}</ul><p className="text-sm">Suggested resources: {aiPreview.draft.resources.join('; ')||'None supplied'}</p><p className="text-sm">Suggested follow-up: {aiPreview.draft.homework}</p><p className="text-sm whitespace-pre-wrap">Review notes: {aiPreview.draft.notes}</p><h4 className="font-semibold text-sm">Retrieved source references (verify independently)</h4><ul className="text-xs space-y-1">{aiPreview.draft.sources.map((r,i)=><li key={i}>{r.title} · {r.page?'Page '+r.page:'Page not supplied'} · {r.type}</li>)}</ul><Button onClick={applyAiDraft} disabled={aiPreview.context.subject!==form.subject||aiPreview.context.grade!==form.grade}>Apply reviewed draft</Button></div>}
        </section>
        <div className="rounded-lg border border-blue-200/70 bg-blue-50/40 p-3 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/10 dark:text-blue-100">
          Saved lesson-plan content, including draft title, objectives, resources and homework, may be visible to the linked learner in their account. Your preparation notes and teaching reflection are stored separately and remain tutor-only.
        </div>

        <div className="space-y-1.5">
          <Label>Learning Objectives</Label>
          <div className="flex gap-2">
            <Input placeholder="e.g. Solve quadratic equations using the formula" value={objectiveInput} onChange={e => setObjectiveInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addObjective())} />
            <Button type="button" size="sm" variant="outline" onClick={addObjective}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          {form.objectives.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">
              {form.objectives.map((obj, i) => <Badge key={i} variant="secondary" className="gap-1 pr-1 text-xs">
                  {obj}
                  <button onClick={() => removeObjective(i)} className="ml-1 hover:text-destructive">
                    <X className="w-3 h-3" />
                  </button>
                </Badge>)}
            </div>}
        </div>

        {}
        <div className="space-y-1.5">
          <Label>Resources / Materials</Label>
          <div className="flex gap-2">
            <Input placeholder="e.g. CAPS Textbook Ch.5, Practice Worksheet" value={resourceInput} onChange={e => setResourceInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addResource())} />
            <Button type="button" size="sm" variant="outline" onClick={addResource}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          {form.resources_used.length > 0 && <div className="flex flex-wrap gap-1.5 mt-2">
              {form.resources_used.map((res, i) => <Badge key={i} variant="outline" className="gap-1 pr-1 text-xs">
                  {res}
                  <button onClick={() => removeResource(i)} className="ml-1 hover:text-destructive">
                    <X className="w-3 h-3" />
                  </button>
                </Badge>)}
            </div>}
        </div>

        {}
        <div className="space-y-1.5">
          <Label>Homework Assigned</Label>
          <Textarea placeholder="e.g. Complete exercises 5.1–5.6. Revise trig identities." value={form.homework_assigned} onChange={e => set('homework_assigned', e.target.value)} rows={2} />
        </div>

        {}
        <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3 space-y-3 dark:border-amber-900/50 dark:bg-amber-950/10">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="text-sm font-semibold">Tutor-only reflection</p>
              <p className="text-xs text-muted-foreground">Private to your tutor account. Learners cannot read these notes.</p>
            </div>
          </div>
          {reflectionLoading && <p className="text-xs text-muted-foreground">Loading saved reflection…</p>}
          {reflectionLoadError && <p className="text-xs text-destructive">Your saved reflection could not be loaded. Saving is disabled to protect it.</p>}
          <div className="space-y-1.5">
            <Label>Preparation and private session notes</Label>
            <Textarea placeholder="Teaching observations, preparation reminders and private notes…" value={form.notes} onChange={e => set('notes', e.target.value)} rows={3} />
          </div>
          <div className="space-y-1.5">
            <Label>What went well?</Label>
            <Textarea placeholder="Which explanations, activities or approaches worked?" value={reflection.what_went_well} onChange={e => setReflectionField('what_went_well', e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label>What would you adjust next time?</Label>
            <Textarea placeholder="Identify concepts to revisit or teaching approaches to improve…" value={reflection.areas_for_improvement} onChange={e => setReflectionField('areas_for_improvement', e.target.value)} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label>Goals for the next session (one per line)</Label>
            <Textarea placeholder="Revisit the worked examples\nCheck understanding with a short exercise" value={reflection.next_session_goals.join('\n')} onChange={e => setReflectionField('next_session_goals', e.target.value.split('\n').map(goal => goal.trim()).filter(Boolean))} rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label>Tutor confidence in lesson delivery</Label>
            <Select value={reflection.confidence_rating} onValueChange={value => setReflectionField('confidence_rating', value)}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Select a self-reflection rating" /></SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5].map(value => <SelectItem key={value} value={String(value)}>{value} / 5</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">This is your reflection on the lesson, not a learner grade or assessment score.</p>
          </div>
        </div>

        {}
        <div className="flex gap-3 pt-2">
          <Button onClick={handleSave} disabled={saving || !isValid || reflectionLoading || reflectionLoadError} className="bg-primary gap-2 flex-1">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving…' : isEditing ? 'Update Plan' : 'Save Lesson Plan'}
          </Button>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </CardContent>
    </Card>;
}
