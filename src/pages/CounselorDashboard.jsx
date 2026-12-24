import WorkspaceHeader from '@/components/dashboard/WorkspaceHeader';
import ReleaseGate from '@/components/operations/ReleaseGate';
import { CounselorAssignment } from '@/components/counselor/CounselorAccess';
import { dispatchNotifications } from '@/lib/action-notifications';
import {daysToSastDeadline,counselorEvidence,evidenceForLearner} from '@/lib/counselor-evidence';
// ============================================================
// 🔧 SOFT-CODED CONFIGURATION
// ============================================================

const CONFIG = {
  // Document types
  DOC_TYPES: (import.meta.env.VITE_COUNSELOR_DOC_TYPES || "ID Copy,Matric Certificate,Proof of Payment,NBT Results,Academic Transcript,Motivation Letter,Reference Letter,Other").split(',').map(d => d.trim()),
  // Stage styles
  STAGE_STYLES: {
    Saved: import.meta.env.VITE_STAGE_SAVED_STYLE || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    Started: import.meta.env.VITE_STAGE_STARTED_STYLE || 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    Submitted: import.meta.env.VITE_STAGE_SUBMITTED_STYLE || 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    'Pending NBT': import.meta.env.VITE_STAGE_PENDING_NBT_STYLE || 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
    Accepted: import.meta.env.VITE_STAGE_ACCEPTED_STYLE || 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    Rejected: import.meta.env.VITE_STAGE_REJECTED_STYLE || 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
    Waitlisted: import.meta.env.VITE_STAGE_WAITLISTED_STYLE || 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
  },
  // Feature flags
  ENABLE_REMINDERS: import.meta.env.VITE_COUNSELOR_ENABLE_REMINDERS !== 'false',
  ENABLE_REALTIME: import.meta.env.VITE_COUNSELOR_ENABLE_REALTIME !== 'false',
  // Deadline thresholds (days)
  URGENT_DAYS: Number(import.meta.env.VITE_COUNSELOR_URGENT_DAYS) || 7,
  WARNING_DAYS: Number(import.meta.env.VITE_COUNSELOR_WARNING_DAYS) || 14,
  // Messages
  MESSAGES: {
    LOAD_FAILED: import.meta.env.VITE_COUNSELOR_LOAD_FAILED_MSG || 'Failed to load counselor data. Please try again.',
    REMINDER_SENT: import.meta.env.VITE_COUNSELOR_REMINDER_SENT_MSG || 'Reminder successfully sent to {name}.',
    REMINDER_FAILED: import.meta.env.VITE_COUNSELOR_REMINDER_FAILED_MSG || 'Failed to send reminder. Please try again.',
    NO_STUDENTS: import.meta.env.VITE_COUNSELOR_NO_STUDENTS_MSG || 'No students match selection parameters.',
    ADD_STUDENTS: import.meta.env.VITE_COUNSELOR_ADD_STUDENTS_MSG || 'Assigned learners appear after they approve sharing.',
    LOADING: import.meta.env.VITE_COUNSELOR_LOADING_MSG || 'Loading student data...',
    SYNC_SUCCESS: import.meta.env.VITE_COUNSELOR_SYNC_SUCCESS_MSG || 'Dashboard synchronized successfully.',
    SYNC_FAILED: import.meta.env.VITE_COUNSELOR_SYNC_FAILED_MSG || 'Sync failed. Please try again.'
  }
};

// ============================================================
// Constants
// ============================================================

