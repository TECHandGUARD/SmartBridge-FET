import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { isNavigationActive } from '@/lib/navigation';
import { isDashboardSectionEnabled } from '@/lib/release-scope';
import { BookOpen, BookOpenCheck, BriefcaseBusiness, GraduationCap, Calendar, ClipboardList, MessageCircle, Star, Upload, Users, Video, Wallet, ChevronDown, Calculator } from 'lucide-react';

export const tutorQuickGroups = [
  { id:'schedule', shortLabel:'Schedule', icon:Calendar, title: 'Schedule & sessions', actions: [
    { key: 'bookings', label: 'Booking Requests', icon: BookOpen },
    { key: 'availability', label: 'Set Availability', icon: Calendar },
    { key: 'sessions', label: 'Live Sessions', icon: Video },
  ] },
  { id:'teaching', shortLabel:'Teaching', icon:BookOpenCheck, title: 'Lesson preparation', actions: [
    { key: 'lesson-studio', label: 'Lesson Studio', icon: ClipboardList },
    { key: 'teaching-toolkit', label: 'Teaching Toolkit', icon: BookOpenCheck },
    { key: 'upload', label: 'Upload Resource', icon: Upload },
  ] },
  { id:'growth', shortLabel:'Growth', icon:GraduationCap, title: 'Professional growth', professional: true, actions: [
    { key: 'edtech-skills', label: 'EdTech Skills Lab', icon: GraduationCap },
    { key: 'career-studio', label: 'Career Studio', icon: BriefcaseBusiness },
    { key: 'business-studio', label: 'Business Studio', icon: Calculator },
  ] },
  { id:'practice', shortLabel:'Practice', icon:Users, title: 'Learners & practice', actions: [
    { key: 'messages', label: 'Messages', icon: MessageCircle },
    { key: 'students', label: 'My Students', icon: Users },
    { key: 'reviews', label: 'My Profile & Reviews', icon: Star },
    { key: 'earnings', label: 'View Earnings', icon: Wallet },
  ] },
];

export const teachingTools = [
  { key: 'lesson-planner', label: 'Lesson Planner' },
  { key: 'stem-simulations', label: 'STEM simulations' },
  { key: 'quiz-builder', label: 'Quiz Builder' },
];

export const tutorPages = [...tutorQuickGroups.flatMap(group => group.actions), ...teachingTools];

// The overview, authenticated home and both mobile menus use the same action groups.
// These links navigate to existing routes only; access remains enforced by each page.
/** @type {Record<string, Array<{key?: string, label:string, path:string, icon: import('lucide-react').LucideIcon}>>} */
const relatedPages = {
  schedule: [{label:'Virtual Meetings',path:'/meetings',icon:Video}],
  teaching: [
    ...teachingTools.map(tool=>({...tool,path:'/tutor-dashboard/'+tool.key,icon:ClipboardList})),
    {label:'Assessment Centre',path:'/assessments',icon:BookOpenCheck},
    {label:'Practice & Assessments',path:'/practice-hub',icon:ClipboardList},
    {label:'Presentation Studio',path:'/presentations',icon:Video},
    {label:'Learning Hub',path:'/learning-hub',icon:BookOpen},
  ],
  practice: [{label:'Communication',path:'/communication',icon:MessageCircle}],
};
export function getTutorWorkspaceGroups(showProfessionalTools=false, includeConnected=true){
 return tutorQuickGroups.filter(group=>!group.professional||showProfessionalTools).map(group=>({
  ...group,
  actions:group.actions.filter(a=>isDashboardSectionEnabled('tutor',a.key)).map(a=>({...a,path:'/tutor-dashboard/'+a.key})),
  related:includeConnected?(relatedPages[group.id]||[]).filter(a=>!a.key||isDashboardSectionEnabled('tutor',a.key)):[]
 })).filter(group=>group.actions.length||group.related.length);
}

export function TutorWorkspaceGroupLinks({group,onNavigate=()=>{},className='',outlined=false}){
 const location=useLocation();
 return <div className={'grid min-w-0 gap-1 '+className}>
  {[...group.actions,...group.related].map(a=>{
   const active=isNavigationActive(location,a.path);
   return <Link key={a.path} to={a.path} onClick={onNavigate} aria-current={active?'page':undefined}
    className={`flex min-h-12 min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-base font-medium leading-relaxed focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${outlined?'border':''} ${active?'bg-primary/10 text-primary font-semibold':'text-foreground hover:bg-muted'}`}>
    <a.icon aria-hidden="true" size={20} className="shrink-0 text-primary" />
    <span className="min-w-0 [overflow-wrap:anywhere]">{a.label}</span>
   </Link>;
  })}
 </div>;
}

export default function TutorQuickActions({ showProfessionalTools = false }) {
  const [expanded,setExpanded]=useState(false);
  return (
    <nav aria-label="Tutor workspace sections" className="min-w-0 rounded-2xl border bg-card p-3 sm:p-4">
      {showProfessionalTools&&!expanded&&isDashboardSectionEnabled('tutor','business-studio')&&<Link to="/tutor-dashboard/business-studio" className="flex xl:hidden mb-2 min-h-12 min-w-0 items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3 py-3 text-base font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Calculator size={20} className="shrink-0" aria-hidden="true"/><span className="min-w-0">Business Studio</span></Link>}
      <button type="button" className="flex xl:hidden min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 py-3 text-base font-semibold text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-expanded={expanded} aria-controls="tutor-workspace-menu" onClick={()=>setExpanded(v=>!v)}>All workspace tools<ChevronDown size={19} aria-hidden="true" className={expanded?"rotate-180":""}/></button>
      <div id="tutor-workspace-menu" className={(expanded?"grid":"hidden")+" xl:grid gap-3 md:grid-cols-2 xl:grid-cols-1"}>
        {getTutorWorkspaceGroups(showProfessionalTools,showProfessionalTools).map(group => (
          <section key={group.title} className="border-t pt-3">
            <h2 className="mb-2 px-3 text-lg font-semibold text-foreground">{group.title}</h2>
            <TutorWorkspaceGroupLinks group={group} />
          </section>
        ))}
      </div>
    </nav>
  );
}
