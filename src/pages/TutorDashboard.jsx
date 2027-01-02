import {TUTOR_PROFILE_EDITOR_FIELDS,TUTOR_RESOURCE_FIELDS,TUTOR_RESOURCE_LIMIT,isOwnTutorProfile,ownTutorResourceSample} from '@/lib/tutor-workspace-projections';
import { ANNOUNCEMENT_CARD_FIELDS,visibleAnnouncements } from '@/lib/catalogue-privacy';
import { TutorCommandHeader, TutorCommandCentre } from '@/components/tutor/TutorCommandCentre';
import TutorBusinessStudio from '@/components/tutor/TutorBusinessStudio';
import TutorSessionWorkflow from '@/components/tutor/TutorSessionWorkflow';
import FileLink from '@/components/operations/FileLink';
import { removePrivate } from '@/lib/private-storage';
import { parseTutorRate } from '@/lib/tutor-pricing';
import { safePublicUrl } from '@/lib/marketing';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import useSubscriptionPrices from '@/hooks/useSubscriptionPrices';
import { currentTutorProPrice } from '@/lib/tutor-plan-comparison';
import { isDashboardSectionEnabled } from '@/lib/release-scope';
import { useAuth } from '@/lib/AuthContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BookOpen, CheckCircle, FileText, Star, Trash2, Loader2 } from 'lucide-react';
import usePremiumAccess from '@/hooks/usePremiumAccess';
import DashboardPremiumGate from '@/components/ui/DashboardPremiumGate';
import { toast } from 'sonner';

import TutorQuickActions, { teachingTools, tutorPages } from '@/components/tutor/TutorQuickActions';
import UpcomingSessionsWidget from '@/components/tutor/UpcomingSessionsWidget';
import ResourceTemplateUploader from '@/components/tutor/ResourceTemplateUploader';
import TutorAvailabilityManager from '@/components/tutor/TutorAvailabilityManager';
import BookingCalendar from '@/components/tutor/BookingCalendar';
import MeetingLinks from '@/components/tutor/MeetingLinks';
import TutorFinanceWorkspace from '@/components/tutor/TutorFinanceWorkspace';
import BookedLearnerRoster from '@/components/tutor/BookedLearnerRoster';
import ChatInbox from '@/components/tutor/ChatInbox';
import BookingRequests from '@/components/tutor/BookingRequests';
import TutorReviews from '@/components/tutor/TutorReviews';
import TutorProfileEditor from '@/components/tutor/TutorProfileEditor';
import TutorNameSetup from '@/components/tutor/TutorNameSetup';
import {splitTutorName} from '@/lib/tutor-application';
import TutorEmailPreferences from '@/components/tutor/TutorEmailPreferences';
import TutorVerificationBadge from '@/components/tutor/TutorVerificationBadge';
import ReleaseGate from '@/components/operations/ReleaseGate';
import QuizBuilder from '@/components/quiz/QuizBuilder';
import LessonPlanner from '@/components/tutor/LessonPlanner';
import { TutorSkillsLab, TutorCareerStudio } from '@/components/tutor/TutorProfessionalWorkspace';
import { canUseTutorProfessional, blankProfessionalDraft } from '@/lib/tutor-professional';
import { blankActionPlan } from '@/lib/tutor-career-action-plan';
import { blankSkillsPractice } from '@/lib/tutor-skills-pathway';
import { useTutorProfessionalDraft } from '@/components/tutor/TutorProfessionalDraftContext';
import TutorLessonStudio from '@/components/tutor/TutorLessonStudio';
import { AnnouncementBanner } from '@/components/admin/AnnouncementManager';

