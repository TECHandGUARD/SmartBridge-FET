import { useEffect, useRef, useState } from 'react';
import { BookOpen, BriefcaseBusiness, CheckCircle2, Download, ExternalLink, GraduationCap, ShieldCheck, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TutorCareerActionPlan from './TutorCareerActionPlan';
import TutorSkillsPracticePathway from './TutorSkillsPracticePathway';
import { Link, useLocation } from 'react-router-dom';
import { SKILL_MODULES, PROFILE_PLATFORMS, CAREER_STAGES, normalizeProfileLink, buildTutorPortfolio, exportDraft, importDraft, blankProfessionalDraft, MINI_LESSON_FIELDS, MINI_LESSON_EXAMPLE, buildMiniLesson } from '@/lib/tutor-professional';

const field='w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
function download(content, filename, type) {
 const url=URL.createObjectURL(new Blob([content],{type}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.hidden=true;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function DraftControls({draft,setDraft,headingId=undefined}) {
 const [status,setStatus]=useState('');const importSequence=useRef(0);
 useEffect(()=>()=>{importSequence.current+=1;},[]);
 const read=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;const seq=++importSequence.current;
  try{if(file.size>16000)throw Error('Draft file is too large.');const restored=importDraft(await file.text());if(seq!==importSequence.current)return;setDraft(restored);setStatus('Private draft restored. Review details before sharing.');}catch(error){if(seq===importSequence.current)setStatus(error.message||'This draft could not be restored.');}
 };
 return <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-3" aria-label="Private draft controls">
  <h2 id={headingId} tabIndex={headingId?-1:undefined} className="font-semibold scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Your private work</h2>
  <p className="text-sm text-muted-foreground">Profile and mini-lesson draft work stays in this authenticated workspace while it is open. It is not saved to your account or published. Download a private restoration file to resume this profile and mini-lesson draft later. The session checklist, practice pathway and 30-day plan are separate, temporary tools and are not included. Only restore your own file on a trusted device. It can include all your entered profile information, even links not selected for a portfolio, so keep this file private; downloaded copies can remain on the device.</p>
  <div className="flex flex-wrap gap-2">
   <Button variant="outline" onClick={()=>{download(exportDraft(draft),'SmartBridge-Professional-Draft.json','application/json');setStatus('Private draft downloaded. Keep it secure.');}}><Download size={16} className="mr-2" aria-hidden="true"/>Save profile and lesson draft</Button>
   <label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border px-3 text-sm font-medium focus-within:outline focus-within:outline-2 focus-within:outline-primary">Restore profile and lesson draft<input className="sr-only" aria-label="Restore profile and lesson draft" type="file" accept=".json,application/json" onChange={read}/></label>
   <Button variant="ghost" onClick={()=>{importSequence.current+=1;setDraft(blankProfessionalDraft());setStatus('Profile and mini-lesson draft cleared. Session checklist, practice pathway and action plan are unchanged. Previously downloaded files remain on your device.');}}>Clear profile and lesson draft</Button>
  </div>
  {status&&<p role="status" className="text-sm">{status}</p>}
 </section>;
}
function SourceLink({href,children}) {return <a className="font-semibold underline underline-offset-4" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink className="inline ml-1" size={14} aria-hidden="true"/></a>;}
function MiniLessonEvidence({draft,setDraft}) {
 const [reviewedSample,setReviewedSample]=useState(null);const [status,setStatus]=useState('');
 const lesson=draft.miniLesson||{}, sample=buildMiniLesson(lesson);
 const reviewed=!!sample&&reviewedSample===sample;
 const exportScope=useRef(null);
 exportScope.current={sample,reviewed};
 useEffect(()=>()=>{exportScope.current=null;},[]);
 useEffect(()=>{setReviewedSample(null);},[draft.miniLesson]);
 const change=(key,value)=>{setReviewedSample(null);setDraft(d=>({...d,attested:false,includeMiniLesson:false,miniLesson:{...d.miniLesson,[key]:value}}));};
 const samplePdf=async()=>{
  if(!reviewed||!sample)return;
  try{
   const {jsPDF}=await import('jspdf');
   if(exportScope.current?.sample!==sample||!exportScope.current?.reviewed)return;
   const doc=new jsPDF({unit:'mm',format:'a4'});
   doc.setProperties({title:'SmartBridge FET — Fictional mini-lesson sample',subject:'Self-authored practice artifact'});
   const page=()=>{doc.setFillColor(5,90,65);doc.rect(0,0,210,7,'F');doc.setTextColor(5,90,65);doc.setFontSize(11);doc.text('SMARTBRIDGE FET | PROFESSIONAL PORTFOLIO',16,17);doc.setTextColor(30,42,38);};
   page();let y=27;doc.setFontSize(17);doc.text('Fictional Grade 10 mini-lesson',16,y);y+=8;doc.setFontSize(9);doc.text('Self-authored practice sample. Not a verified teaching record.',16,y);y+=10;
   for(const f of MINI_LESSON_FIELDS){
    doc.setFontSize(10);doc.setFont('helvetica','bold');const lines=doc.splitTextToSize(String(lesson[f.key]||'').trim().slice(0,f.max),178);
    if(y+12+lines.length*5>283){doc.addPage();page();y=28;}
    doc.text(f.label,16,y);y+=6;doc.setFont('helvetica','normal');doc.text(lines,16,y);y+=lines.length*5+7;
   }
   doc.save('SmartBridge-Mini-Lesson-Sample.pdf');setStatus('Sample PDF downloaded.');
  }catch{if(exportScope.current)setStatus('PDF export is unavailable. Download the editable text sample instead.');}
 };
 return <section className="rounded-xl border border-primary/30 p-4 space-y-3" aria-label="Editable fictional mini-lesson evidence">
  <h3 className="font-semibold">Create a recruiter-ready work sample</h3><p className="text-sm text-muted-foreground">Practise with a fictional Grade 10 algebra example. Make the sample your own; describe your teaching decisions without names, real marks, images or confidential records.</p>
  <Button variant="outline" type="button" onClick={()=>{setDraft(d=>({...d,miniLesson:{...MINI_LESSON_EXAMPLE},includeMiniLesson:false,attested:false}));setReviewedSample(null);}}>Load fictional example</Button>
  <div className="grid gap-3 sm:grid-cols-2">{MINI_LESSON_FIELDS.map(f=><div key={f.key}><label className="block text-sm font-medium" htmlFor={'mini-lesson-'+f.key}>{f.label}</label><textarea id={'mini-lesson-'+f.key} className={field+' mt-1 min-h-24'} maxLength={f.max} value={lesson[f.key]||''} onChange={e=>change(f.key,e.target.value)}/></div>)}</div>
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-primary" disabled={!sample} checked={reviewed&&!!sample} onChange={e=>setReviewedSample(e.target.checked?sample:null)}/>This is my original or fictional example. I have checked that it contains no confidential or learner information.</label>
  <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!sample||!reviewed} onClick={()=>{download(sample,'SmartBridge-Mini-Lesson-Sample.txt','text/plain;charset=utf-8');setStatus('Editable text sample downloaded.');}}>Download editable example</Button><Button variant="outline" disabled={!sample||!reviewed} onClick={samplePdf}>Download sample PDF</Button></div>
  {status&&<p role="status" className="text-sm">{status}</p>}<p className="text-xs text-muted-foreground">Optional: select the sample in Career Studio for your portfolio. It does not establish teaching practice credit, SACE points or independent verification.</p>
 </section>;
}
export function TutorSkillsLab({draft,setDraft,practice,setPractice}) {
 const completed=SKILL_MODULES.filter(m=>draft.completed[m.id]===true&&draft.responses[m.id]===m.answer).length;
 const [selected,setSelected]=useState(null);const activityHeading=useRef(null),activityFocus=useRef(false);
 useEffect(()=>{if(activityFocus.current){activityFocus.current=false;activityHeading.current?.focus();}},[selected]);
 const module=SKILL_MODULES.find(m=>m.id===selected);
 const answer=(id,value)=>setDraft(d=>({...d,attested:false,responses:{...d.responses,[id]:value},completed:{...d.completed,[id]:false}}));
 const toggle=(id,checked)=>setDraft(d=>({...d,attested:false,completed:{...d.completed,[id]:checked}}));
 return <div className="min-w-0 space-y-5">
  <section className="rounded-2xl bg-emerald-950 text-white p-5 sm:p-7">
   <p className="text-emerald-100 text-sm font-semibold">PROFESSIONAL DEVELOPMENT</p>
   <h2 className="font-playfair text-2xl sm:text-3xl font-bold mt-2">Build skills you can demonstrate</h2>
   <p className="text-emerald-50 mt-2 max-w-3xl text-sm sm:text-base">Hands-on practice across digital teaching, accessibility, assessment, AI literacy and professional leadership. Start with your current level and build evidence from original or fictional work.</p>
   <a href="#edtech-practice-pathway" className="inline-flex min-h-11 items-center rounded-lg bg-white text-emerald-950 px-4 py-2 font-semibold text-sm mt-4">Open practical pathway</a>
   <div className="mt-5 max-w-md"><label htmlFor="skills-progress" className="text-sm">{completed} of {SKILL_MODULES.length} self-assessed activities complete</label><progress id="skills-progress" value={completed} max={SKILL_MODULES.length} className="block w-full h-3 mt-2 accent-emerald-300"/></div>
  </section>
  <div className="rounded-xl border bg-card p-4 text-sm space-y-2">
   <p><ShieldCheck size={18} className="inline mr-2 text-primary" aria-hidden="true"/>These are SmartBridge practice activities, not accredited qualifications, verified competence or SACE CPTD points. Never include real learner information or completed confidential forms.</p>
   <p>Development references: <SourceLink href="https://www.education.gov.za/DigitalLearningFrameworkJuly18.aspx">DBE Digital Learning Framework</SourceLink>, <SourceLink href="https://www.unesco.org/en/digital-competencies-skills/ict-cft">UNESCO ICT CFT</SourceLink> and <SourceLink href="https://joint-research-centre.ec.europa.eu/scientific-activities/key-competences-lifelong-learning/digcompedu_en">DigCompEdu</SourceLink>. Explore <SourceLink href="https://www.education.gov.za/Programmes/OnlineTeacherDevelopmentPlatform.aspx">official teacher-development opportunities</SourceLink>.</p>
  </div>
  <section className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="EdTech practice modules">
   {SKILL_MODULES.map(m=><button type="button" key={m.id} onClick={()=>{if(selected!==m.id){activityFocus.current=true;setSelected(m.id);}else activityHeading.current?.focus();}} aria-pressed={selected===m.id} className={'rounded-xl border p-4 text-left bg-card hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary '+(selected===m.id?'ring-2 ring-primary':'')}>
    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground"><span>{m.area} · {m.level}</span>{draft.completed[m.id]===true&&draft.responses[m.id]===m.answer?<CheckCircle2 className="text-primary shrink-0" aria-label="Self-assessed complete" size={19}/>:<BookOpen size={19} className="shrink-0" aria-hidden="true"/>}</div>
    <h3 className="mt-2 font-semibold text-lg">{m.title}</h3><p className="text-sm text-muted-foreground mt-1">{m.time} practice</p>
   </button>)}
  </section>
  {module&&<section className="rounded-2xl border bg-card p-4 sm:p-6 space-y-4" aria-label={module.title+' activity'}>
    <h2 ref={activityHeading} tabIndex={-1} className="scroll-mt-24 font-playfair text-xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{module.title}</h2>
    <div><h3 className="font-semibold">Practical challenge</h3><p className="text-sm mt-1">{module.task}</p></div>
    <div><h3 className="font-semibold">Evidence to prepare</h3><p className="text-sm mt-1">{module.evidence}</p></div>
    <fieldset className="space-y-2"><legend className="font-semibold mb-2">Knowledge check: {module.question}</legend>
     {module.options.map((option,i)=><label key={option} className="flex items-start gap-3 rounded-lg border p-3 cursor-pointer"><input className="mt-1 accent-primary" type="radio" name={'knowledge-'+module.id} checked={draft.responses[module.id]===i} onChange={()=>answer(module.id,i)}/><span className="text-sm">{option}</span></label>)}
    </fieldset>
    {draft.responses[module.id]!==undefined&&<p role="status" className="rounded-lg bg-muted p-3 text-sm">{draft.responses[module.id]===module.answer?'Correct. ':'Not yet. Try again. '}{module.feedback}</p>}
    <label className={'flex items-start gap-3 text-sm '+(draft.responses[module.id]!==module.answer?'text-muted-foreground':'')}><input type="checkbox" className="mt-1 accent-primary" disabled={draft.responses[module.id]!==module.answer} checked={draft.responses[module.id]===module.answer&&draft.completed[module.id]===true} onChange={e=>toggle(module.id,e.target.checked)}/>I completed the practical challenge and checked my evidence. Record as self-assessed practice.</label>
    {module.id==='curriculum-design'&&<MiniLessonEvidence draft={draft} setDraft={setDraft}/>}
    <p className="text-xs text-muted-foreground">Use fictional or anonymised work. No evidence uploads or third-party verification in this workspace.</p>
  </section>}
  <TutorSkillsPracticePathway practice={practice} setPractice={setPractice}/>
  <div className="flex flex-wrap gap-2"><Button asChild><Link to="/tutor-dashboard/career-studio"><BriefcaseBusiness size={16} className="mr-2" aria-hidden="true"/>Build a career portfolio</Link></Button><Button asChild variant="outline"><Link to="/tutor-dashboard/lesson-studio">Open Lesson Studio</Link></Button><Button asChild variant="outline"><Link to="/presentations">Presentation Studio</Link></Button></div>
  <DraftControls draft={draft} setDraft={setDraft}/>
 </div>;
}
export function TutorCareerStudio({draft,setDraft,actionPlan,setActionPlan}) {
 const [status,setStatus]=useState('');
 const location=useLocation();
 const anchorTo=id=>({pathname:location.pathname,search:location.search,hash:'#'+id});
 const repeatAnchor=(event,id)=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||location.hash!=='#'+id)return;const node=document.getElementById(id);if(node){event.preventDefault();node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:'instant'});}};
 const set=(name,value)=>setDraft(d=>({...d,[name]:value,attested:false}));
 const setLink=(id,value)=>setDraft(d=>({...d,links:{...d.links,[id]:value},includeLinks:{...d.includeLinks,[id]:false},attested:false}));
 const choose=(id,checked)=>setDraft(d=>({...d,includeLinks:{...d.includeLinks,[id]:checked},attested:false}));
 const result=buildTutorPortfolio(draft);
 const copy=async (value,label)=>{try{await navigator.clipboard.writeText(value);setStatus(label+' copied. Review it before posting.');}catch{setStatus('Copy unavailable in this browser. Select the text below or download the portfolio.');}};
 return <div className="space-y-5 min-w-0">
  <section className="rounded-2xl bg-emerald-950 text-white p-5 sm:p-7">
   <p className="text-sm text-emerald-100 font-semibold">CAREER DEVELOPMENT</p><h2 className="font-playfair text-2xl sm:text-3xl font-bold mt-2">Your next professional chapter</h2><p className="mt-2 text-emerald-50 max-w-3xl">Prepare a profile, portfolio and introduction for adult recruiters, schools and professional networks. You decide what to disclose and where to share it.</p><Link to={anchorTo('professional-action-plan')} onClick={e=>repeatAnchor(e,'professional-action-plan')} className="inline-flex min-h-11 items-center rounded-lg bg-white text-emerald-950 px-4 py-2 font-semibold text-sm mt-4">Open your 30-day growth plan</Link>
  </section>
  <nav aria-label="Career Studio sections" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
   {[['career-profile','Profile'],['career-network','Optional links'],['career-review','Review & export'],['professional-action-plan','30-day plan'],['career-opportunities','Opportunities'],['career-private-drafts','Private drafts']].map(([id,label])=><Link key={id} to={anchorTo(id)} className="flex min-h-11 min-w-0 items-center rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-primary [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={e=>repeatAnchor(e,id)}>{label}</Link>)}
  </nav>
  <section className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
   <h2 id="career-profile" tabIndex={-1} className="font-playfair text-xl font-bold scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><GraduationCap size={22} className="inline mr-2 text-primary" aria-hidden="true"/>Professional profile</h2>
   <p className="text-sm text-muted-foreground">Enter only information you would choose to share professionally. Do not enter learner information, identity numbers, private references, personal addresses or credentials. Do not claim qualifications you have not earned.</p>
   <div className="grid sm:grid-cols-2 gap-4">
    <label className="text-sm font-medium">Professional display name<input className={field+' mt-1'} value={draft.name} maxLength={120} onChange={e=>set('name',e.target.value)} autoComplete="off"/></label>
    <label className="text-sm font-medium">Career stage<select className={field+' mt-1'} value={draft.stage} onChange={e=>set('stage',e.target.value)}><option value="">Choose an accurate stage</option>{CAREER_STAGES.map(s=><option key={s}>{s}</option>)}</select></label>
    <label className="text-sm font-medium">Teaching subjects / specialisation<input className={field+' mt-1'} value={draft.subjects} maxLength={120} onChange={e=>set('subjects',e.target.value)} autoComplete="off"/></label>
    <label className="text-sm font-medium">Professional focus (optional)<input className={field+' mt-1'} value={draft.focus} maxLength={120} onChange={e=>set('focus',e.target.value)} placeholder="e.g. Inclusive digital learning" autoComplete="off"/></label>
   </div>
   <label className="block text-sm font-medium">Professional introduction or experience (optional)<textarea className={field+' mt-1 min-h-28'} maxLength={600} value={draft.experience} onChange={e=>set('experience',e.target.value)} placeholder="Describe your own teaching strengths, practical experience and professional goals."/></label>
   {buildMiniLesson(draft.miniLesson)&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-primary" checked={draft.includeMiniLesson===true} onChange={e=>set('includeMiniLesson',e.target.checked)}/>Include my fictional mini-lesson work sample in my portfolio</label>}
   <p className="text-sm">Your self-assessed practice: <strong>{SKILL_MODULES.filter(m=>draft.completed[m.id]===true&&draft.responses[m.id]===m.answer).length} areas</strong>. <Link to="/tutor-dashboard/edtech-skills" className="underline text-primary">Continue practising</Link>.</p>
  </section>
  <section className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
   <h2 id="career-network" tabIndex={-1} className="font-playfair text-xl font-bold scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Your professional network</h2>
   <p className="text-sm text-muted-foreground">Add only your own public professional profile links. They stay in this private draft and are never placed in the learner directory or automatically sent to any external service. No sign-in integration, scraping, or automatic posting.</p>
   <div className="grid gap-4 sm:grid-cols-2">
    {PROFILE_PLATFORMS.map(p=>{const valid=normalizeProfileLink(p.id,draft.links[p.id]);return <div className="min-w-0 rounded-lg border p-3 space-y-2" key={p.id}><label className="block font-medium text-sm">{p.label}<input className={field+' mt-1'} type="url" value={draft.links[p.id]||''} maxLength={400} placeholder={p.hint} onChange={e=>setLink(p.id,e.target.value)} autoComplete="off" /></label>
     {draft.links[p.id]&&!valid&&<p className="text-sm text-destructive" role="status">Enter a supported public profile HTTPS link with no tracking or sign-in details.</p>}
     {valid&&<><p className="text-xs break-all">{valid}</p><label className="flex gap-2 items-start text-sm"><input type="checkbox" className="mt-1 accent-primary" checked={draft.includeLinks[p.id]===true} onChange={e=>choose(p.id,e.target.checked)}/>Include this link in my exported portfolio</label><SourceLink href={valid}>Open my profile</SourceLink></>}
    </div>;})}
   </div>
   <p className="text-sm"><SourceLink href="https://www.linkedin.com/help/linkedin/answer/a522735/find-your-linkedin-public-profile-url">Find your LinkedIn public URL</SourceLink> · <SourceLink href="https://za.indeed.com/legal/privacyfaq">Understand Indeed profile visibility</SourceLink>. On each service, review your own privacy settings before sharing. Indeed profile visibility is controlled on Indeed, not by SmartBridge.</p>
  </section>
  <section className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
   <h2 id="career-review" tabIndex={-1} className="font-playfair text-xl font-bold scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Review and export career material</h2>
   <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 accent-primary" checked={draft.attested===true} onChange={e=>setDraft(d=>({...d,attested:e.target.checked}))}/>I am 18 or older, my claims are accurate, the links are mine, and I have excluded confidential or learner information. I understand I decide where to share this.</label>
   {!result?<p className="text-sm text-muted-foreground">Complete your name, career stage and teaching subjects, then confirm your sharing review.</p>:<>
    <div className="rounded-lg bg-muted p-3"><h3 className="font-semibold">Profile headline</h3><p className="break-words">{result.headline}</p><Button variant="outline" className="mt-3" onClick={()=>copy(result.headline,'Headline')}><Copy size={16} className="mr-2" aria-hidden="true"/>Copy headline</Button></div>
    <div className="rounded-lg bg-muted p-3"><h3 className="font-semibold">Career introduction</h3><p className="break-words mt-1">{result.post}</p><Button variant="outline" className="mt-3" onClick={()=>copy(result.post,'Introduction')}><Copy size={16} className="mr-2" aria-hidden="true"/>Copy introduction</Button></div>
    <div className="rounded-lg border p-3"><h3 className="font-semibold">Portfolio preview</h3><pre className="font-sans text-sm whitespace-pre-wrap break-words mt-2">{result.summary}</pre></div>
    <div className="flex flex-wrap gap-2"><Button onClick={()=>{download(result.summary,'SmartBridge-Career-Portfolio.txt','text/plain;charset=utf-8');setStatus('Portfolio downloaded. Review it before sharing.');}}><Download size={16} className="mr-2" aria-hidden="true"/>Download portfolio</Button><Button variant="outline" onClick={()=>copy(result.summary,'Portfolio')}><Copy size={16} className="mr-2" aria-hidden="true"/>Copy portfolio</Button></div>
   </>}
   {status&&<p role="status" className="text-sm">{status}</p>}
   <p className="text-xs text-muted-foreground">Self-authored professional materials, not independently verified credentials, accredited training or a job placement guarantee. No automatic external action is taken. Downloaded files and clipboard contents can remain on this device.</p>
  </section>
  <TutorCareerActionPlan plan={actionPlan} setPlan={setActionPlan}/>
  <section className="rounded-xl border bg-card p-4 sm:p-6 space-y-3" aria-label="Trusted career destinations">
   <h2 id="career-opportunities" tabIndex={-1} className="font-playfair text-xl font-bold scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Find suitable opportunities</h2>
   <p className="text-sm text-muted-foreground">Explore official educator recruitment and professional job sites. Check eligibility and deadlines directly; SmartBridge does not apply on your behalf or guarantee a vacancy.</p>
   <div className="grid gap-3 sm:grid-cols-2">
    <div className="rounded-lg border p-3"><SourceLink href="https://www.education.gov.za/Informationfor/Teachers/UnemployedEducators.aspx">DBE Qualified Educators Recruitment Database</SourceLink><p className="text-sm mt-1">For appropriately qualified educators seeking public-school employment.</p></div>
    <div className="rounded-lg border p-3"><SourceLink href="https://www.westerncape.gov.za/education/vacancies">WCED vacancies and e-recruitment</SourceLink><p className="text-sm mt-1">Read the official vacancy requirements and complete the employer's own application fields.</p></div>
    <div className="rounded-lg border p-3"><SourceLink href="https://www.education.gov.za/Vacancies.aspx">DBE vacancies</SourceLink><p className="text-sm mt-1">Check applicable national education opportunities.</p></div>
    <div className="rounded-lg border p-3"><SourceLink href="https://za.indeed.com/Teaching-jobs-in-south-Africa">Indeed South Africa teaching jobs</SourceLink><p className="text-sm mt-1">Search independently; verify the employer and requirements before applying.</p></div>
   </div>
   <p className="text-xs text-muted-foreground">Be alert to recruitment scams. The <SourceLink href="https://www.westerncape.gov.za/education/article/wced-warns-public-about-fake-examination-assistant-and-teaching-vacancy-advertisements">WCED warns against fake vacancies</SourceLink> and does not charge for job applications, interviews or appointments.</p>
  </section>
  <DraftControls draft={draft} setDraft={setDraft} headingId="career-private-drafts"/>
 </div>;
}
