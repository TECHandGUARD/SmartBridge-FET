import { useEffect, useRef, useState } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';

const ROLE = { student: 'student', user: 'student', tutor: 'tutor', sace_tutor: 'tutor', student_tutor: 'tutor', parent: 'parent', admin: 'admin' };
const STEPS = {
 student: [
  { element: '[data-tour="dashboard-heading"]', popover: { title: 'Your learning dashboard', description: 'Your personal study space for Grades 10–12. Your learning tools and progress are organized here.' } },
  { element: '[data-tour="dashboard-navigation"]', popover: { title: 'Explore your tools', description: 'Move between subjects, progress, AI study tools, goals and learning activities.' } },
  { element: 'a[href="/tutors"]', popover: { title: 'Find a tutor', description: 'Browse available tutors and explore support for the subjects you are studying.' } }
 ],
 tutor: [
  { element: '[data-tour="dashboard-heading"]', popover: { title: 'Your tutor workspace', description: 'Your dashboard brings your tutoring activity and professional tools together.' } },
  { element: '[data-tour="dashboard-navigation"]', popover: { title: 'Tutor dashboard sections', description: 'Use the dashboard navigation to access the different areas of your tutoring workspace.' } }
 ],
 parent: [
  { element: '[data-tour="dashboard-heading"]', popover: { title: 'Your parent dashboard', description: 'Your space to stay connected with your child’s learning journey.' } },
  { element: '[data-tour="dashboard-navigation"]', popover: { title: 'Parent tools', description: 'Manage your child link, view progress, explore subjects, find tutors and access messages.' } },
  { element: 'a[href="/tutors"]', popover: { title: 'Find tutor support', description: 'Explore tutors who can support your child with CAPS subjects.' } }
 ],
 admin: [
  { element: '[data-tour="dashboard-heading"]', popover: { title: 'SmartBridge control panel', description: 'Your administration workspace for monitoring and managing the platform.' } },
  { element: '[data-tour="dashboard-stats"]', popover: { title: 'Platform overview', description: 'Review high-level user, subscription, resource, payment and engagement figures.' } },
  { element: '[data-tour="dashboard-navigation"]', popover: { title: 'Administration tools', description: 'Access registrations, marketing, tutor verification, payments, content and system controls.' } }
 ]
};

export default function GuidedTour({ role, pathname }) {
 const [running, setRunning] = useState(false);
 const triggerRef=useRef(null),activeTour=useRef(null);
 const key = ROLE[role];
 const dashboard = /^\/(student-dashboard|tutor-dashboard|parent-dashboard|admin)$/.test(pathname);
 useEffect(() => { setRunning(false); return () => { const tour=activeTour.current; activeTour.current=null; tour?.destroy(); }; }, [pathname]);
 if (!dashboard || !key) return null;
 const start = () => {
  if(activeTour.current)return;
  const steps = (STEPS[key] || []).filter(step => document.querySelector(step.element));
  if (!steps.length) return;
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tour = driver({ showProgress: true, animate: !reduceMotion, smoothScroll: !reduceMotion, allowClose: true, overlayClickBehavior: 'close', popoverClass: 'smartbridge-tour-popover', nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Finish', onDestroyed: () => { if(activeTour.current!==tour)return; activeTour.current=null; setRunning(false); requestAnimationFrame(()=>{const trigger=triggerRef.current;if(trigger?.isConnected){trigger.focus({preventScroll:true});trigger.scrollIntoView({block:'center',behavior:'instant'});}}); } });
  activeTour.current=tour; setRunning(true); tour.setSteps(steps); tour.drive();
 };
 return <button ref={triggerRef} type="button" onClick={start} aria-label={running ? "Tour running" : "Take a tour of SmartBridge"} className="inline-flex min-h-[44px] max-w-full whitespace-normal items-center gap-2 rounded-lg border border-input bg-card px-[12px] py-[8px] text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><span aria-hidden="true">✦</span>{running ? 'Tour running' : 'Take a tour'}</button>;
}
