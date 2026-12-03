import { isDashboardSectionEnabled } from '@/lib/release-scope';
import { BookOpen, BookOpenCheck, Calendar, ClipboardList, LayoutDashboard, MessageCircle, Star, Upload, Users, Video, Wallet } from 'lucide-react';

const groups = [
  { title: 'Schedule & sessions', actions: [
    { key: 'bookings', label: 'Booking Requests', icon: BookOpen },
    { key: 'availability', label: 'Set Availability', icon: Calendar },
    { key: 'sessions', label: 'Live Sessions', icon: Video },
  ] },
  { title: 'Lesson preparation', actions: [
    { key: 'lesson-studio', label: 'Lesson Studio', icon: ClipboardList },
    { key: 'teaching-toolkit', label: 'Teaching Toolkit', icon: BookOpenCheck },
    { key: 'upload', label: 'Upload Resource', icon: Upload },
  ] },
  { title: 'Learners & practice', actions: [
    { key: 'messages', label: 'Messages', icon: MessageCircle },
    { key: 'students', label: 'My Students', icon: Users },
    { key: 'reviews', label: 'My Profile & Reviews', icon: Star },
    { key: 'earnings', label: 'View Earnings', icon: Wallet },
  ] },
];

export default function TutorQuickActions({ onAction, activeSection, stats = {} }) {
  const row = 'flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
  const selected = 'bg-primary/10 text-primary';
  return (
    <nav aria-label="Tutor workspace sections" className="rounded-xl border bg-card p-3">
      <button type="button" aria-pressed={!activeSection} onClick={() => activeSection && onAction(activeSection)}
        className={`${row} w-full ${activeSection ? 'hover:bg-muted' : selected}`}>
        <LayoutDashboard aria-hidden="true" size={18} /> Workspace overview
      </button>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
        {groups.map(group => (
          <section key={group.title} className="border-t pt-3">
            <h2 className="mb-1 px-3 text-xs font-semibold text-muted-foreground">{group.title}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-1">
              {group.actions.filter(a => isDashboardSectionEnabled('tutor', a.key)).map(a => (
                <button type="button" key={a.key} aria-pressed={activeSection === a.key}
                  aria-controls={activeSection === a.key ? 'tutor-workspace-content' : undefined}
                  onClick={() => onAction(a.key)}
                  className={`${row} ${activeSection === a.key ? selected : 'hover:bg-muted'}`}>
                  <a.icon aria-hidden="true" size={17} className="shrink-0" />
                  <span>{a.label}</span>
                  {stats[a.key] > 0 && <span className="ml-auto text-xs">{stats[a.key]}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </nav>
  );
}
