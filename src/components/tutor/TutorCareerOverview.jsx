import { useState } from 'react';
import { careerSummary, careerShareText } from '@/lib/tutor-career';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// Presentation only. Mount after server-side tutor authorization and data integration.
export default function TutorCareerOverview({ records, loading, error, onRetry }) {
  const [copyStatus, setCopyStatus] = useState('');
  if (loading) return <p role="status" className="p-6 text-muted-foreground">Loading your career record…</p>;
  if (error || !Array.isArray(records)) return <div role="alert" className="rounded-xl border p-6">
    <p>Your career record is currently unavailable.</p>
    {onRetry && <Button onClick={onRetry} variant="outline" className="mt-3">Try again</Button>}
  </div>;
  const summary = careerSummary(records);
  const share = careerShareText(summary);
  return <section aria-label="Career development" className="space-y-6 min-w-0">
    <header className="rounded-2xl border bg-card p-5 sm:p-8">
      <p className="text-sm font-semibold text-primary">Professional development</p>
      <h2 className="mt-2 font-playfair text-2xl font-bold sm:text-3xl">Build your teaching career</h2>
      <p className="mt-2 max-w-2xl text-muted-foreground">Earn an income. Grow professionally. Build your future.</p>
    </header>
    <div className="grid gap-4 sm:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-sm">Verified sessions</CardTitle></CardHeader>
        <CardContent className="text-3xl font-semibold tabular-nums">{summary.sessions}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Verified tutoring time</CardTitle></CardHeader>
        <CardContent className="text-3xl font-semibold tabular-nums">{Math.floor(summary.minutes / 60)}h {summary.minutes % 60}m</CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle>Share your progress</CardTitle></CardHeader><CardContent className="space-y-4">
      {share ? <>
        <label htmlFor="career-share-preview" className="block text-sm font-medium">Review your LinkedIn-ready achievement</label>
        <textarea id="career-share-preview" readOnly value={share} rows={5} className="w-full rounded-lg border bg-background p-3 text-sm" />
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(share); setCopyStatus('Copied. You can review and paste it into LinkedIn.'); }
          catch { setCopyStatus('Copy unavailable. Select and copy the text manually.'); }
        }}>Copy achievement</Button>
        <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p>
      </> : <p className="text-muted-foreground">Your first verified tutoring session will unlock an achievement to share.</p>}
      <p className="text-xs text-muted-foreground">Nothing is posted automatically. Learner identities are not included.</p>
    </CardContent></Card>
  </section>;
}
