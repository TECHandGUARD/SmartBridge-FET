import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';
import { safePublicUrl } from '@/lib/marketing';
import { SUBJECTS } from '@/lib/subjects';
import { filterPublicTutors } from '@/lib/public-tutor-filters';
import PublicShell from '@/components/marketing/PublicShell';
import ShareLinks from '@/components/marketing/ShareLinks';

const control = 'block w-full min-h-11 rounded-xl border border-border bg-background px-3 py-2 mt-1';

export default function PublicTutors() {
  const { tutorId } = useParams();
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('');
  const [subject, setSubject] = useState('');
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setRows([]);
    withTimeout(supabase.rpc('public_tutors', { p_id: tutorId || null })).then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setStatus('error');
        return;
      }
      setRows(data || []);
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [tutorId, attempt]);

  const filtered = tutorId ? rows : filterPublicTutors(rows, { query, grade, subject });
  const hasFilters = Boolean(query.trim() || grade || subject);
  const clear = () => { setQuery(''); setGrade(''); setSubject(''); };

  return (
    <PublicShell>
      <div className="max-w-3xl mb-8">
        <p className="learn-eyebrow">EXPLORE BEFORE YOU JOIN</p>
        <h1 className="text-4xl font-bold mb-3">{tutorId ? 'Meet your tutor' : 'Find a tutor'}</h1>
        <p>Compare approved tutors by subject, grade and standard rate. Sign in to check availability and the price for your chosen lesson.</p>
      </div>
      {!tutorId && (
        <div className="rounded-2xl border border-border bg-card p-4 mb-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label>Search by name or subject
              <input className={control} value={query} onChange={event => setQuery(event.target.value)} />
            </label>
            <div>
              <label htmlFor="public-tutor-subject">Subject</label>
              <select id="public-tutor-subject" className={control} value={subject} onChange={event => setSubject(event.target.value)}>
                <option value="">All subjects</option>
                {SUBJECTS.map(({ name }) => <option key={name}>{name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="public-tutor-grade">Grade</label>
              <select id="public-tutor-grade" className={control} value={grade} onChange={event => setGrade(event.target.value)}>
                <option value="">All grades</option>
                {[10, 11, 12].map(value => <option key={value} value={value}>Grade {value}</option>)}
              </select>
            </div>
          </div>
          {hasFilters && <button type="button" onClick={clear} className="min-h-11 text-sm underline">Clear filters</button>}
        </div>
      )}
      {status === 'loading' ? <p role="status">Loading tutors…</p> : status === 'error' ? (
        <div role="alert">
          <p>Tutors could not be loaded.</p>
          <button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-11 underline">Try again</button>
        </div>
      ) : !filtered.length ? (
        <div className="rounded-2xl border border-border p-5">
          <p role="status" className="font-semibold">
            {tutorId ? 'This tutor profile is not available.' : hasFilters ? 'No matching tutor profiles are available.' : 'No public tutor profiles are available yet.'}
          </p>
          <p className="mt-2 text-sm">
            {tutorId ? 'Browse other approved tutors.' : hasFilters ? 'Try widening your filters. If there’s no match for your subject and grade, you can keep practising with a study guide.' : 'You can still practise with the public study guides.'}
          </p>
          <Link className="inline-flex items-center min-h-11 underline" to={tutorId ? '/find-tutors' : '/learn'}>{tutorId ? 'Browse tutors' : 'Browse study guides'}</Link>
        </div>
      ) : (
        <>
          {!tutorId && <p className="mb-3 text-sm" role="status">{filtered.length} {filtered.length === 1 ? 'tutor' : 'tutors'} found</p>}
          <div className="grid md:grid-cols-2 gap-6">
            {filtered.map(tutor => (
              <article className="bg-card border border-border rounded-2xl p-6 space-y-4 min-w-0" key={tutor.id}>
                {safePublicUrl(tutor.avatar_url) && <img className="w-20 h-20 object-cover rounded-full" alt="" src={safePublicUrl(tutor.avatar_url)} loading="lazy" referrerPolicy="no-referrer" />}
                <p className="text-sm">Approved tutor</p>
                <h2 className="text-2xl font-bold break-words">{tutor.full_name}</h2>
                <p className="whitespace-pre-wrap break-words">{tutor.bio}</p>
                <p>{(tutor.subjects || []).join(' · ')}</p>
                <p>{(tutor.grades || []).join(' · ')}</p>
                {tutor.hourly_rate != null && <p><span className="font-semibold">Standard rate:</span> R{Number(tutor.hourly_rate).toFixed(2)} per hour</p>}
                {tutor.offers_free_intro && <p>Offers a free introductory session</p>}
                <Link className="learn-button" to="/tutors">Sign in to contact or book</Link>
                {!tutorId && <Link className="flex min-h-11 items-center underline" to={'/find-tutors/' + tutor.id}>Open profile</Link>}
                <ShareLinks path={'/find-tutors/' + tutor.id} title={'Meet ' + tutor.full_name + ' on SmartBridge FET'} />
              </article>
            ))}
          </div>
        </>
      )}
    </PublicShell>
  );
}
