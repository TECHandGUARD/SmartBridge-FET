import { ANNOUNCEMENT_CARD_FIELDS,visibleAnnouncements } from '@/lib/catalogue-privacy';
import WorkspaceHeader from '@/components/dashboard/WorkspaceHeader';
import MessagingInbox from '@/components/messaging/MessagingInbox';
import { CounselorSharing } from '@/components/counselor/CounselorAccess';
import useSubscriptionPrices from '@/hooks/useSubscriptionPrices';
import ReleaseGate from '@/components/operations/ReleaseGate';
import { useDashboardSection } from '@/lib/useDashboardSection';
import ParentChildLink from '@/components/parent/ParentChildLink';
import { useAuth } from '@/lib/AuthContext';
import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { readStudyProfile, StudyProfileEditor } from '@/components/student/LearnerStudyProfile';
import { SUBJECTS } from '@/lib/subjects';
import usePremiumAccess from '@/hooks/usePremiumAccess';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { GraduationCap, BookOpen, Star, TrendingUp, ArrowRight, Crown } from 'lucide-react';
import StudentQuickActions from '@/components/student/StudentQuickActions';
import DashboardPremiumGate from '@/components/ui/DashboardPremiumGate';
import GradeProgressTracker from '@/components/student/GradeProgressTracker';
import StudyReminderManager from '@/components/student/StudyReminderManager';
import ProgressCharts from '@/components/student/ProgressCharts';

import ResourceBookmarks from '@/components/student/ResourceBookmarks';
import MilestoneBadges from '@/components/student/MilestoneBadges';
import StudyHeatmap from '@/components/student/StudyHeatmap';
import AIStudyPlanner from '@/components/student/AIStudyPlanner';
import WeeklyGoals from '@/components/student/WeeklyGoals';
import StudyGamification from '@/components/student/StudyGamification';
import InteractiveFlashcards from '@/components/student/InteractiveFlashcards';
import AIStudyAssistant from '@/components/student/AIStudyAssistant';
import StudentProgressDashboard from '@/components/student/StudentProgressDashboard';
import SyllabusTopicTracker from '@/components/student/SyllabusTopicTracker';
import ApplicationTracker from '@/components/opportunities/ApplicationTracker';
import { AnnouncementBanner } from '@/components/admin/AnnouncementManager';

