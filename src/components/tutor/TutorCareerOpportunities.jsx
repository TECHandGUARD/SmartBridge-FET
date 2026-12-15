import { activeCareerOpportunities } from '@/lib/tutor-career-portfolio';
export default function TutorCareerOpportunities({ rows, loading, error }) {
  if (loading) return <p role="status">Loading career opportunities…</p>;
  if (error || !Array.isArray(rows)) return <p role="alert">Career opportunities are temporarily unavailable.</p>;
  const opportunities = activeCareerOpportunities(rows);
  return <section aria-labelledby="career-opportunities-heading" className="space-y-5">
    <header><h2 id="career-opportunities-heading" className="font-playfair text-2xl font-bold">Career opportunities</h2>
      <p className="mt-2 text-sm text-muted-foreground">Explore published opportunities and apply directly through the original provider.</p></header>
    {!opportunities.length ? <p className="rounded-xl border bg-card p-5 text-muted-foreground">No current opportunities are available.</p> :
      <div className="grid gap-4 md:grid-cols-2">{opportunities.map(item =>
        <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-5">
          <p className="break-words text-sm font-medium text-primary">{item.organisation}</p>
          <h3 className="break-words text-lg font-semibold">{item.title}</h3>
          <p className="break-words text-sm text-muted-foreground">{item.description}</p>
          <p className="text-sm">Closes: {new Date(item.expires_at).toLocaleDateString('en-ZA', { timeZone: 'Africa/Johannesburg' })}</p>
          <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex min-h-11 items-center font-semibold text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">View original opportunity (new tab)</a>
        </article>)}</div>}
  </section>;
}