export default function TutorDashboard() {
  const { user, checkUser } = useAuth();
  return <TutorWorkspace key={(user?.id||'signed-out')+':'+(user?.role||'')} user={user} checkUser={checkUser}/>;
}
function TutorWorkspace({user,checkUser}) {
  const { isEnabled: featureEnabled, loading: featureLoading } = useFeatureFlags();
  const prices = useSubscriptionPrices();
  const price = currentTutorProPrice(prices);
  const subscriptionLabel = price.state==='ready' ? `R${(price.cents/100).toFixed(2)} for one month` : price.state==='checking'?'Checking current price…':'View current price';
  const { isPremium, isOnTrial, trialDaysLeft, loading: premLoading,error:premError,refresh:retryPremium } = usePremiumAccess(user);
  const professionalState=useTutorProfessionalDraft();
  const professionalRoleAllowed=canUseTutorProfessional(user)&&!!professionalState;
  const [profile, setProfile] = useState(null);
  const [resources, setResources] = useState([]);
  const [resourcesCapped,setResourcesCapped] = useState(false);
  const [resourcePage,setResourcePage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [profileStatus,setProfileStatus]=useState('loading');
  const professionalAllowed=professionalRoleAllowed&&profileStatus==='ready'&&profile?.is_verified===true;
  const setProfessionalDraft=professionalState?.setDraft,setProfessionalChecklist=professionalState?.setChecklist,setProfessionalActionPlan=professionalState?.setActionPlan,setProfessionalSkillsPractice=professionalState?.setSkillsPractice;
  useEffect(()=>{if(profileStatus==='missing'||profileStatus==='error'||profileStatus==='ready'&&profile?.is_verified!==true){setProfessionalDraft?.(blankProfessionalDraft());setProfessionalChecklist?.({});setProfessionalActionPlan?.(blankActionPlan());setProfessionalSkillsPractice?.(blankSkillsPractice());}},[profileStatus,profile?.is_verified,setProfessionalDraft,setProfessionalChecklist,setProfessionalActionPlan,setProfessionalSkillsPractice]);
  const [resourcesStatus,setResourcesStatus]=useState('loading');
  const [announcementStatus,setAnnouncementStatus]=useState('loading');
  const generations=useRef({profile:0,resources:0,announcements:0});
  const { feature: activeSection } = useParams();
  const resourceOffset=activeSection==='upload'?resourcePage*TUTOR_RESOURCE_LIMIT:0;
  useEffect(()=>{if(activeSection!=='upload')setResourcePage(0);},[activeSection]);
  const location = useLocation();
  const page = tutorPages.find(item => item.key === activeSection);
  const careerAnchor=activeSection==='career-studio'&&['#career-profile','#career-network','#career-review','#professional-action-plan','#career-opportunities','#career-private-drafts'].includes(location.hash)?location.hash:'';
  useEffect(() => {
    if (page && !loading) {
      if(careerAnchor){
        const frame=requestAnimationFrame(()=>{
          const anchor=document.getElementById(careerAnchor.slice(1));
          if(anchor){anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'start',behavior:'instant'});return;}
          document.getElementById('tutor-page-title')?.focus({preventScroll:true});
          window.scrollTo(0,0);
        });
        return ()=>cancelAnimationFrame(frame);
      }
      document.getElementById('tutor-page-title')?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [page, loading, careerAnchor]);
  const [announcements, setAnnouncements] = useState([]);


  const loadProfile=useCallback(async()=>{
    if(!user?.id){setLoading(false);return;}
    const version=++generations.current.profile;
    setProfileStatus('loading');
    try{
      const {data,error}=await withTimeout(supabase.from('tutor_profiles').select(TUTOR_PROFILE_EDITOR_FIELDS).eq('user_id',user.id).maybeSingle());
      if(error||data&&!isOwnTutorProfile(data,user.id))throw Error('Profile could not be scoped');
      if(version===generations.current.profile){setProfile(data||null);setProfileStatus(data?'ready':'missing');}
    }catch{if(version===generations.current.profile){setProfile(null);setProfileStatus('error');}}
    finally{if(version===generations.current.profile)setLoading(false);}
  },[user?.id]);

  const loadResources=useCallback(async()=>{
    if(!user?.id)return;
    const version=++generations.current.resources;
    setResourcesStatus('loading');
    try{
      const {data,error}=await withTimeout(supabase.from('resources').select(TUTOR_RESOURCE_FIELDS).eq('tutor_id',user.id).order('created_at',{ascending:false}).order('id').range(resourceOffset,resourceOffset+TUTOR_RESOURCE_LIMIT));
      if(error)throw Error('Unavailable');
      const sample=ownTutorResourceSample(data,user.id);
      if(version===generations.current.resources){setResources(sample.rows);setResourcesCapped(sample.capped);setResourcesStatus('ready');}
    }catch{if(version===generations.current.resources){setResources([]);setResourcesCapped(false);setResourcesStatus('error');}}
  },[user?.id,resourceOffset]);

  const loadAnnouncements=useCallback(async()=>{
    if(!user?.id)return;
    const version=++generations.current.announcements;
    setAnnouncementStatus('loading');
    try{
      const {data,error}=await withTimeout(supabase.from('platform_announcements').select(ANNOUNCEMENT_CARD_FIELDS).eq('is_active',true).order('created_at',{ascending:false}).limit(10));
      if(error||!Array.isArray(data))throw new Error('Unavailable');
      if(version===generations.current.announcements){
        setAnnouncements(visibleAnnouncements(data,'tutor'));
        setAnnouncementStatus('ready');
      }
    }catch{if(version===generations.current.announcements){setAnnouncements([]);setAnnouncementStatus('error');}}
  },[user?.id]);

  const updateProfile=useCallback(next=>{++generations.current.profile;if(next&&!isOwnTutorProfile(next,user?.id)){setProfile(null);setProfileStatus('error');}else{setProfile(next);setProfileStatus(next?'ready':'missing');}setLoading(false);},[user?.id]);

  useEffect(()=>{
    if(!user?.id)return;
    void loadProfile();void loadAnnouncements();
    let timer;
    const refresh=()=>{clearTimeout(timer);timer=setTimeout(()=>void loadProfile(),200);};
    const channel=supabase.channel(`tutor-profile-${user.id}`).on('postgres_changes',{event:'*',schema:'public',table:'tutor_profiles',filter:`user_id=eq.${user.id}`,select:['id']},refresh).subscribe();
    return ()=>{
      clearTimeout(timer);
      ++generations.current.profile;++generations.current.announcements;
      supabase.removeChannel(channel);
    };
  },[user?.id,loadAnnouncements,loadProfile]);

  useEffect(()=>{
    if(!user?.id)return;
    void loadResources();
    let timer;
    const refresh=()=>{clearTimeout(timer);timer=setTimeout(()=>void loadResources(),200);};
    const channel=supabase.channel(`tutor_resources:${user.id}`).on('postgres_changes',{event:'*',schema:'public',table:'resources',filter:`tutor_id=eq.${user.id}`,select:['id']},refresh).subscribe();
    return ()=>{
      clearTimeout(timer);++generations.current.resources;
      supabase.removeChannel(channel);
    };
  },[user?.id,loadResources]);

  const goToResourcePage=next=>{if(Number.isInteger(next)&&next>=0&&next!==resourcePage){setResourcesStatus('loading');setResourcePage(next);}};

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this resource? This action cannot be undone.')) return;
    try {
      const { data: deleted, error } = await supabase
        .from('resources')
        .delete()
        .eq('id', id)
        .eq('tutor_id', user.id)
        .select('id,file_url')
        .maybeSingle();

      if (error) throw error;
      if (!deleted) throw new Error('Only your own resources awaiting review can be deleted.');

      setResources(prev => prev.filter(r => r.id !== id));
      void loadResources();
      try {
        if (deleted.file_url) await removePrivate(supabase, deleted.file_url);
        toast.success('Resource and uploaded file deleted.');
      } catch (cleanupError) {
        console.warn('Private resource file cleanup requires follow-up:', cleanupError);
        toast.warning('Resource removed. Its stored file could not be cleaned up automatically and needs administrator review.');
      }
    } catch (error) {
      console.error('Delete error:', error);
      toast.error('Failed to delete resource.');
    }
  };


  // ---- Access Control Screens ----
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm">
          <BookOpen className="w-16 h-16 text-primary mx-auto mb-4" />
          <h2 className="font-playfair text-2xl font-bold mb-2">Tutor Dashboard</h2>
          <p className="text-muted-foreground mb-6">Please sign in to access your tutor dashboard.</p>
          <Button onClick={() => supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback` } })} className="bg-primary">Sign In</Button>
        </div>
      </div>
    );
  }

  const authorizedRoles = ['tutor', 'sace_tutor', 'student_tutor', 'admin'];
  if (user.role === 'tutor_pending') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm px-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-amber-600" />
          </div>
          <h2 className="font-playfair text-2xl font-bold mb-2">Application Submitted</h2>
          <p className="text-muted-foreground mb-3">Your tutor profile is currently under review by our admin team. You'll receive an email once verified.</p>
          <p className="text-sm text-muted-foreground bg-amber-50 border border-amber-200 rounded-xl p-3">⏳ Verification typically takes <strong>1–2 business days</strong>.</p>
          <div className="mt-4 text-left"><TutorEmailPreferences user={user} /></div>
        </div>
      </div>
    );
  }
  if (!authorizedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center max-w-sm px-4">
          <BookOpen className="w-16 h-16 text-destructive mx-auto mb-4" />
          <h2 className="font-playfair text-2xl font-bold mb-2">Access Denied</h2>
          <p className="text-muted-foreground mb-4">This area is for verified tutors only.</p>
          <Button onClick={() => window.location.href = '/'} variant="outline">Return Home</Button>
        </div>
      </div>
    );
  }

  if (['edtech-skills','career-studio','business-studio'].includes(activeSection) && !professionalRoleAllowed) return <Navigate replace to="/tutor-dashboard" />;

  if (loading) {
    return (
      <div role="status" aria-label="Loading tutor profile" className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (['edtech-skills','career-studio','business-studio'].includes(activeSection) && !professionalAllowed) {
    if(profileStatus==='loading') return <div role="status" aria-label="Checking tutor profile" className="p-8 text-center">Checking tutor profile…</div>;
    return <Navigate replace to="/tutor-dashboard"/>;
  }
  const params = new URLSearchParams(location.search);
  const legacy = params.get('section');
  if (legacy || (activeSection && (!page || !isDashboardSectionEnabled('tutor', activeSection)))) {
    params.delete('section');
    const anchorTool = teachingTools.find(tool => location.hash === '#tutor-' + tool.key);
    const key = activeSection || (legacy === 'teaching-toolkit' && anchorTool ? anchorTool.key : legacy);
    const allowed = tutorPages.some(item => item.key === key) && isDashboardSectionEnabled('tutor', key);
    return <Navigate replace to={{ pathname: allowed ? '/tutor-dashboard/' + key : '/tutor-dashboard', search: params.toString() }} />;
  }

  const hourlyRate = parseTutorRate(profile?.session_price_per_hour ?? profile?.hourly_rate);
  const savedName=splitTutorName(user?.full_name,user?.email);
  const missingFields = [
    (!savedName.first||!savedName.surname)&&'first name and surname',
    !safePublicUrl(profile?.avatar_url) && 'profile photo',
    !profile?.bio?.trim() && 'bio',
    !profile?.subjects?.some(subject => subject?.trim()) && 'teaching subject',
    !Number.isFinite(hourlyRate) && 'hourly rate',
  ].filter(Boolean);

  const profileNotice=<>
        {profileStatus==='error'&&<div role="alert" className="mb-4 space-y-2 rounded border p-3"><p>Your tutor profile could not load. Profile-dependent information is unavailable; other workspace tools can still be used where authorised.</p><Button variant="outline" size="sm" onClick={loadProfile}>Retry tutor profile</Button></div>}
        {profileStatus==='missing'&&<div role="alert" className="mb-4 rounded border p-3">Your tutor profile is not available. Contact SmartBridge support to review your account.</div>}
  </>;

  return (
    <div className={`${professionalRoleAllowed?'tutor-readable':''} min-h-screen min-w-0 bg-background py-4 sm:py-8`}>
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 sm:px-6 lg:px-8">
        {page ? <header className="mb-5">
          <Link to="/tutor-dashboard" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">← Tutor Hub</Link>
          <h1 id="tutor-page-title" tabIndex={-1} className="font-playfair text-3xl font-bold">{page.label}</h1>
        </header> : <>
        <TutorCommandHeader
          firstName={user.full_name?.split(' ')[0] || 'Tutor'}
          actions={<>
            {profileStatus==='ready'&&profile?.is_verified && <Badge className="bg-blue-100 text-blue-700 border-blue-200 gap-1.5"><CheckCircle className="w-3.5 h-3.5" /> Admin Verified</Badge>}
            {premLoading?<Badge variant="outline" className="bg-emerald-50 text-emerald-950 border-emerald-100">Checking premium access…</Badge>:premError?<Button variant="outline" size="sm" onClick={retryPremium}>Retry premium access</Button>:isPremium && !isOnTrial ? (
              <Badge className="bg-secondary/20 text-amber-700 border-amber-200 gap-1.5">
                <Star className="w-3.5 h-3.5 fill-current" /> Pro Member
              </Badge>
            ) : isOnTrial ? (
              <Badge className="bg-blue-100 text-blue-700 border-blue-200 gap-1.5">
                <Star className="w-3.5 h-3.5" /> Free Trial — {trialDaysLeft}d left
              </Badge>
            ) : null}
          </>}
        />
        {profileNotice}
        {/* Platform Announcements */}
        {announcementStatus==='error'&&<div role="alert" className="mb-4 flex flex-wrap items-center gap-2 text-sm"><span>Announcements could not load.</span><Button variant="outline" size="sm" onClick={loadAnnouncements}>Retry announcements</Button></div>}
        {announcements.length > 0 && (
          <div className="mb-5 space-y-2">
            {announcements.map(a => <AnnouncementBanner key={a.id} announcement={a} />)}
          </div>
        )}

        <a href="#tutor-work-priorities" className="mb-2 inline-flex min-h-11 items-center rounded-lg border bg-card px-3 text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)document.getElementById('tutor-work-priorities')?.focus({preventScroll:true});}}>Jump to workspace tasks ↓</a>
        <div className="mb-5"><UpcomingSessionsWidget user={user}/></div>
          <nav aria-label="Professional workspace tools" className="mb-5 flex flex-wrap gap-3 rounded-xl border bg-card p-4">
            {['tutor', 'sace_tutor', 'student_tutor'].includes(user?.role) &&
              <Link to="/assessments" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Assessment Centre</Link>}
            <Link to="/meetings" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Virtual Meetings</Link>
            <Link to="/presentations" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">Presentation Studio</Link>
          </nav>

        <TutorCommandCentre professionalAllowed={professionalAllowed} draft={professionalState?.draft}/>

        {['sace_tutor', 'student_tutor', 'tutor'].includes(user?.role) && !featureLoading && featureEnabled('opportunities') && (
          <Link to="/opportunities" className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4 hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span><strong className="block">Student Opportunities</strong><span className="text-sm text-muted-foreground">University applications, bursaries and NBT preparation</span></span>
            <span className="text-sm font-semibold text-primary">Explore →</span>
          </Link>
        )}
        </>}
        <div className={page ? "min-w-0" : "grid min-w-0 gap-x-6 xl:grid-cols-[18rem_minmax(0,1fr)] xl:items-start"}>
        {!page && <div data-tour="dashboard-navigation" className="mb-6">
          <a href="#tutor-workspace-content" className="sr-only focus:not-sr-only focus:inline-block focus:p-3">Skip to workspace content</a>
          <TutorQuickActions showProfessionalTools={professionalAllowed} />
        </div>}

        <div id="tutor-workspace-content" tabIndex={-1} className="min-w-0 scroll-mt-20">
        {page&&profileNotice}

        {professionalAllowed && activeSection === 'edtech-skills' && <TutorSkillsLab draft={professionalState.draft} setDraft={professionalState.setDraft} practice={professionalState.skillsPractice} setPractice={professionalState.setSkillsPractice} />}
        {professionalAllowed && activeSection === 'career-studio' && <TutorCareerStudio draft={professionalState.draft} setDraft={professionalState.setDraft} actionPlan={professionalState.actionPlan} setActionPlan={professionalState.setActionPlan} />}

        {professionalAllowed && activeSection === 'business-studio' && <TutorBusinessStudio prices={prices} premiumAccess={isPremium} premiumLoading={premLoading} premiumError={premError} isOnTrial={isOnTrial}/>}

        {/* Free lesson design workspace — independent of tutor Pro subscription */}
        {activeSection === 'lesson-studio' && <div id="tutor-panel-lesson-studio" role="region" aria-label="Lesson Studio" className="mb-6 scroll-mt-24"><TutorLessonStudio /></div>}

        {/* Upload Resource (template system) */}
        {activeSection === 'upload' && (
          <div className="mb-6 space-y-4">
            <div className="flex justify-end"><Button type="button" size="sm" variant="outline" onClick={loadResources} disabled={resourcesStatus==='loading'}>Refresh uploads</Button></div>
              <ResourceTemplateUploader
              user={user}
              onUploaded={()=>{if(resourcePage>0)goToResourcePage(0);else void loadResources();}}
            />
            {resourcesStatus==='loading'?<p role="status">Loading uploaded resources…</p>:resourcesStatus==='error'?<div role="alert"><p>Uploaded resources could not load.</p><Button variant="outline" onClick={loadResources}>Retry resources</Button></div>:<ResourcesList resources={resources} capped={resourcesCapped} page={resourcePage} onPage={goToResourcePage} onDelete={handleDelete} />}
          </div>
        )}

        {/* Set Availability */}
        {activeSection === 'availability' && (
          <div className="mb-6 space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <TutorAvailabilityManager user={user} />
              <MeetingLinks user={user} onProfileUpdate={checkUser} />
              <TutorVerificationBadge user={user} profile={profile} onProfileUpdate={updateProfile} />
            </div>
            <BookingCalendar user={user} />
          </div>
        )}

        {/* Scoped, read-only replacement for unreleased legacy CRM and earnings tools. */}
        {activeSection==='students'&&<BookedLearnerRoster user={user}/>}
        {activeSection==='earnings'&&<TutorFinanceWorkspace user={user}/>}

        {/* Messages */}
        {activeSection === 'messages' && (
          <div className="mb-6">
            <ChatInbox user={user} />
          </div>
        )}

        {/* Booking Requests */}
        {activeSection === 'bookings' && (
          <div className="mb-6">
            <BookingRequests user={user} />
          </div>
        )}

        {/* My Reviews + Profile Editor */}
        {activeSection === 'reviews' && (
          <div className="mb-6 space-y-4">
            {profile&&<TutorNameSetup user={user} onSaved={async()=>{if(!await checkUser())throw Error('Account refresh failed');await loadProfile();}}/>}
            {profile && <TutorProfileEditor profile={profile} user={user} onProfileUpdate={updateProfile} />}
            <TutorReviews tutorEmail={user?.email} />
            <TutorEmailPreferences user={user} />
          </div>
        )}

        {activeSection === 'sessions' && (
          <section aria-label="Live sessions workspace" className="mb-6 space-y-5">
            <UpcomingSessionsWidget user={user} />
            {professionalAllowed&&<TutorSessionWorkflow checked={professionalState.checklist} setChecked={professionalState.setChecklist}/>}
          </section>
        )}

        {activeSection === 'teaching-toolkit' && (
          <nav aria-label="Teaching tools" className="grid gap-3 sm:grid-cols-3">
            {teachingTools.map(tool => <Link key={tool.key} to={'/tutor-dashboard/' + tool.key}
              className="rounded-xl border bg-card p-5 font-semibold text-primary hover:bg-muted">{tool.label}</Link>)}
          </nav>
        )}
        {activeSection === 'lesson-planner' && (
            <section id="tutor-lesson-planner" aria-label="Lesson Planner" tabIndex={-1} className="scroll-mt-24">
              <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Lesson Planner">
                <LessonPlanner user={user} />
              </DashboardPremiumGate>
            </section>
        )}
        {activeSection === 'stem-simulations' && (
            <section id="tutor-stem-simulations" aria-label="STEM simulations" tabIndex={-1} className="scroll-mt-24">
              <ReleaseGate feature="simulations"><div className="rounded-xl border bg-card p-5"><h2 className="text-2xl font-bold">SmartBridge Lab</h2><p className="my-3">Choose an interactive investigation for your next lesson.</p><Link className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground" to="/stem-lab">Open SmartBridge Lab</Link></div></ReleaseGate>
            </section>
        )}
        {activeSection === 'quiz-builder' && (
            <section id="tutor-quiz-builder" aria-label="Quiz Builder" tabIndex={-1} className="scroll-mt-24">
              <DashboardPremiumGate isPremium={isPremium} isLoading={premLoading} error={premError} onRetry={retryPremium} featureName="Quiz Builder">
                <QuizBuilder user={user} />
              </DashboardPremiumGate>
            </section>
        )}

        {/* Default overview when nothing is selected */}
        {!activeSection && (
          <div className="space-y-6">
            {profile?.is_verified && missingFields.length > 0 && (
              <section className="rounded-xl border border-primary/25 bg-primary/5 p-[12px] sm:p-5">
                <h2 className="font-playfair text-xl font-bold">Complete your tutor listing</h2>
                <p className="mt-1 text-sm">Still to add: {missingFields.join(', ')}.</p>
                <Button asChild className="mt-3 h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]"><Link to="/tutor-dashboard/reviews">Edit my profile</Link></Button>
              </section>
            )}
            <h2 className="font-playfair text-xl font-bold">Resource activity</h2>
            {resourcesStatus==='loading'?<p role="status">Loading resource activity…</p>:resourcesStatus==='error'?<div role="alert" className="space-y-2"><p>Resource activity could not load. Totals are currently unavailable.</p><Button variant="outline" size="sm" onClick={loadResources}>Retry resources</Button></div>:<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: resourcesCapped?'Latest Uploads':'Total Uploads', value: resources.length },
                { label: 'Premium Resources', value: resources.filter(r => r.is_premium).length },
                { label: 'Free Resources', value: resources.filter(r => !r.is_premium).length },
                { label: resourcesCapped?'Downloads in sample':'Total Downloads', value: resources.reduce((sum, r) => sum + (Number(r.download_count) || 0), 0) },
              ].map(({ label, value }) => (
                <Card key={label} className="min-w-0 border-border p-[8px] sm:p-6">
                  <CardContent className="min-w-0 p-[8px] text-center sm:p-6">
                    <p className="font-playfair text-2xl font-bold">{value}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                  </CardContent>
                </Card>
              ))}
            </div>}

            {resourcesStatus==='ready'&&resourcesCapped&&<p className="text-xs text-muted-foreground">Showing the latest 200 uploads. These figures describe this sample, not your complete history.</p>}
            {/* Tutor Pro upsell */}
            {profile&&!premLoading&&!premError&&(!isPremium||isOnTrial)&&(
              <div className="bg-gradient-to-r from-primary/10 to-green-dark/10 border border-primary/20 rounded-2xl p-[12px] sm:p-5 flex min-w-0 flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-4">
                <div className="flex-1">
                  <p className="font-playfair font-bold text-lg text-foreground">Compare Basic and Tutor Pro — {subscriptionLabel}</p>
                  <p className="text-sm text-foreground/80 mt-0.5">Compare the included Lesson Planner and Quiz Builder workflows with your current teaching practice before subscribing.</p>
                  <p className="text-xs text-foreground/80 mt-1">See current pricing and illustrative booking costs before choosing. A subscription does not guarantee learners, bookings or income.</p>
                </div>
                <Button asChild className="bg-primary gap-2 h-auto min-h-[44px] max-w-full whitespace-normal [overflow-wrap:anywhere] px-[12px] py-[8px]"><Link to={professionalAllowed?'/tutor-dashboard/business-studio':'/premium'}><Star className="w-[16px] h-[16px]" aria-hidden="true"/> <span className="min-w-0 [overflow-wrap:anywhere]">Compare plan options</span></Link></Button>
              </div>
            )}
          </div>
        )}
        </div>
        </div>
      </div>
    </div>
  );
}

// ---- Sub-component: Resources List ----
function ResourcesList({ resources, capped, page, onPage, onDelete }) {
  if (resources.length === 0 && page===0) return null;
  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-playfair">My Uploaded Resources ({resources.length} on page {page+1})</CardTitle>
      </CardHeader>
      <CardContent>
        {(capped||page>0)&&<p className="text-xs text-muted-foreground mb-3">Showing your uploads in pages of up to 200, newest first.</p>}
        {!resources.length&&<p className="text-sm text-muted-foreground">No uploads on this page.</p>}
        <div className="space-y-2">
          {resources.map(r => (
            <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/40 hover:bg-muted transition-colors">
              <FileText className="w-5 h-5 text-muted-foreground flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium text-sm">{r.title}</p>
                  {r.is_premium && (
                    <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs gap-1">
                      <Star className="w-3 h-3 fill-current" /> Premium
                    </Badge>
                  )}
                  <Badge variant={r.is_approved ? 'outline' : r.is_rejected ? 'destructive' : 'secondary'} className="text-[10px]">
                    {r.is_approved ? 'Approved' : r.is_rejected ? 'Changes requested' : 'Pending review'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{r.subject} • {r.grade} • {r.type}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {r.file_url && (
                  <FileLink reference={r.file_url}>
                    <span>View</span>
                  </FileLink>
                )}
                {!r.is_approved && <Button size="sm" variant="ghost" className="text-destructive h-8" aria-label={`Delete ${r.title}`} onClick={() => onDelete(r.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>}
              </div>
            </div>
          ))}
        </div>
        {(capped||page>0)&&<nav aria-label="Resource pages" className="flex flex-wrap gap-2 mt-4"><Button type="button" variant="outline" disabled={page===0} onClick={()=>onPage(page-1)}>Previous page</Button><Button type="button" variant="outline" disabled={!capped} onClick={()=>onPage(page+1)}>Next page</Button></nav>}
      </CardContent>
    </Card>
  );
}
