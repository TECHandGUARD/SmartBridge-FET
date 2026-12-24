import React, {useEffect,useState,useRef} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import {optionalCount} from '@/lib/executive-integrity';
import { Link } from 'react-router-dom';
import ExecutiveTrainingLab from '@/components/admin/ExecutiveTrainingLab';
import ExecutiveTrainingRecords from '@/components/admin/ExecutiveTrainingRecords';
import ExecutivePerformanceBoard from '@/components/admin/ExecutivePerformanceBoard';

const executives = [
  ['CEO','Strategy & coordination','Prioritize growth, reconcile executive recommendations and escalate founder decisions.'],
  ['COO','Tutor onboarding & operations','Review profile readiness, availability, bookings and onboarding follow-ups.'],
  ['CFO','Finance & sustainability','Prepare read-only financial analysis and proposals. Every financial modification requires explicit approval from the founder; the CEO cannot approve on the founder’s behalf.'],
  ['CMO','Marketing & communication','Manage approved welcome journeys, campaigns and communication preferences.'],
  ['CIO','Technology & security','Review system reliability, technical incidents and security findings.'],
  ['General Manager','Service quality','Coordinate support requests, user feedback and unresolved service issues.'],
];
export default function AIExecutiveBoardroom(){const {user}=useAuth();return user?.id&&(user.role==='admin'||user.is_super_admin)?<ExecutiveBoardWorkspace key={user.id} userId={user.id}/>:null;}
function ExecutiveBoardWorkspace({userId}){
  const [report,setReport]=useState(null);
  const [reportError,setReportError]=useState('');
  const [preview,setPreview]=useState(null);
  const [testing,setTesting]=useState(false);
  const lock=useRef(false),mounted=useRef(true);
  const load=async(dry=false)=>{if(lock.current)return;lock.current=true;setTesting(true);setReportError('');setReport(null);setPreview(null);
    try{const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==userId)throw Error('Administrator account changed');
      const {data,error}=await supabase.functions.invoke('coo-board-report',{body:dry?{preview:true}:{}});
      if(error||data?.executive!=='COO'||typeof data?.email_enabled!=='boolean'||optionalCount(data.daily_limit)==='Not verified'||optionalCount(data.used_today)==='Not verified'||dry&&(data.preview?.mode!=='simulation'||data.preview?.send_count!==0))throw Error('Report unverified');
      if(mounted.current){setReport(data);setPreview(dry?data.preview:null);}
    }catch{if(mounted.current)setReportError('COO report or preview could not be verified. Refresh before relying on counts.');}
    finally{lock.current=false;if(mounted.current)setTesting(false);}
  };
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const runPreview=()=>load(true);
  return <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8" aria-label="AI Executive Boardroom">
    <header className="rounded-2xl border bg-card p-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Tech & GUARD / SmartBridge FET</p>
      <h1 className="mt-2 text-3xl font-bold">AI Executive Boardroom</h1>
      <p className="mt-2 text-muted-foreground">Supervised AI boardroom · Six-role simulations · Founder review and performance scorecards · No autonomous financial actions</p>
    </header>
    <section className="rounded-xl border p-5 space-y-2" role="status" aria-label="AI provider readiness">
      <h2 className="font-semibold">Executive AI provider readiness is not independently verified</h2>
      <p className="text-sm">You can review and prepare the six executive roles without a provider test. Only run synthetic scenarios after the founder has approved the configured provider and its usage allowance. Do not paste API keys or real learner, tutor, financial or confidential information into the website or chat.</p>
      <p className="text-xs text-muted-foreground">Configuration and review records do not activate autonomous actions or payment approval.</p>
    </section>
    <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Executive portfolios">
      {executives.map(([title,department,description])=><article key={title} className="rounded-xl border bg-card p-5">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="mt-1 font-medium">{department}</p>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <p className="mt-4 text-xs font-medium">Configuration preview · Not connected</p>
      </article>)}
    </section>
    <section className="rounded-xl border border-amber-400/50 bg-amber-50 p-5 text-amber-950 dark:bg-amber-950/20 dark:text-amber-100" aria-label="Founder financial approval policy">
      <h2 className="text-xl font-semibold">CFO — founder approval required</h2>
      <p className="mt-2 text-sm">The CFO may analyse, calculate and propose changes. It must report the requested change, current and proposed values, financial impact, risks and rollback plan directly to the founder before anything is committed. No approval means no changes. CEO approval is not a substitute.</p>
      <p className="mt-2 text-xs font-semibold">Financial execution is locked until a server-side founder-approval workflow is built, tested and verified. This notice is a governance requirement, not proof that the approval backend exists.</p>
    </section>
    <ExecutiveTrainingLab runCooPreview={runPreview} testing={testing} preview={preview}/>
    <ExecutiveTrainingRecords/>
    <ExecutivePerformanceBoard/>
    <section className="rounded-xl border bg-card p-5" aria-label="COO activity reporting">
      <h2 className="text-xl font-semibold">COO — daily accountability</h2><button type="button" className="mt-2 rounded border px-3 py-2 text-sm" disabled={testing} onClick={()=>load(false)}>Refresh operations report</button><p className="text-xs text-muted-foreground">The current legacy preview is bounded to up to 500 tutor accounts and 500 profile records independently; it is not a complete or independently reconciled eligibility report.</p>
      <div className="mt-3 rounded-xl border p-4">
        <h3 className="font-semibold">Test the COO now</h3>
        <p className="mt-1 text-sm text-muted-foreground">Run a safe simulation against current tutor profiles. It checks eligibility and email preferences without sending email or changing accounts.</p>
        <button type="button" onClick={runPreview} disabled={testing} className="mt-3 rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{testing?'Running test…':'Run safe COO test'}</button>
        {preview && <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3" role="status">
          <p>Checked: <strong>{optionalCount(preview.checked)}</strong></p>
          <p>Eligible: <strong>{optionalCount(preview.eligible)}</strong></p>
          <p>No permission: <strong>{optionalCount(preview.no_consent)}</strong></p>
          <p>Too new: <strong>{optionalCount(preview.too_new)}</strong></p>
          <p>Profiles complete: <strong>{optionalCount(preview.complete)}</strong></p>
          <p>Emails sent: <strong>{optionalCount(preview.send_count)}</strong></p>
          <p className="sm:col-span-3 text-muted-foreground">Simulation only. No messages were sent.</p>
        </div>}
      </div>
      {report ? <div className="mt-3 grid gap-3 sm:grid-cols-3"><p>Sending: <strong>{report.email_enabled ? 'Enabled' : 'Disabled'}</strong></p><p>Today: <strong>{optionalCount(report.used_today)} / {optionalCount(report.daily_limit)}</strong></p><p>Report day: <strong>{report.report_date}</strong></p><p className="sm:col-span-3 text-sm">Last 7 days: {Object.entries(report.last_7_days || {}).map(([status,count])=>`${status}: ${count}`).join(' · ') || 'No activity recorded'}</p></div> : <p className="mt-3 text-sm text-muted-foreground">{reportError || (testing?'Checking protected COO activity report…':'Refresh to verify the protected COO report.')}</p>}
      {report?.daily_reports?.length > 0 && <div className="mt-4 overflow-x-auto">
        <h3 className="font-semibold mb-2">Recorded daily executive reports</h3>
        <table className="w-full text-sm text-left"><thead><tr className="border-b"><th className="py-2 pr-4">Date (SAST)</th><th className="pr-4">Attempts</th><th className="pr-4">Accepted</th><th className="pr-4">Delivered</th><th className="pr-4">Failed</th><th className="pr-4">Bounced</th><th>Suppressed</th></tr></thead>
        <tbody>{report.daily_reports.map(day=><tr className="border-b" key={day.report_date}><td className="py-2 pr-4">{day.report_date}</td><td>{day.attempted}</td><td>{day.accepted}</td><td>{day.delivered}</td><td>{day.failed}</td><td>{day.bounced}</td><td>{day.suppressed}</td></tr>)}</tbody></table>
      </div>}
      <p className="mt-2 text-xs text-muted-foreground">Provider accepted is not the same as delivered. Sending remains subject to server-side permission rules.</p>
    </section>
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">Account review workflow</h2>
      <p className="mt-2 text-sm">Existing accounts: baseline review. Incoming accounts: automated follow-up checks after 48 hours. The COO only sends when the server-side switch is enabled and the tutor has opted into profile reminder emails.</p>
      <p className="mt-3 text-sm">Email attempts are limited to 25 per South African day, with a 72-hour cooldown, signed delivery webhooks and recorded outcomes. Other executive portfolios remain in configuration preview.</p>
      <Link to="/admin" className="mt-4 inline-block underline">Return to admin dashboard</Link>
    </section>
  </main>;
}
