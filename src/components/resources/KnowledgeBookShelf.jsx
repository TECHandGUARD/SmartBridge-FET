import { useCallback, useEffect, useState } from 'react';
import { BookOpen, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabaseClient';
import FileLink from '@/components/operations/FileLink';
import { SUBJECTS } from '@/lib/subjects';

export default function KnowledgeBookShelf({ grade = '', subjectCodes = [] }) {
  const [browseAll,setBrowseAll]=useState(false);
  const hasProfile=Boolean(grade && subjectCodes.length);
  const personal=hasProfile && !browseAll;
  const subjectNames=SUBJECTS.filter(s=>subjectCodes.includes(s.code)).flatMap(s=>s.name.endsWith(' HL')?[s.name,s.name.replace(' HL',' Home Language')]:[s.name]).join('|');
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(async (signal) => {
    setLoading(true);
    setBooks([]);
    setError(false);
    try {
      let query=supabase.from('educational_resources').select('id,title,subject,grade,resource_url').eq('is_active', true);
      if(personal) query=query.in('grade',[grade,'All Grades']).in('subject',[...subjectNames.split('|'),'All Subjects']);
      const { data, error: failure } = await query.order('title').limit(200).abortSignal(signal);
      if (signal.aborted) return;
      if (failure) throw failure;
      setBooks(data || []);
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [personal,grade,subjectNames]);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);
  return <section className="knowledge-books" aria-label="Knowledge-base books">
    <div className="knowledge-books-heading"><BookOpen size={23} aria-hidden="true" /><div><h2>Go deeper with the source books</h2><p>Source books in the knowledge-base catalogue, with their original titles and attribution.</p></div></div>
    {hasProfile&&<button type="button" className="learn-clear" onClick={()=>setBrowseAll(v=>!v)}>{personal?'Browse all source books':'Show my grade and subjects'}</button>}
    {loading ? <p role="status">Loading source books…</p> : error ? <div role="alert"><p>Source books could not be loaded. You can still use the visual guides above.</p><button className="learn-clear" type="button" onClick={() => setRetry(n => n + 1)}><RefreshCw size={15} /> Retry source books</button></div> : books.length ? <details><summary>Browse {books.length} {personal?'matching ':''}source {books.length === 1 ? 'book' : 'books'}</summary><div className="knowledge-books-grid">{books.map(book => <article key={book.id}><span>{book.grade} · {book.subject}</span><h3>{book.title}</h3>{book.resource_url && <FileLink reference={book.resource_url}>Open source book</FileLink>}</article>)}</div></details> : <p>{personal?'No source books match your grade and subjects yet. You can browse all books or use official DBE references.':'No source books are currently available.'}</p>}
    <p className="knowledge-books-note">AI explanations can retrieve indexed text passages; uploading a book does not guarantee every page is indexed. Check the sources and page references in each answer. <Link to="/student-dashboard?section=ai">Open premium AI study tools →</Link></p>
  </section>;
}
