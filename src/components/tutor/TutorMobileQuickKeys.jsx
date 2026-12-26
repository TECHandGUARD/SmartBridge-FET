import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, LayoutDashboard } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from '@/components/ui/sheet';
import { tutorQuickGroups, teachingTools } from './TutorQuickActions';
import { isDashboardSectionEnabled } from '@/lib/release-scope';

// Existing Tutor Hub quick-key groups remain the source of truth. No new grants.
const connectedPages={
 schedule:[{label:'Virtual Meetings',path:'/meetings'}],
 teaching:[{label:'Assessment Centre',path:'/assessments'},{label:'Practice & Assessments',path:'/practice-hub'},{label:'Presentation Studio',path:'/presentations'},{label:'Learning Hub',path:'/learning-hub'}],
 practice:[{label:'Communication',path:'/communication'}],
};

export default function TutorMobileQuickKeys(){
 const location=useLocation();
 const [openGroup,setOpenGroup]=useState('');
 useEffect(()=>setOpenGroup(''),[location.pathname,location.search]);
 const section=location.pathname.split('/')[2]||'';
 const groups=tutorQuickGroups.map(group=>({...group,actions:group.actions.filter(a=>isDashboardSectionEnabled('tutor',a.key))})).filter(group=>group.actions.length);
 return <nav aria-label="Main navigation" className="tutor-mobile-quick-keys fixed inset-x-0 bottom-0 z-40 border-t bg-card shadow-[0_-4px_16px_rgba(0,0,0,0.06)]" style={{paddingBottom:'env(safe-area-inset-bottom)'}}>
  <div className="grid min-h-16 gap-px" style={{gridTemplateColumns:`repeat(${groups.length},minmax(0,1fr))`}}>
   {groups.map(group=>{
    const Icon=group.icon;
    const active=group.actions.some(a=>a.key===section)||(group.id==='teaching'&&teachingTools.some(a=>a.key===section));
    return <Sheet key={group.id} open={openGroup===group.id} onOpenChange={open=>setOpenGroup(open?group.id:'')}>
     <SheetTrigger asChild>
      <button type="button" aria-label={(group.title.toLowerCase().includes(group.shortLabel.toLowerCase())?group.title:group.shortLabel+' — '+group.title)+(active?' (current section)':'')} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${active?'bg-primary/10 font-bold text-primary':'font-semibold text-muted-foreground'}`}>
       <Icon size={21} className="shrink-0" aria-hidden="true"/>
       <span className="max-w-full text-[0.6875rem] whitespace-normal [overflow-wrap:anywhere] leading-tight">{group.shortLabel}</span>
      </button>
     </SheetTrigger>
     <SheetContent side="bottom" className="tutor-quick-key-panel mx-auto block max-h-[min(88dvh,720px)] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-3xl p-0">
      <SheetHeader className="shrink-0 px-5 pb-4 pt-6 pr-16 text-left border-b">
       <p className="text-sm uppercase tracking-wide font-semibold text-primary">Tutor Hub quick keys</p>
       <SheetTitle className="text-2xl font-playfair">{group.title}</SheetTitle>
       <SheetDescription className="text-base leading-relaxed">Choose a workspace tool or return to your hub.</SheetDescription>
      </SheetHeader>
      <div className="min-w-0 p-4 space-y-3" style={{paddingBottom:'calc(1rem + env(safe-area-inset-bottom))'}}>
       <Link to="/tutor-dashboard" onClick={()=>setOpenGroup('')} className="min-h-12 flex items-center gap-3 rounded-xl border bg-muted/30 px-3 py-2 font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><LayoutDashboard size={20} className="shrink-0" aria-hidden="true"/>Tutor Hub overview</Link>
       {group.actions.map(a=><Link key={a.key} to={'/tutor-dashboard/'+a.key} onClick={()=>setOpenGroup('')} aria-current={a.key===section?'page':undefined} className={`flex min-h-12 min-w-0 items-center gap-3 rounded-xl border px-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${a.key===section?'border-primary bg-primary/5 text-primary font-semibold':'bg-card text-foreground font-medium'}`}>
        <a.icon size={20} className="shrink-0 text-primary" aria-hidden="true"/><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{a.label}</span><ArrowUpRight size={16} className="shrink-0" aria-hidden="true"/>
       </Link>)}
       {connectedPages[group.id]?.length>0&&<div className="border-t pt-3 space-y-2"><h3 className="font-semibold text-muted-foreground">Related workspaces</h3>{connectedPages[group.id].map(item=><Link key={item.path} to={item.path} onClick={()=>setOpenGroup('')} className="flex min-h-12 items-center gap-2 rounded-xl border bg-card px-3 py-2 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><span className="flex-1 min-w-0">{item.label}</span><ArrowUpRight size={16} className="shrink-0" aria-hidden="true"/></Link>)}</div>}
      </div>
     </SheetContent>
    </Sheet>;
   })}
  </div>
 </nav>;
}
