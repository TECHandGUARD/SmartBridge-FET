import { useState } from 'react';
import { BookOpen, ExternalLink, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SUBJECTS } from '@/lib/subjects';
import { readStudyProfile } from '@/components/student/LearnerStudyProfile';
import { Button } from '@/components/ui/button';
import documents from '@/data/dbe-curriculum-references.json';

const PORTALS = {
 caps:'https://www.education.gov.za/Curriculum/NCSGradesR12/CAPSFET/tabid/570/Default.aspx',
 atp:'https://www.education.gov.za/Curriculum/NationalCurriculumStatementsGradesR-12/2023ATPsFET.aspx',
 circular:'https://www.education.gov.za/Portals/0/Documents/curriculum%20docs/2027%20ATPs/S19%20OF%202026.pdf'
};
export default function OfficialCurriculumLibrary({ user }) {
 const profile=readStudyProfile(user?.user_metadata?.learner_study_profile);
 const hasProfile=Boolean(profile.grade && profile.subjects.length);
 const [selection,setSelection]=useState(null);
 const [gradeSelection,setGradeSelection]=useState(null);
 const [search,setSearch]=useState('');
 // Derive defaults from the authenticated learner, never from other accounts.
 const subject=selection ?? (hasProfile?'mine':'all');
 const grade=gradeSelection ?? (hasProfile?profile.grade.replace('Grade ',''):'all');
 const matches=documents.filter(d=>(subject==='all'||(subject==='mine'?profile.subjects.includes(d.code):d.code===subject)) && (grade==='all'||d.grades.includes(Number(grade))) && (d.subject+' '+d.label).toLowerCase().includes(search.trim().toLowerCase()));
 const selectedSubjects=SUBJECTS.filter(s=>matches.some(d=>d.code===s.code));
 function reset(){setSelection('all');setGradeSelection('all');setSearch('');}
 return <section aria-labelledby="dbe-resource-heading" className="mb-8 space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
   <div className="flex gap-3 items-start"><BookOpen className="h-6 w-6 shrink-0 text-primary" aria-hidden="true"/><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Department of Basic Education · official sources</p><h2 id="dbe-resource-heading" className="font-playfair text-2xl font-bold">CAPS & annual teaching plans</h2><p className="mt-1 text-sm text-muted-foreground">Find the official policy and teaching plan for your subjects and grade. Files open directly from DBE rather than using SmartBridge storage. These are curriculum references, not complete study lessons. All 60 PDFs have been individually verified as official source files; this does not mean they have been uploaded or indexed by SmartBridge AI.</p></div></div>
   <div className="grid gap-3 sm:grid-cols-3">
     <label className="text-sm font-medium">Curriculum subject<select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3" value={subject} onChange={e=>setSelection(e.target.value)}>
       {hasProfile&&<option value="mine">My subjects</option>}<option value="all">All supported subjects</option>{SUBJECTS.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}
     </select></label>
     <label className="text-sm font-medium">Curriculum grade<select className="mt-1 min-h-11 w-full rounded-md border bg-background px-3" value={grade} onChange={e=>setGradeSelection(e.target.value)}><option value="all">All FET grades</option>{[10,11,12].map(g=><option key={g} value={g}>Grade {g}</option>)}</select></label>
     <label className="text-sm font-medium">Search curriculum references<input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3" value={search} onChange={e=>setSearch(e.target.value)} placeholder="e.g. Mathematics"/></label>
   </div>
   <div className="flex flex-wrap items-center gap-2"><p className="text-sm text-muted-foreground" role="status">{matches.length} references across {selectedSubjects.length} subjects</p>{hasProfile&&<Button size="sm" variant="outline" onClick={()=>{setSelection('mine');setGradeSelection(profile.grade.replace('Grade ',''));setSearch('');}}>My grade and subjects</Button>}<Button size="sm" variant="ghost" onClick={reset}>Show all curriculum references</Button></div>
   {selectedSubjects.length ? <div className="grid gap-3 md:grid-cols-2">{selectedSubjects.map(s=><article key={s.code} className="min-w-0 rounded-xl border p-4">
     <h3 className="font-semibold break-words">{s.name}</h3>
     <div className="mt-3 space-y-2">{matches.filter(d=>d.code===s.code).map(d=><a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"><FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true"/><span className="flex-1 break-words">{d.label}<span className="block text-xs text-muted-foreground">{d.pages} PDF pages · verified {d.verified_on}</span></span><ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true"/><span className="sr-only"> (opens DBE in a new tab)</span></a>)}</div>
     <Link className="mt-3 inline-block text-sm font-medium underline" to={'/learn?subject='+s.code+(grade==='all'?'':'&grade='+grade)+'#collection'}>Explore SmartBridge topic guides</Link>
   </article>)}</div>:<p role="status" className="rounded-lg bg-muted p-4 text-sm">No references match. Change the filters or open the official DBE catalogues below.</p>}
   <aside className="rounded-xl bg-muted/50 p-4 text-sm space-y-2"><p><strong>Check the current teaching plan.</strong> DBE Circular S19 of 2026 retains the existing annual teaching plans for 2027 with amendments. The 60 individual PDF files, page counts and source links were verified on 24 December 2026; your school may have additional applicable guidance. These links are not evidence that the AI knowledge base has indexed the documents.</p>
   <p><strong>2027 Physical Sciences Grade 11:</strong> Ohm’s law is reinforced in Term 2, week 1, and pH calculation moved to Term 3. The proposed 2026 revised History CAPS is not listed as an effective replacement.</p><div className="flex flex-wrap gap-x-4 gap-y-2">{[[PORTALS.caps,'All DBE CAPS documents and amendments'],[PORTALS.atp,'DBE annual teaching plans'],[PORTALS.circular,'2027 curriculum circular']].map(([href,label])=><a key={href} href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">{label}</a>)}</div></aside>
 </section>;
}