export default function StudentDashboard() {
  const { user } = useAuth() || {};
  return <StudentWorkspace key={(user?.id||'signed-out')+':'+(user?.role||'')} user={user}/>;
}
function StudentWorkspace({user}) {
  const storedProfile = user?.user_metadata?.learner_study_profile;
  const profile = useMemo(() => readStudyProfile(storedProfile), [storedProfile]);
  const mySubjects = useMemo(() => SUBJECTS.filter(s => profile.subjects.includes(s.code)), [profile]);
  const subscriptionPrices = useSubscriptionPrices();
  const studentPrice = subscriptionPrices.data?.find(item => item.product === 'student')?.amount_cents / 100;
  const priceLabel = Number.isFinite(studentPrice) ? `R${studentPrice}/month` : 'View current price';
  const { isPremium, isOnTrial, trialDaysLeft, loading: premLoading,error:premError,refresh:retryPremium } = usePremiumAccess(user);
  const [resources,setResources]=useState([]);
  const [resourceLoading,setResourceLoading]=useState(true);
  const [resourceError,setResourceError]=useState(false);
  const [resourceRetry,setResourceRetry]=useState(0);
  const [activeSection,toggleSection]=useDashboardSection('student');
  const [announcements,setAnnouncements]=useState([]);
  const [announcementError,setAnnouncementError]=useState(false);
  const [announcementRetry,setAnnouncementRetry]=useState(0);

  useEffect(()=>{
    const controller=new AbortController();
    if(!user?.id){setResources([]);setResourceLoading(false);return ()=>controller.abort();}
    setResources([]);setResourceLoading(true);setResourceError(false);
    (async()=>{
      try{
        let query=supabase.from('resources').select('id,title,subject,grade,type,is_premium').eq('is_approved',true);
        if(mySubjects.length)query=query.eq('grade',profile.grade).in('subject',mySubjects.map(s=>s.name));
        const {data,error}=await query.order('created_at',{ascending:false}).limit(6).abortSignal(controller.signal);
        if(controller.signal.aborted)return;if(error)throw error;setResources(data||[]);
      }catch{if(!controller.signal.aborted)setResourceError(true);}
      finally{if(!controller.signal.aborted)setResourceLoading(false);}
    })();
    return ()=>controller.abort();
  },[user?.id,profile.grade,mySubjects,resourceRetry]);
  useEffect(()=>{
    const controller=new AbortController();
    if(!user?.id){setAnnouncements([]);return ()=>controller.abort();}
    setAnnouncements([]);setAnnouncementError(false);
    (async()=>{
      try{
        const {data,error}=await supabase.from('platform_announcements').select(ANNOUNCEMENT_CARD_FIELDS).eq('is_active',true).order('created_at',{ascending:false}).limit(10).abortSignal(controller.signal);
        if(controller.signal.aborted)return;if(error)throw error;
        setAnnouncements(visibleAnnouncements(data,'student'));
      }catch{if(!controller.signal.aborted)setAnnouncementError(true);}
    })();
    return ()=>controller.abort();
  },[user?.id,announcementRetry]);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm">
          <GraduationCap className="w-16 h-16 text-primary mx-auto mb-4" />
          <h2 className="font-playfair text-2xl font-bold mb-2">Student Dashboard</h2>
          <p className="text-muted-foreground mb-6">Please sign in to access your student dashboard.</p>
          <Button onClick={() => window.location.href = '/login'} className="bg-primary">Sign In</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-w-0 bg-background py-4 sm:py-8">
      <div className="mx-auto w-full max-w-6xl min-w-0 px-3 sm:px-6 lg:px-8">
        <CounselorSharing userId={user.id} />

        <WorkspaceHeader
          title={<>Welcome back, {user.full_name?.split(' ')[0] || 'Student'}!</>}
          description="Your study space, organised around your subjects."
        />

        {!activeSection && (
          <section aria-labelledby="learner-next-step" className="mb-5 min-w-0 rounded-2xl border bg-card p-[12px] sm:p-5">
            <h2 id="learner-next-step" className="font-playfair text-xl font-bold text-foreground">Start learning</h2>
            <p className="mt-1 text-sm text-muted-foreground">Choose what to work on today.</p>
            <nav aria-label="Learning activities" className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:grid-cols-3">
              <Button asChild className="h-auto min-h-[44px] min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]"><Link to="/assessments">My assessments</Link></Button>
              <Button asChild variant="outline" className="h-auto min-h-[44px] min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]"><Link to="/quiz">Practise a quiz</Link></Button>
              <Button asChild variant="outline" className="h-auto min-h-[44px] min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px] min-[360px]:col-span-2 md:col-span-1"><Link to="/bookings">My bookings</Link></Button>
            </nav>
          </section>
        )}
        {(!activeSection || activeSection === 'subjects') && <StudyProfileEditor key={user.id} profile={profile} />}
        <section aria-label="Account plan" className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-[12px] sm:px-5">
          <h2 className="text-sm font-semibold">Account plan</h2>
            {premLoading?<Badge variant="outline">Checking premium access…</Badge>:premError?<Button variant="outline" size="sm" onClick={retryPremium}>Retry premium access</Button>:isPremium && !isOnTrial ? (
              <Badge className="bg-secondary/20 text-amber-800 border-amber-200 dark:text-amber-200 dark:border-amber-800 gap-1.5 px-3 py-1.5">
                <Star className="w-4 h-4 fill-current" /> Premium Member
              </Badge>
            ) : isOnTrial ? (
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800 gap-1.5 px-3 py-1.5">
                <Star className="w-4 h-4" /> Free Trial — {trialDaysLeft}d left
              </Badge>
            ) : (
              <Button asChild size="sm" className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px] gap-1.5 bg-secondary text-secondary-foreground hover:bg-secondary/90">
                <Link to="/premium"><Crown className="w-[16px] h-[16px]" aria-hidden="true" /><span className="min-w-0 [overflow-wrap:anywhere]">Upgrade — {priceLabel}</span></Link>
              </Button>
            )}

        </section>
        <ParentChildLink user={user} />

        {/* Platform Announcements */}
        {announcementError&&<div role="status" className="rounded-lg border p-3 text-sm mb-3">Announcements could not be loaded. Other learner tools remain available. <Button size="sm" variant="outline" onClick={()=>setAnnouncementRetry(n=>n+1)}>Retry announcements</Button></div>}
        {announcements.length > 0 && (
          <div className="mb-5 space-y-2">
            {announcements.map(a => <AnnouncementBanner key={a.id} announcement={a} />)}
          </div>
        )}

        {/* Quick Nav */}
        <div data-tour="dashboard-navigation" className="mb-6">
          <StudentQuickActions onAction={toggleSection} activeSection={activeSection} />
        </div>

        {/* ===== SECTIONS ===== */}

        {/* My Subjects */}
        {activeSection === 'subjects' && (
          <div className="mb-6">
            <Card className="border-border">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-playfair">My Subjects</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {mySubjects.map((subject) => (
                    <Link key={subject.code} to={`/subjects/${subject.code}?grade=${encodeURIComponent(profile.grade)}`}
                      className="flex items-center gap-3 p-3 rounded-xl bg-muted/50 hover:bg-muted transition-colors group">
                      <span className="text-xl">{subject.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate group-hover:text-primary transition-colors">{subject.name}</p>
                        <p className="text-xs text-muted-foreground">{subject.category}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* My Progress */}
        {activeSection === 'progress' && (
          <div className="mb-6 space-y-4">
            <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
              <ProgressCharts user={user} />
              <GradeProgressTracker user={user} />
              <StudyReminderManager user={user} />
            </div>
            <StudentProgressDashboard user={user} />
            <SyllabusTopicTracker user={user} profile={profile} />
            <StudyHeatmap user={user} />
          </div>
        )}

        {/* AI Tools */}
        {activeSection === 'ai' && (
          <div className="mb-6 space-y-4">
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Personal Study Planner">
              <AIStudyPlanner user={user} />
            </DashboardPremiumGate>
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="AI Study Assistant">
              <AIStudyAssistant user={user} />
            </DashboardPremiumGate>
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Interactive Flashcards">
              <InteractiveFlashcards user={user} />
            </DashboardPremiumGate>
          </div>
        )}

        {/* Goals & Badges */}
        {activeSection === 'goals' && (
          <div className="mb-6 space-y-4">
            <WeeklyGoals user={user} />
            <div className="grid sm:grid-cols-2 gap-4">
              <MilestoneBadges user={user} />
              <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Study Gamification">
                <StudyGamification user={user} />
              </DashboardPremiumGate>
            </div>
          </div>
        )}

        {/* Science Lab — free for all */}
        {activeSection === 'simulations' && (
          <div className="mb-6">
            <ReleaseGate feature="simulations"><div className="rounded-xl border bg-card p-5"><h2 className="text-2xl font-bold">SmartBridge Lab</h2><p className="my-3">Explore interactive science and mathematics experiments.</p><Link className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground" to="/stem-lab">Open SmartBridge Lab</Link></div></ReleaseGate>
          </div>
        )}

        {/* Bookmarks */}
        {activeSection === 'bookmarks' && (
          <div className="mb-6">
            <ResourceBookmarks user={user} />
          </div>
        )}

        {/* Messages */}
        {activeSection === 'messages' && (
          <div className="mb-6 space-y-4">
            <MessagingInbox user={user}/>
            <Link className="text-sm underline" to="/forum">Open the free community forum</Link>
          </div>
        )}

        {/* University Applications */}
        {activeSection === 'applications' && (
          <div className="mb-6">
            <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="University Application Tracker">
              <ApplicationTracker userEmail={user?.email} />
            </DashboardPremiumGate>
          </div>
        )}

        {/* Default overview when nothing selected */}
        {!activeSection && (
          <div className="space-y-6">

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Subjects', value: mySubjects.length, icon: BookOpen, color: 'bg-primary/10 text-primary' },
                { label: 'My grade', value: profile.track === 'postschool' ? 'Post-school' : profile.grade || 'Choose grade', icon: GraduationCap, color: 'bg-blue-100 text-blue-700' },
                { label: 'Recent resources', value: resourceLoading?'…':resourceError?'—':resources.length, icon: TrendingUp, color: 'bg-green-100 text-green-700' },
                { label: 'My Status', value: isPremium ? (isOnTrial ? 'Trial' : 'Premium') : 'Free', icon: Star, color: 'bg-amber-100 text-amber-700' },
              ].map(({ label, value, icon: Icon, color }) => (
                <Card key={label} className="min-w-0 border-border p-[8px] sm:p-6">
                  <CardContent className="min-w-0 p-[8px] sm:p-6">
                    <div className={`w-[36px] h-[36px] rounded-xl ${color} flex items-center justify-center mb-2`}><Icon className="w-4 h-4" /></div>
                    <p className="font-playfair text-2xl font-bold">{value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Recent Resources */}
            <Card className="border-border min-w-0 p-[8px] sm:p-6">
              <CardHeader className="flex min-w-0 flex-row flex-wrap items-center justify-between gap-2 space-y-0 px-[8px] pt-[12px] pb-3 sm:px-6">
                <CardTitle className="font-playfair text-base min-w-0 [overflow-wrap:anywhere]">{mySubjects.length ? 'Resources for your grade and subjects' : 'Recent Resources'}</CardTitle>
                <Button asChild variant="outline" size="sm" className="h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]">
                  <Link to="/resources-library">Browse resources</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2 px-[8px] sm:px-6">
                {resourceLoading&&<p role="status" className="text-sm text-muted-foreground">Loading study resources…</p>}
                {resourceError&&<div role="alert" className="text-sm">Recent resources could not be loaded. <Button size="sm" variant="outline" onClick={()=>setResourceRetry(n=>n+1)}>Retry recent resources</Button></div>}
                {!resourceLoading&&!resourceError&&resources.length === 0 && <p className="text-sm text-muted-foreground">{mySubjects.length ? 'No approved resources match your grade and subjects yet. You can still browse the library.' : 'There are no recent resources to show.'}</p>}
                {resources.slice(0, 5).map((r) => (
                  <div key={r.id} className="flex items-center gap-2 text-sm">
                    <span className="text-base">{SUBJECTS.find(s => s.name === r.subject)?.icon || '📄'}</span>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium break-words">{r.title}</p>
                      <p className="text-xs text-muted-foreground">{r.grade} • {r.type}</p>
                    </div>
                    {r.is_premium && !isPremium && <Star className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Use the canonical, verified deletion-request flow, not a profile role mutation. */}
            <ReleaseGate feature="accountDeletion">
              <div className="border border-destructive/20 rounded-2xl p-5">
                <p className="text-sm font-semibold text-destructive mb-1">Account and data deletion</p>
                <p className="text-xs text-muted-foreground mb-3">Request verified deletion review. Some records may need to be retained as required by law; data is not instantly erased.</p>
                <Button asChild variant="outline" size="sm"><Link to="/account-deletion">Request account deletion</Link></Button>
              </div>
            </ReleaseGate>
          </div>
        )}
      </div>


    </div>
  );
}
