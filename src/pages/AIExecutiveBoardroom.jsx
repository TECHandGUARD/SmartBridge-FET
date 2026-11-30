import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { Link } from 'react-router-dom';
import ExecutiveTrainingLab from '@/components/admin/ExecutiveTrainingLab';
import ExecutiveTrainingRecords from '@/components/admin/ExecutiveTrainingRecords';
import ExecutivePerformanceBoard from '@/components/admin/ExecutivePerformanceBoard';

const executives = [
  { title: 'CEO', focus: 'Strategy & coordination', status: 'Guidance only' },
  { title: 'COO', focus: 'Tutor onboarding & operations', status: 'Safe preview available' },
  { title: 'CFO', focus: 'Finance & sustainability', status: 'Read-only proposals' },
  { title: 'CMO', focus: 'Marketing & communication', status: 'Guidance only' },
  { title: 'CIO', focus: 'Technology & security', status: 'Guidance only' },
  { title: 'General Manager', focus: 'Service quality', status: 'Guidance only' },
];

export default function AIExecutiveBoardroom() {
  const [report, setReport] = useState(null);
  const [reportError, setReportError] = useState('');
  const [preview, setPreview] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setReportError('Database connection unavailable.');
      return () => { active = false; };
    }
    supabase.functions.invoke('coo-board-report', { body: {} }).then(({ data, error }) => {
      if (!active) return;
      if (error) setReportError('The COO report could not be loaded. Try again or contact technical support.');
      else setReport(data);
    });
    return () => { active = false; };
  }, []);

  const runPreview = async () => {
    if (!supabase || testing) return;
    setTesting(true);
    setReportError('');
    try {
      const { data, error } = await supabase.functions.invoke('coo-board-report', { body: { preview: true } });
      if (error) throw error;
      setPreview(data?.preview || null);
      setReport(data);
    } catch {
      setReportError('The safe profile check could not be completed. No emails were sent.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 md:p-8" aria-label="AI Executive Boardroom">
      <header className="rounded-2xl border bg-card p-5 md:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tech & GUARD · SmartBridge FET</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">AI Executive Board</h1>
            <p className="mt-1 text-sm text-muted-foreground">A simple control centre for admin decisions and executive updates.</p>
          </div>
          <Link to="/admin" className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">Back to admin</Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Board status">
        <article className="rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Tutor reminder emails</p>
          <p className="mt-1 text-lg font-semibold">{report ? (report.email_enabled ? 'Enabled' : 'Paused') : 'Checking…'}</p>
          <p className="mt-1 text-xs text-muted-foreground">Keep paused until all release checks pass.</p>
        </article>
        <article className="rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Daily email limit</p>
          <p className="mt-1 text-lg font-semibold">{report ? `${report.used_today} / ${report.daily_limit}` : '—'}</p>
          <p className="mt-1 text-xs text-muted-foreground">South African local day.</p>
        </article>
        <article className="rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">Latest daily report</p>
          <p className="mt-1 text-lg font-semibold">{report?.daily_reports?.[0]?.report_date || report?.report_date || 'Not available'}</p>
          <p className="mt-1 text-xs text-muted-foreground">Based on recorded system activity.</p>
        </article>
      </section>

      <section className="rounded-xl border bg-card p-5" aria-labelledby="next-admin-action">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your next admin action</p>
        <h2 id="next-admin-action" className="mt-1 text-xl font-semibold">Check tutor profile readiness</h2>
        <p className="mt-1 text-sm text-muted-foreground">Preview identifies eligible tutors and missing profile details. It does not contact tutors, change accounts or send emails.</p>
        <button
          type="button"
          onClick={runPreview}
          disabled={testing || !supabase}
          className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {testing ? 'Checking profiles…' : 'Run safe profile check'}
        </button>
        {reportError && <p role="alert" className="mt-3 text-sm text-destructive">{reportError}</p>}
        {preview && (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" role="status" aria-label="Safe profile check results">
            {[
              ['Checked', preview.checked],
              ['Need attention', preview.eligible],
              ['Complete', preview.complete],
              ['No email consent', preview.no_consent],
              ['Under 48 hours', preview.too_new],
              ['Emails sent', preview.send_count],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{value ?? 0}</p>
              </div>
            ))}
            <p className="col-span-2 text-xs text-muted-foreground sm:col-span-3 lg:col-span-6">Simulation only. No messages were sent.</p>
          </div>
        )}
        <div className="mt-4 rounded-lg bg-muted/50 p-3">
          <p className="text-sm font-medium">After the check</p>
          <p className="mt-1 text-sm text-muted-foreground">The next step is to complete the COO AI and email-delivery tests. Do not switch on automatic emails until the test results are verified.</p>
          <a href="#advanced-board-tools" className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">Open advanced tools</a>
        </div>
      </section>

      <section className="rounded-xl border bg-card p-5" aria-label="Executive portfolios">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Executive teams</h2>
            <p className="mt-1 text-sm text-muted-foreground">See each role’s responsibility and current level of connection.</p>
          </div>
          <span className="text-xs text-muted-foreground">Supervised operation</span>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {executives.map(({ title, focus, status }) => (
            <article key={title} className="rounded-lg border p-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{title}</h3>
                <span className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{status}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{focus}</p>
            </article>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Executive guidance and simulations are not the same as connected, autonomous operating agents. Financial changes remain locked behind founder approval.</p>
      </section>

      <details className="rounded-xl border bg-card p-5" aria-label="Daily COO report">
        <summary className="cursor-pointer list-none font-semibold">
          <span className="flex items-center justify-between gap-3">Daily COO report <span className="text-xs font-normal text-muted-foreground">View activity and delivery history</span></span>
        </summary>
        {report ? (
          <div className="mt-4 space-y-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <p className="rounded-lg border p-3 text-sm">Email sending: <strong>{report.email_enabled ? 'Enabled' : 'Paused'}</strong></p>
              <p className="rounded-lg border p-3 text-sm">Used today: <strong>{report.used_today} / {report.daily_limit}</strong></p>
              <p className="rounded-lg border p-3 text-sm">Report date: <strong>{report.report_date}</strong></p>
            </div>
            <p className="text-sm text-muted-foreground">Last 7 days: {Object.entries(report.last_7_days || {}).map(([state, count]) => `${state}: ${count}`).join(' · ') || 'No activity recorded'}.</p>
            {report.daily_reports?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="border-b"><th className="py-2 pr-3">Date</th><th className="pr-3">Attempts</th><th className="pr-3">Accepted</th><th className="pr-3">Delivered</th><th className="pr-3">Failed</th><th className="pr-3">Bounced</th><th>Suppressed</th></tr></thead>
                  <tbody>{report.daily_reports.map(day => (
                    <tr className="border-b" key={day.report_date}>
                      <td className="py-2 pr-3">{day.report_date}</td><td>{day.attempted}</td><td>{day.accepted}</td><td>{day.delivered}</td><td>{day.failed}</td><td>{day.bounced}</td><td>{day.suppressed}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Provider acceptance is not proof of delivery. Delivery and bounce statuses come from signed provider events.</p>
          </div>
        ) : <p className="mt-3 text-sm text-muted-foreground">{reportError || 'Loading report…'}</p>}
      </details>

      <details id="advanced-board-tools" className="rounded-xl border bg-card p-5" aria-label="Advanced executive board tools">
        <summary className="cursor-pointer list-none font-semibold">
          <span className="flex items-center justify-between gap-3">Advanced board tools <span className="text-xs font-normal text-muted-foreground">Training, records and founder review</span></span>
        </summary>
        <div className="mt-4 space-y-5">
          <ExecutiveTrainingLab runCooPreview={runPreview} testing={testing} preview={preview} />
          <ExecutiveTrainingRecords />
          <ExecutivePerformanceBoard />
        </div>
      </details>
    </main>
  );
}
