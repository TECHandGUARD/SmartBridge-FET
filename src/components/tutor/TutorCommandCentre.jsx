import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, ClipboardList, GraduationCap, Layers3, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { SKILL_MODULES } from '@/lib/tutor-professional';
import { isDashboardSectionEnabled } from '@/lib/release-scope';

const destinations=[
 {key:'sessions',title:'Teach your next lesson',body:'Review scheduled sessions and join when eligible.',eyebrow:'TEACH',Icon:CalendarDays},
 {key:'lesson-studio',title:'Prepare and deliver',body:'Build an original, structured lesson and classroom resources.',eyebrow:'CREATE',Icon:ClipboardList},
 {key:'business-studio',title:'Plan your practice',body:'Open Business Studio to compare Basic and Tutor Pro, then model your time, costs and hypothetical income.',eyebrow:'GROW',Icon:Wallet,professional:true},
 {key:'career-studio',title:'Build your career',body:'Develop a private professional portfolio for adult recruiters.',eyebrow:'ADVANCE',Icon:GraduationCap,professional:true},
];
export function TutorCommandHeader({firstName,actions,children=null}){
 return <header data-tour="dashboard-heading" className="relative isolate overflow-hidden mb-5 rounded-3xl bg-[#102f2d] px-4 py-4 text-white shadow-lg sm:px-8 sm:py-8">
  <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-2/5 opacity-40 [background:radial-gradient(ellipse_at_top_right,#31b69b_0%,transparent_68%)]"/>
  <div className="relative flex flex-col gap-3 sm:gap-5 lg:flex-row lg:items-start lg:justify-between">
   <div className="min-w-0"><div className="flex items-center gap-2 font-semibold text-sm uppercase tracking-[0.09em] text-emerald-200"><Layers3 size={17} aria-hidden="true"/>SmartBridge FET · Tutor workspace</div>
    <h1 className="font-playfair mt-2 text-3xl sm:mt-3 sm:text-4xl font-bold leading-tight break-words">Welcome back, {firstName}.</h1>
    <p className="mt-2 sm:mt-3 max-w-2xl text-base tutor-body-copy leading-relaxed text-emerald-50">Teach with confidence. Build your practice. Develop the digital skills that shape your next professional chapter.</p>
   </div>
   <div className="relative flex min-w-0 max-w-full flex-wrap gap-2 [&>*]:max-w-full [&>*]:whitespace-normal [&>*]:break-words">{actions}</div>
  </div>
  {children&&<div className="relative mt-3 sm:mt-5 border-t border-emerald-100/25 pt-2 sm:pt-3 text-emerald-100">{children}</div>}
 </header>;
}
export function TutorCommandCentre({professionalAllowed,draft}){
 const modules=SKILL_MODULES.filter(m=>draft?.completed?.[m.id]===true&&draft?.responses?.[m.id]===m.answer).length;
 const visible=destinations.filter(d=>(!d.professional||professionalAllowed)&&isDashboardSectionEnabled('tutor',d.key));
 return <section id="tutor-work-priorities" tabIndex={-1} aria-label="Tutor work priorities" className="mb-6 scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
   <div><p className="text-sm uppercase tracking-[0.09em] font-semibold text-primary">Your professional command centre</p><h2 className="font-playfair text-2xl font-bold mt-1">What will you work on today?</h2></div>
   {professionalAllowed&&<span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><ShieldCheck size={16} aria-hidden="true"/>Private career work</span>}
  </div>
  <div className="grid min-w-0 gap-4 md:grid-cols-2">
   {visible.map(({key,title,body,eyebrow,Icon})=><Link to={'/tutor-dashboard/'+key} key={key} className="tutor-priority-card group relative min-w-0 rounded-2xl border bg-card p-4 sm:p-6 transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
    <div className="flex min-w-0 flex-wrap gap-3 items-start sm:flex-nowrap">
     <div className="w-10 h-10 flex items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0"><Icon size={21} aria-hidden="true"/></div>
     <div className="min-w-0 flex-1"><p className="text-sm tracking-wide font-semibold text-muted-foreground">{eyebrow}</p><h3 className="font-semibold text-xl leading-snug">{title}</h3><p className="mt-2 text-base tutor-body-copy leading-relaxed text-muted-foreground">{body}</p></div>
     <ArrowUpRight size={18} className="text-muted-foreground group-hover:text-primary shrink-0" aria-hidden="true"/>
    </div>
    <span className="block pt-3 text-base font-semibold text-primary">Open workspace <span aria-hidden="true">→</span></span>
   </Link>)}
  </div>
  {professionalAllowed&&<div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
   <div className="min-w-0"><h3 className="font-semibold flex gap-2 items-center"><Sparkles size={18} className="shrink-0 text-primary" aria-hidden="true"/>Your learning journey</h3><p className="mt-1 text-sm text-foreground">{modules} of {SKILL_MODULES.length} self-assessed activities complete in this private session. Build evidence as you learn; save your draft to return later.</p><progress aria-label="Private EdTech practice progress" max={SKILL_MODULES.length} value={modules} className="mt-2 w-full max-w-xs h-2 accent-primary"/></div>
   <Link to="/tutor-dashboard/edtech-skills" className="inline-flex min-h-11 items-center self-start sm:self-center rounded-lg border bg-card px-4 py-2 text-sm font-semibold text-primary whitespace-normal">Continue EdTech Skills Lab <span className="ml-2" aria-hidden="true">→</span></Link>
  </div>}
 </section>;
}
