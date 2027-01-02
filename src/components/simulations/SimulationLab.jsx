import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Download, ExternalLink, FlaskConical, ArrowRight, ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {useAuth} from '@/lib/AuthContext';
import {effectiveHubRole} from '@/lib/hub-access';
import { Button } from '@/components/ui/button';
import SmartBridgeCircuitModel from './SmartBridgeCircuitModel';
import SmartBridgeWaveModel from './SmartBridgeWaveModel';
import SmartBridgePopulationModel from './SmartBridgePopulationModel';
import {populationWorksheet} from '@/lib/population-model';
import SmartBridgeDiffusionModel from './SmartBridgeDiffusionModel';
import {diffusionWorksheet} from '@/lib/diffusion-model';
import SmartBridgeQuadraticModel from './SmartBridgeQuadraticModel';
import {quadraticWorksheet} from '@/lib/quadratic-lab';
import SmartBridgeAcidModel from './SmartBridgeAcidModel';
import {waveWorksheet,acidWorksheet} from '@/lib/science-models';
import {circuitWorksheet} from '@/lib/circuit-model';
import ReleaseGate from '@/components/operations/ReleaseGate';
import { STEM_ACTIVITIES, CAPS_PHYSICAL_SCIENCES_URL, CAPS_LIFE_SCIENCES_URL, CAPS_MATHEMATICS_URL, PHET_LICENSE_URL, LAB_LIMITATION, filterStemActivities, buildLabWorksheet, isPilotSimulationUrl } from '@/lib/stem-lab';

