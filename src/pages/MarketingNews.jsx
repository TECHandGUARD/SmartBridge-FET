import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import { withTimeout } from '@/lib/auth-utils';
import PublicShell from '@/components/marketing/PublicShell';
import ShareLinks from '@/components/marketing/ShareLinks';
import { validSlug } from '@/lib/marketing-integrity';

const GIFT_PAGE = '/festive-2027/index.html';

function FestiveCampaignCard() {
  return (
    <article aria-labelledby="festive-news-title" className="mb-8 overflow-hidden rounded-2xl bg-[#07121f] text-white border border-[#c9a96d] shadow-lg">
      <div className="grid items-center gap-5 p-6 md:grid-cols-[1fr_250px] md:p-8">
        <div className="min-w-0 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#f1cc90]">Campaign · Complimentary digital gift</p>
          <h2 id="festive-news-title" className="text-3xl font-bold leading-tight text-white">Your 2027 starts here.</h2>
          <p className="text-base leading-relaxed text-white">A festive film and printable learning and career starter kit for Grade 10–12 learners, parents and adult prospective tutors.</p>
          <a href={GIFT_PAGE} className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#f1cc90] px-5 py-3 text-center font-semibold text-[#07121f] hover:bg-[#ffdfa9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:w-auto">
            Unwrap your free gift <span aria-hidden="true">&nbsp;→</span>
          </a>
          <p className="text-sm text-[#e5dfd4]">Free digital download. No sign-up or purchase required.</p>
        </div>
        <img src="/festive-2027/gift-visual.svg" alt="" width="520" height="500" className="mx-auto h-auto max-h-56 w-full max-w-64 object-contain" loading="lazy" />
      </div>
    </article>
  );
}

export default function MarketingNews() {
  const { slug } = useParams();
  const [rows, setRows] = useState([]);
  const [state, setState] = useState('Loading news…');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;
    setRows([]);
    setState('Loading news…');
    if (slug && !validSlug(slug)) {
      setState('');
      return;
    }
    let q = supabase.from('marketing_posts')
      .select('id,slug,title,summary,body,kind,event_at,updated_at,published')
      .eq('published', true).order('created_at', { ascending: false }).limit(100);
    if (slug) q = q.eq('slug', slug);
    withTimeout(q).then(({ data, error }) => {
      if (live) {
        const seen = new Set();
        const safe = Array.isArray(data) && data.length <= 100 && data.every(p => p?.id && !seen.has(p.id) && seen.add(p.id) && validSlug(p.slug) && (!slug || p.slug === slug) && typeof p.title === 'string' && p.published === true);
        setRows(error || !safe ? [] : data);
        setState(error || !safe ? 'News could not be loaded. Please try again.' : '');
      }
    }).catch(() => { if (live) setState('News could not be loaded. Please try again.'); });
    return () => { live = false; };
  }, [slug, revision]);

  return (
    <PublicShell hideJoin>
      {!slug && <>
        <p className="learn-eyebrow">THE SMARTBRIDGE COMMUNITY</p>
        <h1 className="text-4xl font-bold mb-8">News, campaigns &amp; events</h1>
        <FestiveCampaignCard />
      </>}
      {state ? (
        <div>
          <p role="status">{!slug && state.startsWith('News could') ? 'More news could not be loaded. Please try again.' : state}</p>
          {state.startsWith('News could') && <button className="learn-button" type="button" onClick={() => setRevision(x => x + 1)}>Retry news</button>}
        </div>
      ) : !rows.length ? (
        <p>{slug ? 'This post is not available.' : 'More news and events will appear here.'}</p>
      ) : (
        <div className={slug ? 'max-w-3xl space-y-6' : 'grid md:grid-cols-2 gap-6'}>
          {rows.map(p => {
            const postPath = '/news/' + p.slug;
            return (
              <article key={p.id} className="border rounded-2xl bg-white p-6 space-y-4 min-w-0">
                <p className="text-sm uppercase">{p.kind}</p>
                {slug ? <h1 className="text-4xl font-bold break-words">{p.title}</h1> : <h2 className="text-2xl font-bold break-words"><Link to={postPath}>{p.title}</Link></h2>}
                <p className="break-words">{p.summary}</p>
                {p.event_at && <p>Event: {new Date(p.event_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' })} (South Africa)</p>}
                {slug ? <div className="whitespace-pre-wrap break-words leading-relaxed">{p.body}</div> : <Link className="underline" to={postPath}>Read more</Link>}
                <ShareLinks title={p.title} path={postPath} />
              </article>
            );
          })}
        </div>
      )}
    </PublicShell>
  );
}
