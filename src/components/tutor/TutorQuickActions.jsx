import { Link } from 'react-router-dom';
import { useState } from 'react';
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

export default function TutorQuickActions({ showProfessionalTools = false }) {
  const [expanded,setExpanded]=useState(false);
  return (
    <nav aria-label="Tutor workspace sections" className="min-w-0 rounded-2xl border bg-card p-[8px] sm:p-3">
      <button type="button" className="flex xl:hidden min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 font-semibold text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-expanded={expanded} aria-controls="tutor-workspace-menu" onClick={()=>setExpanded(v=>!v)}>All workspace tools<ChevronDown size={19} aria-hidden="true" className={expanded?"rotate-180":""}/></button>
      <div id="tutor-workspace-menu" className={(expanded?"grid":"hidden")+" xl:grid gap-3 md:grid-cols-2 xl:grid-cols-1"}>
        {tutorQuickGroups.filter(group => !group.professional || showProfessionalTools).map(group => (
          <section key={group.title} className="border-t pt-3">
            <h2 className="mb-1 px-2 text-base font-semibold text-muted-foreground">{group.title}</h2>
            <div className="grid grid-cols-1">
              {group.actions.filter(a => isDashboardSectionEnabled('tutor', a.key)).map(a => (
                <Link key={a.key} to={'/tutor-dashboard/' + a.key}
                  className="flex min-h-11 min-w-0 items-center gap-[8px] rounded-lg px-[8px] py-2 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  <a.icon aria-hidden="true" size={17} className="shrink-0" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{a.label}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </nav>
  );
}
