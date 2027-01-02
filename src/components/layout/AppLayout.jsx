import { useState, useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { supabase } from '@/lib/supabaseClient';
import Navbar from './Navbar';
import NotificationInbox from '@/components/operations/NotificationInbox';
import Footer from './Footer';
import MobileHeader from './MobileHeader';
import MobileBottomTabs from './MobileBottomTabs';
import TutorMobileQuickKeys from '@/components/tutor/TutorMobileQuickKeys';
import MobileAppFooter from './MobileAppFooter';
import { useAuth } from '@/lib/AuthContext';
import { withTimeout } from '@/lib/auth-utils';
import TutorPendingScreen from '@/components/tutor/TutorPendingScreen';
import GuidedTour from '@/components/onboarding/GuidedTour';
import { TutorProfessionalDraftProvider } from '@/components/tutor/TutorProfessionalDraftContext';
import { canUseTutorProfessional } from '@/lib/tutor-professional';

import { TUTOR_ROLES } from '@/lib/navigation';
import '@/components/tutor/tutor-readable.css';

export default function AppLayout() {
  const { user, isLoadingAuth: loading, checkUser: fetchUser, isAdmin, signOut } = useAuth();
  const [verification, setVerification] = useState(null);
  const [verificationAttempt,setVerificationAttempt]=useState(0);
  const tutorScope=user?.id&&!isAdmin&&TUTOR_ROLES.includes(user.role)?JSON.stringify([user.id,user.role,user.is_active]):null;
  const currentVerification=verification?.scope===tutorScope?verification:null;
  const tutorVerified=currentVerification?.verified??null;
  const tutorError=currentVerification?.failed===true;
  const retryTutorVerification=async()=>{await fetchUser();setVerificationAttempt(value=>value+1);};
  const reducedMotion = useReducedMotion();
  const main = useRef(null);
  const shell = useRef(null);
  const location = useLocation();
  const withinLab=/^\/stem-lab(?:\/[^/]+)?\/?$/.test(location.pathname);
  const withinTutorWorkspace=/^\/tutor-dashboard(?:\/|$)/.test(location.pathname);
  const tutorWorkspaceAllowed=!isAdmin&&canUseTutorProfessional(user)&&tutorVerified===true;
  const readableTutorChrome=withinTutorWorkspace&&tutorWorkspaceAllowed;
  useEffect(() => {
    if (!tutorScope) {setVerification(null);return;}
    let cancelled = false;
    const scope=tutorScope,accountId=user.id,role=user.role;
    setVerification(null);
    Promise.resolve(withTimeout(supabase.from('tutor_profiles').select('is_verified').eq('user_id',accountId).maybeSingle()).then(({data,error})=>{
      if(cancelled)return;
      if(error||data&&typeof data.is_verified!=='boolean')setVerification({scope,failed:true});
      else setVerification({scope,verified:data?.is_verified===true&&role!=='tutor_pending'});
    })).catch(()=>{if(!cancelled)setVerification({scope,failed:true});});
    return ()=>{cancelled=true;};
  }, [tutorScope,verificationAttempt,user?.id,user?.role]);

  useEffect(() => {
    // The lab owns its focus when an actual catalogue/experiment heading is present.
    if(withinLab && main.current?.querySelector('[data-lab-route-focus]')) return;
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.current?.focus({ preventScroll: true });
  }, [location.pathname,withinLab]);

  useEffect(() => {
    if (!readableTutorChrome || !shell.current) return;
    const root=shell.current;
    const top=root.querySelector('header.fixed');
    const bottom=root.querySelector('nav[aria-label="Main navigation"]');
    const measure=()=>{
      const height=node=>node?.getClientRects().length?Math.ceil(node.getBoundingClientRect().height):0;
      root.style.setProperty('--tutor-header-height',height(top)+'px');
      root.style.setProperty('--tutor-tabs-height',height(bottom)+'px');
    };
    measure();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
    if(top)observer?.observe(top);if(bottom)observer?.observe(bottom);
    window.addEventListener('resize',measure);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure);root.style.removeProperty('--tutor-header-height');root.style.removeProperty('--tutor-tabs-height');};
  }, [readableTutorChrome,loading]);

  if (loading) return <div className="min-h-screen flex items-center justify-center" role="status">Opening your account…</div>;
  if (user && !isAdmin && TUTOR_ROLES.includes(user.role)) {
    if (tutorError) return <main className="mx-auto max-w-lg p-8 text-center space-y-4" role="alert"><p>Could not check tutor verification. Please retry.</p><button className="rounded-lg border px-4 py-3" onClick={retryTutorVerification}>Retry</button><button className="rounded-lg border px-4 py-3" onClick={signOut}>Sign out</button></main>;
    if (tutorVerified === null) return <div className="p-8 text-center" role="status">Checking tutor verification…</div>;
    if (!tutorVerified) return <TutorPendingScreen onRefresh={retryTutorVerification} />;
  }
  const routeContent=<motion.div className="min-w-0" key={withinLab?'/stem-lab':location.pathname} initial={{ opacity: reducedMotion ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.15 }}><Outlet context={{ user, tutorWorkspaceAllowed }} /></motion.div>;
  const professionalScope=withinTutorWorkspace&&canUseTutorProfessional(user)&&tutorVerified===true;
  return <div ref={shell} className={`mobile-app-shell flex min-h-screen min-w-0 flex-col bg-background ${readableTutorChrome?'tutor-readable-chrome':''}`}>
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:p-3 focus:text-primary-foreground">Skip to content</a>
    <div className="hidden lg:block"><Navbar user={user} /></div>
    <div className="lg:hidden"><MobileHeader user={user} tutorWorkspaceAllowed={tutorWorkspaceAllowed} /></div>
    <main id="main-content" ref={main} tabIndex={-1} className="app-main min-w-0 flex-1 outline-none">
      {user?.id && <NotificationInbox userId={user.id} trailingAction={<GuidedTour role={user.role} pathname={location.pathname} />} />}
      {professionalScope?<TutorProfessionalDraftProvider key={user.id+':'+user.role}>{routeContent}</TutorProfessionalDraftProvider>:routeContent}
    </main>
    <nav aria-label="Mobile legal and company information" className="lg:hidden mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 pt-6 text-xs text-muted-foreground">
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to="/terms">Legal documents</Link>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to="/privacy">Privacy policy</Link>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to="/about-tech-guard">About Tech &amp; GUARD</Link>
    </nav>
    <div className="lg:hidden"><MobileAppFooter user={user} /></div>
    <div className="lg:hidden">{readableTutorChrome?<TutorMobileQuickKeys key={user.id+':'+user.role}/>:<MobileBottomTabs user={user} />}</div>
    <div className="hidden lg:block"><Footer /></div>
  </div>;
}