// ============================================================
// Helper Functions
// ============================================================
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/AuthContext';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Users, GraduationCap, CheckCircle2, Clock, ChevronDown, ChevronUp, Mail, Search, RefreshCw, Loader2, AlertCircle } from 'lucide-react';
const DOC_TYPES = CONFIG.DOC_TYPES;
const STAGE_STYLES = {
  Saved: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  Started: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  Submitted: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  'Pending NBT': 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  Accepted: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  Rejected: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  Waitlisted: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
};
const getDaysBetween=daysToSastDeadline;
function StudentRow({
  student,
  applications,
  documents,
  onRemind,
  isLoading
}) {
  const [expanded, setExpanded] = useState(false);
  const {apps,docs}=useMemo(()=>evidenceForLearner(student,applications,documents),[student,applications,documents]);
  const hasUpcomingDeadline=apps.some(a=>{const days=getDaysBetween(a.deadline);return days!==null&&days>=0&&days<=CONFIG.WARNING_DAYS;});
  const categoryRecords=new Set(docs.filter(d=>typeof d.doc_type==='string'&&d.doc_type.trim()).map(d=>JSON.stringify([d.application_id,d.doc_type]))).size;
  const submitted = useMemo(() => apps.filter(a => ['Submitted', 'Pending NBT', 'Accepted', 'Waitlisted', 'Rejected'].includes(a.stage)).length, [apps]);
  const accepted = useMemo(() => apps.filter(a => a.stage === 'Accepted').length, [apps]);
  return <div className="border rounded-xl overflow-hidden bg-card shadow-sm transition-all duration-200">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2">
      <button type="button" className="flex flex-1 min-w-0 items-center gap-3 py-1.5 text-left rounded hover:bg-muted/20 focus-visible:outline-primary" onClick={()=>setExpanded(e=>!e)} aria-label={(student.full_name||'Linked learner')+' application details'} aria-expanded={expanded}>
        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <span className="text-xs font-bold text-primary">
            {(student.full_name || student.email).charAt(0).toUpperCase()}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold truncate text-foreground">
              {student.full_name || "Linked learner"}
            </p>
            {hasUpcomingDeadline && <Badge variant="secondary" className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0 border-none">
                <Clock className="w-2.5 h-2.5 mr-0.5 inline" /> Deadline within {CONFIG.WARNING_DAYS} days
              </Badge>}
            {accepted > 0 && <Badge variant="secondary" className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0 border-none">
                <CheckCircle2 className="w-2.5 h-2.5 mr-0.5 inline" /> Accepted
              </Badge>}
          </div>
          <p className="text-[11px] text-muted-foreground truncate">{student.email}</p>
        </div>
        <div className="hidden sm:flex items-center gap-5 text-xs text-muted-foreground shrink-0 px-2">
          <div className="text-center">
            <div className="font-semibold text-foreground">{apps.length}</div>
            <div className="text-[10px]">Apps</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-foreground">{submitted}</div>
            <div className="text-[10px]">Submitted or progressed</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-foreground">{categoryRecords}</div>
            <div className="text-[10px]">Document categories recorded</div>
          </div>
        </div>
        {expanded?<ChevronUp className="w-4 h-4 shrink-0 text-muted-foreground"/>:<ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground"/>}
      </button>
        {CONFIG.ENABLE_REMINDERS&&<Button size="sm" variant="outline" className="h-8 text-xs gap-1 hidden sm:flex shrink-0" onClick={()=>onRemind(student)} disabled={isLoading}><Mail className="w-3 h-3"/> Remind</Button>}
      </div>

      {expanded && <div className="border-t bg-muted/10 px-4 py-4 space-y-3 animate-in slide-in-from-top-1 duration-150">
          {CONFIG.ENABLE_REMINDERS && <Button size="sm" variant="outline" className="h-8 text-xs gap-1 sm:hidden w-full font-medium" onClick={() => onRemind(student)} disabled={isLoading}>
              <Mail className="w-3 h-3" /> Send Deadline Reminder
            </Button>}
          {apps.length === 0 ? <p className="text-xs text-muted-foreground text-center py-4 bg-card rounded-lg border border-dashed">
              No active applications currently tracked.
            </p> : <div className="space-y-2.5">
              {apps.map(app => {
          const appDocs = docs.filter(d => String(d.application_id) === String(app.id));
          const uploadedTypes = new Set(appDocs.filter(d => typeof d.doc_type==='string' && d.doc_type.trim()).map(d => d.doc_type));
          const displayTypes=[...new Set([...DOC_TYPES,...uploadedTypes])];
          const daysLeft = getDaysBetween(app.deadline);
          const getDaysLeftColor = () => {
            if (daysLeft === null) return 'text-muted-foreground';
            if (daysLeft < 0) return 'text-red-500';
            if (daysLeft <= CONFIG.URGENT_DAYS) return 'text-amber-600';
            return 'text-muted-foreground';
          };
          return <div key={app.id} className="border rounded-lg p-3.5 bg-card shadow-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <p className="text-xs font-bold text-foreground">{app.university_name}</p>
                          <Badge className={`text-[10px] border-0 px-1.5 py-0 font-semibold ${STAGE_STYLES[app.stage] || 'bg-gray-100'}`}>
                            {app.stage}
                          </Badge>
                        </div>
                        {app.course && <p className="text-[11px] font-medium text-muted-foreground">{app.course}</p>}
                        {daysLeft !== null && <p className={`text-[11px] mt-1 font-semibold ${getDaysLeftColor()}`}>
                            {daysLeft < 0 ? `Deadline passed ${Math.abs(daysLeft)}d` : `⚠️ ${daysLeft} days remaining`}
                          </p>}

                      </div>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-border/50">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                        Recorded document categories ({uploadedTypes.size})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <p className="text-[10px] text-muted-foreground">These categories are record indicators only, not proof of document validity or application completeness. Check the institution’s actual requirements.</p>
                        {displayTypes.map(dt => <span key={dt} className={`text-[10px] px-2 py-0.5 rounded-full border font-medium transition-colors ${uploadedTypes.has(dt) ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/30' : 'bg-muted text-muted-foreground border-border'}`}>
                            {uploadedTypes.has(dt) ? '✓ ' : ''}{dt}
                          </span>)}
                      </div>
                    </div>
                  </div>;
        })}
            </div>}
        </div>}
    </div>;
}
function CounselorDashboardImplementation({user,isAdmin}) {
  const isStaffAdministrator = isAdmin || user?.role === 'admin';
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all');
  const [error, setError] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [remindingId,setRemindingId]=useState(null);
  const reminderBusy=useRef(false);
  const fetchTrackerRef=useRef({generation:0,controller:null,queued:false,active:false,hasData:false});
  const clearRoster=useCallback(()=>{setStudents([]);setApplications([]);setDocuments([]);fetchTrackerRef.current.hasData=false;},[]);
  const loadDashboardData=useCallback(async(silent=false)=>{
    const t=fetchTrackerRef.current;
    if(!user?.id||!t.active||document.visibilityState!=='visible')return;
    if(t.controller){if(!silent)t.queued=true;return;}
    const run=++t.generation,c=new AbortController();t.controller=c;
    const deadline=setTimeout(()=>c.abort(),12000);
    if(!silent||!t.hasData)setLoading(true);else setIsRefreshing(true);
    setError(null);
    try{
      const {data,error:dbError}=await supabase.rpc('get_counselor_dashboard').abortSignal(c.signal).retry(false);
      if(dbError||c.signal.aborted)throw Error(CONFIG.MESSAGES.LOAD_FAILED);
      const verified=counselorEvidence(data);
      if(run!==t.generation||!t.active||document.visibilityState!=='visible')return;
      setStudents(verified.students);setApplications(verified.applications);setDocuments(verified.documents);t.hasData=true;
    }catch(err){if(run===t.generation&&t.active&&document.visibilityState==='visible'){clearRoster();setError(err?.message?.startsWith('Roster is larger')?err.message:CONFIG.MESSAGES.LOAD_FAILED);}}
    finally{clearTimeout(deadline);if(t.controller===c)t.controller=null;if(run===t.generation&&t.active){setLoading(false);setIsRefreshing(false);}if(t.queued&&t.active&&document.visibilityState==='visible'){t.queued=false;void loadDashboardData(false);}}
  },[user?.id,user?.role,clearRoster]);
  useEffect(()=>{
    const t=fetchTrackerRef.current;t.active=true;
    const refresh=()=>{if(document.visibilityState==='visible')void loadDashboardData(true);};
    const invalidate=()=>{++t.generation;t.queued=document.visibilityState==='visible';t.controller?.abort();clearRoster();setLoading(true);setIsRefreshing(false);setError(null);if(!t.controller&&t.queued){t.queued=false;void loadDashboardData(false);}};
    const visibility=()=>{if(document.visibilityState==='hidden')invalidate();else if(!t.hasData){t.queued=false;void loadDashboardData(false);}else refresh();};
    void loadDashboardData(false);
    const channel=CONFIG.ENABLE_REALTIME?supabase.channel('counselor-dashboard-'+user?.id)
      .on('system',{},payload=>{if(payload.extension==='postgres_changes'&&payload.status==='ok')refresh();})
      .on('postgres_changes',{event:'*',schema:'public',table:'counselor_dashboard_signals',filter:'counselor_id=eq.'+user?.id},refresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'counselor_student_links',filter:'counselor_id=eq.'+user?.id},invalidate).subscribe():null;
    const timer=setInterval(refresh,30000);document.addEventListener('visibilitychange',visibility);window.addEventListener('focus',refresh);
    return()=>{t.active=false;++t.generation;t.queued=false;t.controller?.abort();t.controller=null;clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('focus',refresh);if(channel)supabase.removeChannel(channel);};
  },[loadDashboardData,user?.id,clearRoster]);
  const handleSendReminder = async student => {
    if(reminderBusy.current||loading||isRefreshing||error||!students.some(s=>s.id===student.id))return;
    reminderBusy.current=true;setRemindingId(student.id);
    try {
      const { data, error } = await supabase.rpc('queue_counselor_reminder', { learner_id: student.id });
      if(error||typeof data!=='string'||!data)throw Error('Reminder could not be confirmed. Refresh before retrying.');
      const email = await dispatchNotifications([data]);
      toast.success(email.status === 'accepted' ? 'Reminder accepted by email provider; inbox delivery is not confirmed.' : 'Reminder recorded. Email remains queued for delivery.');
    } catch (error) { toast.error(error.message || CONFIG.MESSAGES.REMINDER_FAILED); }
    finally { reminderBusy.current=false;setRemindingId(null); }
  };
  const handleRefresh = useCallback(() => {
    loadDashboardData(false);
  }, [loadDashboardData]);
  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return students.filter(student => {
      const matchesSearch = !query || (student.full_name || '').toLowerCase().includes(query) || (student.email || '').toLowerCase().includes(query);
      const apps = applications.filter(app => app.student_id === student.id);
      const matchesFilter = rosterFilter === 'all' || (rosterFilter === 'no-applications' && apps.length === 0) || (rosterFilter === 'deadlines' && apps.some(app => {
        const days = getDaysBetween(app.deadline);
        return days !== null && days >= 0 && days <= CONFIG.WARNING_DAYS;
      }));
      return matchesSearch && matchesFilter;
    });
  }, [students, applications, searchQuery, rosterFilter]);
  const totalStudents = students.length;
  const totalApps = applications.length;
  const submittedApps = applications.filter(a => ['Submitted', 'Pending NBT', 'Accepted', 'Waitlisted', 'Rejected'].includes(a.stage)).length;
  const urgentDeadlines = useMemo(() => {
    const uniqueStudents = new Set(applications.filter(a => {
      if (!a.deadline) return false;
      const d = getDaysBetween(a.deadline);
      return d !== null && d >= 0 && d <= CONFIG.URGENT_DAYS;
    }).map(a => a.student_id));
    return uniqueStudents.size;
  }, [applications]);
  return <div className="min-h-screen bg-background py-4 sm:py-8">
      <div className="mx-auto max-w-6xl space-y-6 px-3 sm:px-6 lg:px-8">
        <WorkspaceHeader
          title="Counselor Dashboard"
          description="Review learner applications, upcoming deadlines, and supporting documents."
          actions={<Button size="sm" variant="outline" onClick={handleRefresh} disabled={loading || isRefreshing}>
            <RefreshCw className={`mr-2 h-3.5 w-3.5 ${loading || isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Syncing…' : 'Sync'}
          </Button>}
        />
        {isStaffAdministrator && <CounselorAssignment />}
        {!isStaffAdministrator && <p className="text-sm text-muted-foreground">Only learners who approved sharing with you appear here. Ask your administrator to request an assignment if your roster is empty.</p>}

        {}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[{
          label: "Linked learners",
          value: totalStudents,
          icon: <Users className="w-4 h-4 text-primary" />,
          bg: "bg-primary/5"
        }, {
          label: "Applications",
          value: totalApps,
          icon: <GraduationCap className="w-4 h-4 text-blue-500" />,
          bg: "bg-blue-50 dark:bg-blue-950/50"
        }, {
          label: "Submitted or progressed",
          value: submittedApps,
          icon: <CheckCircle2 className="w-4 h-4 text-purple-500" />,
          bg: "bg-purple-50 dark:bg-purple-950/50"
        }, {
          label: `Learners with dates in ${CONFIG.URGENT_DAYS}d`,
          value: urgentDeadlines,
          icon: <Clock className="w-4 h-4 text-amber-500" />,
          bg: "bg-amber-50 dark:bg-amber-950/50"
        }].map(k => <div key={k.label} className={`${k.bg} rounded-xl p-2 sm:p-3 flex items-start gap-2 min-w-0`}>
              <span className="shrink-0" aria-hidden="true">{k.icon}</span>
              <div className="min-w-0">
                <div className={(loading||error?'text-sm sm:text-base':'text-xl')+' font-bold leading-tight break-words'}>{loading||error?'Unavailable':k.value}</div>
                <div className="text-xs text-foreground/80 break-words">{k.label}</div>
              </div>
            </div>)}
        </div>

        {}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter learner roster">
          {[['all', 'All learners'], ['deadlines', 'Approaching deadlines'], ['no-applications', 'No saved applications']].map(([value, label]) => <Button className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]" key={value} size="sm" variant={rosterFilter === value ? 'default' : 'outline'} aria-pressed={rosterFilter === value} onClick={() => setRosterFilter(value)}>{value === 'deadlines' ? 'Deadlines within ' + CONFIG.WARNING_DAYS + ' days' : label}</Button>)}
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search students by name or email..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-9 h-10 w-full" aria-label="Search students" />
          {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search">
              ✕
            </button>}
        </div>

        {}
        {error && <Card role="alert" className="border-destructive/20 bg-destructive/5">
            <CardContent className="pt-4 pb-4 flex items-center gap-3 flex-wrap">
              <AlertCircle className="w-5 h-5 text-destructive shrink-0" />
              <p className="text-sm text-red-800 dark:text-red-200 flex-1 min-w-0 break-words">{error}</p>
              <Button size="sm" variant="outline" onClick={handleRefresh} className="shrink-0">
                Retry
              </Button>
            </CardContent>
          </Card>}

        {}
        {isRefreshing&&!error&&<p role="status" className="text-xs text-muted-foreground">Refreshing last verified roster; reminder actions are paused until confirmed.</p>}
        {error?null:loading ? <div className="flex flex-col justify-center items-center py-20 gap-3 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm">{CONFIG.MESSAGES.LOADING}</p>
          </div> : filteredStudents.length === 0 ? <div className="text-center py-16 border rounded-xl bg-muted/10">
            <Users className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-foreground mb-1">{CONFIG.MESSAGES.NO_STUDENTS}</p>
            <p className="text-sm text-muted-foreground">
              {searchQuery || rosterFilter !== 'all' ? 'Try another filter or clear your search.' : CONFIG.MESSAGES.ADD_STUDENTS}
            </p>
          </div> : <div className="space-y-2">
            {filteredStudents.map(student => <StudentRow key={student.id} student={student} applications={applications} documents={documents} onRemind={handleSendReminder} isLoading={!!remindingId||loading||isRefreshing||!!error} />)}
          </div>}
      </div>
    </div>;
}

export default function CounselorDashboard(props) {
  const {user,isAdmin}=useAuth();
  return <ReleaseGate feature="counselorPortal"><CounselorDashboardImplementation key={(user?.id||'signed-out')+':'+(user?.role||'')} user={user} isAdmin={isAdmin} {...props} /></ReleaseGate>;
}