function Activity({ activity, classroom, evidence, onEvidenceChange }) {
  const {notes, trials: modelTrials}=evidence;
  const setNotes=notes=>onEvidenceChange({notes});
  const setModelTrials=trials=>onEvidenceChange({trials});
  const modelWorksheet=activity.id==='grade-11-ohms-law'?circuitWorksheet(modelTrials):activity.id==='grade-10-transverse-waves'?waveWorksheet(modelTrials):activity.id==='grade-12-acid-strength'?acidWorksheet(modelTrials):activity.id==='grade-10-diffusion'?diffusionWorksheet(modelTrials):activity.id==='grade-11-population-growth'?populationWorksheet(modelTrials):activity.id==='grade-10-quadratic-graphs'?quadraticWorksheet(modelTrials):'';
  const downloadWorksheet = () => {
    const blob = new Blob([buildLabWorksheet(activity, notes, classroom, modelWorksheet)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activity.id}-worksheet.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <article aria-labelledby="lab-activity-title" className="rounded-xl border bg-card p-3 sm:p-6 w-full min-w-0 max-w-full space-y-4 break-words">
    <div><p className="text-sm text-muted-foreground">Grade {activity.grade} · {activity.minutes} minutes · {activity.subject}</p>
      <h3 id="lab-activity-title" data-lab-route-focus tabIndex={-1} className="text-xl font-bold mt-1 scroll-mt-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{activity.title}</h3>
      <p className="text-sm mt-2">{activity.goal}</p>
      <p className="text-xs text-muted-foreground mt-2">CAPS topic: {activity.topic}{activity.capsPage?' · printed p. '+activity.capsPage:''}</p></div>
    {classroom && <details className="rounded-lg bg-muted px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold min-h-11 content-center">One screen, a whole class</summary><p className="mt-1">Ask learners to predict first. Rotate operator, recorder and reporter roles. Pause to compare explanations; no learner accounts or tutor registration are needed for the class.</p><p className="mt-2">{activity.context}</p></details>}
    {activity.id==='grade-10-quadratic-graphs'&&<SmartBridgeQuadraticModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    {activity.id==='grade-10-transverse-waves'&&<SmartBridgeWaveModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    {activity.id==='grade-11-ohms-law'&&<SmartBridgeCircuitModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    {activity.id==='grade-12-acid-strength'&&<SmartBridgeAcidModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    {activity.id==='grade-10-diffusion'&&<SmartBridgeDiffusionModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    {activity.id==='grade-11-population-growth'&&<SmartBridgePopulationModel trials={modelTrials} onTrialsChange={setModelTrials}/>}
    <details open className="border rounded-lg p-4"><summary className="font-bold cursor-pointer">Investigation guide · predict, investigate, explain</summary><ol className="list-decimal pl-5 mt-3 space-y-3 text-sm">{activity.steps.map(step => <li key={step}>{step}</li>)}</ol></details>
    {activity.url?<div className="rounded-lg border p-4 space-y-3 text-sm">
      <p><strong>Simulation: {activity.simulation}</strong> · PhET Interactive Simulations, University of Colorado Boulder</p>
      <p>No simulation, video or external image loads automatically. Opening PhET uses data and opens another tab. A larger screen may be easier to use; device support varies.</p>
      {isPilotSimulationUrl(activity.url) && <a href={activity.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-2 rounded-lg bg-primary px-3 py-3 text-primary-foreground font-semibold">Open PhET simulation <ExternalLink className="h-4 w-4 shrink-0" /></a>}
      <p>If the simulation will not open, use the paper activity below. Download the worksheet now to keep a text copy; this app itself is not an offline app.</p>
    </div>:<p className="text-sm text-muted-foreground">Original SmartBridge model; no external simulation is required. The downloaded worksheet can be used without network access.</p>}
    <section><h4 className="font-bold">Record your evidence</h4><p className="text-sm mt-2">{activity.record}</p></section>
    <section><h4 className="font-bold">Check your understanding</h4><ol className="list-decimal pl-5 mt-2 space-y-2 text-sm">{activity.questions.map(question => <li key={question}>{question}</li>)}</ol>
      <details className="mt-3 rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-semibold">Show explanation after trying</summary><ol className="list-decimal pl-5 mt-3 space-y-2">{activity.answers.map(answer => <li key={answer}>{answer}</li>)}</ol></details></section>
    <details className="rounded-lg bg-muted p-4"><summary className="font-bold cursor-pointer">Low-data paper activity</summary><p className="text-sm mt-2">{activity.paper}</p></details>
    <label className="block text-sm font-semibold" htmlFor="lab-notes">My notes (this visit only)<textarea id="lab-notes" rows={5} maxLength={10000} value={notes} onChange={event => setNotes(event.target.value)} className="mt-2 block w-full rounded-lg border bg-background p-3 font-normal" placeholder="Write your predictions and observations. Avoid names or personal information." /></label>
    <p className="text-sm text-muted-foreground">Notes and recorded trials stay with this experiment while you visit the lab. Leaving or refreshing the lab clears them. They are not uploaded or saved to your account. Download your worksheet to keep them.</p>
    <Button type="button" variant="outline" disabled={!notes} onClick={()=>setNotes('')} className="min-h-11">Clear notes</Button>
    <Button type="button" onClick={downloadWorksheet} className="gap-2 max-w-full whitespace-normal h-auto py-3"><Download className="h-4 w-4 shrink-0" /> Download text worksheet with my notes</Button>
  </article>;
}
Activity.propTypes = { activity: PropTypes.object.isRequired, classroom: PropTypes.bool.isRequired, evidence: PropTypes.object.isRequired, onEvidenceChange: PropTypes.func.isRequired };

// Original, lightweight illustrations: no remote assets or live models on catalogue cards.
function ExperimentArt({id}) {
 return <svg viewBox="0 0 320 150" aria-hidden="true" className="w-full h-40 bg-primary/5 text-primary">
   <g fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
   {id.includes('waves')?<><path d="M20 75H300" strokeDasharray="5 7" opacity=".4"/><path d="M20 75C43 5 67 5 90 75S137 145 160 75 207 5 230 75 277 145 300 75"/><path d="M90 18H230M90 12V24M230 12V24" opacity=".65"/></>:
   id.includes('ohms')?<><path d="M56 40H128L139 27 151 53 164 27 176 53 188 40H265V112H56V86M56 40V66M38 66H74M45 86H67"/><circle cx="265" cy="76" r="18" fill="white"/><path d="M255 81L265 65 275 81M258 76H272"/></>:
   id.includes('acid')?<><path d="M108 24V116Q108 127 120 127H200Q212 127 212 116V24M98 24H222"/><path d="M109 68H211V116Q211 126 200 126H120Q109 126 109 116Z" fill="#99d8bf" stroke="none"/><path d="M127 44H145M127 58H140M127 83H145M127 101H140"/><circle cx="178" cy="85" r="7" fill="white"/><circle cx="163" cy="111" r="4" fill="white"/></>:
   id.includes('diffusion')?<><rect x="26" y="25" width="130" height="100" rx="12"/><rect x="164" y="25" width="130" height="100" rx="12"/>{Array.from({length:18},(_,i)=><circle key={i} cx={43+(i%5)*23} cy={40+Math.floor(i/5)*23} r="4" fill="currentColor"/>)}{[0,1,2,3,4].map(i=><circle key={i} cx={181+(i%3)*37} cy={45+Math.floor(i/3)*45} r="4" fill="currentColor"/>)}</>:
   id.includes('population')?<><path d="M45 20V125H295M50 50H295" strokeDasharray="4 6"/><path d="M48 118C90 117 105 112 130 92S157 58 190 52 250 50 295 50"/><path d="M48 118C180 114 226 85 270 15" opacity=".55"/></>:
   <><path d="M20 76H300M160 15V135" opacity=".5"/><path d="M65 15Q160 235 255 15"/><circle cx="160" cy="125" r="4" fill="currentColor"/></>}
   </g>
 </svg>;
}
ExperimentArt.propTypes={id:PropTypes.string.isRequired};
function SimulationLabImplementation() {
  const { experimentId }=useParams();
  const {user}=useAuth();
  const canAssign=['tutor','sace_tutor','student_tutor'].includes(effectiveHubRole(user));
  const [grade, setGrade] = useState('all');
  const [subject,setSubject]=useState('all');
  const [query, setQuery] = useState('');
  const [classroom, setClassroom] = useState(false);
  const [evidenceByActivity,setEvidenceByActivity]=useState({});
  const activities = useMemo(() => filterStemActivities(grade, query, STEM_ACTIVITIES,subject), [grade, query,subject]);
  const active = STEM_ACTIVITIES.find(activity => activity.id === experimentId);
  useEffect(()=>{const title=document.querySelector('[data-lab-route-focus]');if(title instanceof HTMLElement){title.focus({preventScroll:true});title.scrollIntoView({block:'start',behavior:'instant'});}},[experimentId]);
  return <div className="w-full min-w-0 max-w-6xl mx-auto p-3 sm:p-6 space-y-5">
    <header className="space-y-2">
     {experimentId ? <Link to="/stem-lab" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"><ArrowLeft size={18}/> All experiments</Link> : <><p className="text-sm font-semibold uppercase tracking-wide text-primary">Science &amp; Mathematics</p><h2 id="lab-catalogue-title" data-lab-route-focus tabIndex={-1} className="flex items-center gap-2 text-3xl font-bold scroll-mt-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><FlaskConical className="shrink-0 text-primary" /> SmartBridge Lab</h2><p className="text-base text-muted-foreground">Explore, predict and discover. Original interactive models for selected Grade 10–12 CAPS topics.</p></>}
     {canAssign&&<Link to={experimentId&&active?'/assessments?lab='+active.id:'/assessments'} className="inline-flex min-h-11 items-center rounded-lg border px-4 py-2 font-semibold text-primary">{experimentId&&active?'Assign this experiment':'Assign an experiment to a learner'}</Link>}
     <label className="flex min-h-11 gap-3 items-center text-base font-semibold"><input type="checkbox" checked={classroom} onChange={event => setClassroom(event.target.checked)} /> Classroom mode (teacher-led)</label>
    </header>
    {experimentId ? (active ? <Activity key={active.id} activity={active} classroom={classroom} evidence={evidenceByActivity[active.id] || {notes:'',trials:[]}} onEvidenceChange={patch=>setEvidenceByActivity(previous=>({...previous,[active.id]:{notes:'',trials:[],...previous[active.id],...patch}}))}/> : <div className="rounded-xl border p-5"><h2 data-lab-route-focus tabIndex={-1} className="font-bold scroll-mt-20">Experiment not found</h2><p>Return to the catalogue to choose an available experiment.</p></div>) : <>
      <div className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,2fr)] gap-3 min-w-0 w-full"><div className="min-w-0"><label className="text-sm font-semibold" htmlFor="lab-grade">Grade</label><select id="lab-grade" aria-label="Grade" value={grade} onChange={event => setGrade(event.target.value)} className="block w-full min-w-0 max-w-full min-h-11 mt-1 rounded-lg border bg-background p-2"><option value="all">All grades</option>{[10, 11, 12].map(value => <option key={value} value={value}>Grade {value}</option>)}</select></div>
      <label className="text-sm font-semibold min-w-0">Subject<select aria-label="Lab subject" value={subject} onChange={e=>setSubject(e.target.value)} className="block w-full min-w-0 max-w-full min-h-11 mt-1 rounded-lg border bg-background p-2"><option value="all">All subjects</option><option>Physical Sciences</option><option>Life Sciences</option><option>Mathematics</option></select></label>
      <label className="text-sm font-semibold min-w-0 col-span-2 md:col-span-1" htmlFor="lab-search">Search topic<input id="lab-search" type="search" value={query} onChange={event => setQuery(event.target.value)} className="block w-full min-w-0 max-w-full min-h-11 mt-1 rounded-lg border bg-background p-2" placeholder="Graphs, waves, cells, circuits…" /></label></div>
      <p role="status" className="text-sm text-muted-foreground">{activities.length} activit{activities.length === 1 ? 'y' : 'ies'} available</p>
      {['Physical Sciences','Mathematics','Life Sciences'].map(wing=>{const group=activities.filter(a=>a.subject===wing);return group.length>0&&<section key={wing} aria-label={wing+' laboratory wing'} className="space-y-3"><div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2"><h3 className="text-xl font-bold">{wing}</h3><span className="text-sm text-muted-foreground">{group.length} experiment{group.length===1?'':'s'}</span></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {group.map(activity=><article key={activity.id} className="overflow-hidden rounded-2xl border bg-card shadow-sm flex flex-col min-w-0"><ExperimentArt id={activity.id}/><div className="p-4 flex flex-col flex-1 gap-3"><p className="text-sm font-semibold text-primary">{activity.subject} · Grade {activity.grade}</p><h3 className="font-bold text-xl">{activity.title}</h3><p className="text-base text-muted-foreground flex-1">{activity.goal}</p><p className="text-sm">{activity.minutes} min · Interactive</p><Link to={'/stem-lab/'+activity.id} aria-label={'Grade '+activity.grade+': '+activity.title} className="inline-flex bg-primary text-primary-foreground rounded-lg min-h-11 px-4 py-3 items-center justify-between gap-2 font-semibold">Open experiment <ArrowRight size={18}/></Link></div></article>)}
      </div></section>})}{!activities.length&&<div className="border rounded-lg p-6"><p>No activities match these filters.</p><Button className="mt-3" variant="outline" onClick={() => { setGrade('all');setSubject('all'); setQuery(''); }}>Clear filters</Button></div>}
      <details className="rounded-xl border p-4 text-base"><summary className="font-semibold cursor-pointer min-h-11 content-center">About SmartBridge Lab</summary><p>Free pilot for selected topics, not the full curriculum. Use one screen for a classroom investigation; no individual learner accounts are needed for the class.</p></details>
    </>}
    <footer className="text-xs text-muted-foreground space-y-3 border-t pt-4"><p>{LAB_LIMITATION}</p><p>Original SmartBridge models and worksheets. External simulation names and content belong to their providers. Linking does not imply DBE or PhET endorsement.</p>
      <div className="flex flex-wrap gap-4"><a className="underline" href={CAPS_PHYSICAL_SCIENCES_URL} target="_blank" rel="noopener noreferrer">DBE Physical Sciences CAPS (PDF)</a><a className="underline" href={CAPS_LIFE_SCIENCES_URL} target="_blank" rel="noopener noreferrer">DBE Life Sciences CAPS (PDF)</a><a className="underline" href={CAPS_MATHEMATICS_URL} target="_blank" rel="noopener noreferrer">DBE Mathematics CAPS (PDF)</a><a className="underline" href={PHET_LICENSE_URL} target="_blank" rel="noopener noreferrer">PhET licensing and attribution</a><a className="underline" href="https://phet.colorado.edu/en/help-center/running-sims" target="_blank" rel="noopener noreferrer">PhET device help</a></div></footer>
  </div>;
}

/** Standalone lab route. Dashboard sections link here rather than embedding the lab. */
export default function SimulationLab() {
  return <ReleaseGate feature="simulations"><SimulationLabImplementation /></ReleaseGate>;
}
