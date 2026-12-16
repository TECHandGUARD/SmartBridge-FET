import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { portfolioFields, downloadTutorCV } from '@/lib/tutor-career-portfolio';

export default function TutorCareerPortfolio({ initialPortfolio, verifiedSummary, onSave }) {
  const [draft, setDraft] = useState(() => portfolioFields(initialPortfolio || {}));
  const [preview, setPreview] = useState(false);
  const profile = portfolioFields(draft);
  const sections = [profile.name, profile.headline, profile.summary, profile.qualifications, profile.experience, profile.skills.length];
  const completed = sections.filter(Boolean).length;
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  return <section aria-labelledby="portfolio-heading" className="min-w-0 space-y-5 rounded-2xl border bg-card p-5 sm:p-8">
    <header><p className="text-sm font-semibold text-primary">Your professional identity</p>
      <h2 id="portfolio-heading" className="mt-2 font-playfair text-2xl font-bold">Professional portfolio</h2>
      <p className="mt-2 text-sm text-muted-foreground">Build a private record of your skills and experience. Export only when you choose.</p></header>
    <div className="rounded-xl border bg-muted/20 p-4 space-y-2">
      <div className="flex flex-wrap justify-between gap-2 text-sm"><strong>Portfolio completeness</strong><span>{completed} of 6 sections</span></div>
      <progress className="w-full accent-primary" max={6} value={completed} aria-label="Portfolio completeness" />
      <p className="text-xs text-muted-foreground">Completeness reflects entered information, not verified credentials.</p>
    </div>
    <Button type="button" variant="outline" aria-expanded={preview} aria-controls="portfolio-preview" onClick={() => setPreview(!preview)}>{preview ? 'Close preview' : 'Preview professional portfolio'}</Button>
    <div id="portfolio-preview" hidden={!preview} className="rounded-2xl border p-5 space-y-5 break-words">
      <header><h3 className="text-2xl font-semibold">{profile.name || 'Your name'}</h3><p className="text-muted-foreground">{profile.headline}</p></header>
      { [['About',profile.summary],['Education and qualifications',profile.qualifications],['Professional experience',profile.experience],['Skills',profile.skills.join(', ')]].filter(([,value]) => value).map(([label,value]) => <div key={label}><h4 className="font-semibold">{label}</h4><p className="whitespace-pre-wrap text-sm">{value}</p></div>)}
      <p className="text-xs text-muted-foreground">Private preview · Self-reported information</p>
    </div>
    <form className="grid gap-5" onSubmit={async event => {
      event.preventDefault(); if (!onSave || busy) return;
      if (!draft.name.trim()) { setStatus('Please enter your full name.'); return; }
      setBusy(true); setStatus('');
      try { await onSave(portfolioFields(draft)); setStatus('Portfolio saved.'); }
      catch { setStatus('Could not save your portfolio. Your edits remain here; please retry.'); }
      finally { setBusy(false); }
    }}>
      { [['name','Full name',120],['headline','Professional headline',160]].map(([key,label,max]) =>
        <label key={key} className="grid gap-2 text-sm font-medium">{label}
          <input required={key === 'name'} maxLength={max} value={draft[key]} onChange={e => update(key,e.target.value)} className="min-h-11 w-full rounded-lg border bg-background px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
        </label>)}
      <label className="grid gap-2 text-sm font-medium">Professional summary
        <textarea rows={5} maxLength={1500} value={draft.summary} onChange={e => update('summary',e.target.value)} className="w-full rounded-lg border bg-background p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
        <span className="text-xs text-muted-foreground">{draft.summary.length}/1500. Do not include learner names or contact details.</span>
      </label>
      { [['qualifications','Education and qualifications',1500],['experience','Professional experience',2000]].map(([key,label,max]) =>
        <label key={key} className="grid gap-2 text-sm font-medium">{label}
          <textarea rows={4} maxLength={max} value={draft[key]} onChange={e => update(key,e.target.value)} className="w-full rounded-lg border bg-background p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
          <span className="text-xs text-muted-foreground">{draft[key].length}/{max}. Self-reported; exclude learner identities.</span>
        </label>)}
      <label className="grid gap-2 text-sm font-medium">Skills (comma separated)
        <input maxLength={1600} value={draft.skills.join(',')} onChange={e => update('skills',e.target.value.split(','))} className="min-h-11 w-full rounded-lg border bg-background px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
      </label>
      <div className="rounded-xl border bg-muted/30 p-4 text-sm">Your own descriptions are self-reported. Verified tutoring experience is listed separately in your CV.</div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" disabled={busy || !onSave}>{busy ? 'Saving…' : 'Save portfolio'}</Button>
        <Button type="button" variant="outline" disabled={!draft.name.trim()} onClick={() => {
          try { downloadTutorCV(draft, verifiedSummary); setStatus('CV export requested.'); }
          catch { setStatus('CV export failed. Please try again.'); }
        }}>Download PDF CV</Button>
      </div>
      {!onSave && <p className="text-sm text-muted-foreground">Persistent saving is unavailable.</p>}
      <p role="status" className="text-sm">{status}</p>
    </form>
  </section>;
}
