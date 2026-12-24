import {useCallback,useEffect,useState} from 'react';
import {BookOpen,RefreshCw} from 'lucide-react';
import {Link} from 'react-router-dom';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/lib/AuthContext';
import usePremiumAccess from '@/hooks/usePremiumAccess';
import FileLink from '@/components/operations/FileLink';
import {SUBJECTS} from '@/lib/subjects';
const LIMIT=200;
export default function KnowledgeBookShelf({grade='',subjectCodes=[],access=null}){
 const {user}=useAuth();return user?.id?<Shelf key={user.id+':'+user.role+':'+grade+':'+subjectCodes.join('|')} user={user} grade={grade} subjectCodes={subjectCodes} providedAccess={access}/>:null;
}
function Shelf({user,grade,subjectCodes,providedAccess}){
 const [browseAll,setBrowseAll]=useState(false);
 const localAccess=usePremiumAccess(providedAccess?null:user),access=providedAccess||localAccess;
 const paid=access.isPremium&&!access.isOnTrial&&!access.loading&&!access.error;
 const hasProfile=Boolean(['Grade 10','Grade 11','Grade 12'].includes(grade)&&subjectCodes.length&&user.role==='student'),personal=hasProfile&&!browseAll;
 const subjectNames=SUBJECTS.filter(s=>subjectCodes.includes(s.code)).flatMap(s=>s.name.endsWith(' HL')?[s.name,s.name.replace(' HL',' Home Language')]:[s.name]).join('|');
 const [books,setBooks]=useState([]),[state,setState]=useState('loading'),[capped,setCapped]=useState(false),[retry,setRetry]=useState(0);
 const load=useCallback(async signal=>{
  setState('loading');setBooks([]);setCapped(false);
  try{
   let q=supabase.from('educational_resources').select('id,title,subject,grade,resource_url,is_active,is_premium').eq('is_active',true);
   if(personal)q=q.in('grade',[grade,'All Grades']).in('subject',[...subjectNames.split('|'),'All Subjects']);
   const {data,error}=await q.order('title').order('id').limit(LIMIT+1).abortSignal(signal).retry(false);
   if(signal.aborted)return;
   if(error||!Array.isArray(data)||data.length>LIMIT+1||data.some(b=>!b?.id||typeof b.title!=='string'||typeof b.subject!=='string'||typeof b.grade!=='string'||b.is_active!==true||typeof b.is_premium!=='boolean'||(b.resource_url!=null&&typeof b.resource_url!=='string')||(personal&&(![grade,'All Grades'].includes(b.grade)||![...subjectNames.split('|'),'All Subjects'].includes(b.subject))))||new Set(data.map(b=>b.id)).size!==data.length)throw Error('Source catalogue unavailable');
   setBooks(data.slice(0,LIMIT));setCapped(data.length>LIMIT);setState('ready');
  }catch{if(!signal.aborted)setState('error');}
 },[personal,grade,subjectNames]);
 useEffect(()=>{const c=new AbortController();const timer=setTimeout(()=>{c.abort();setState('error');},15000);void load(c.signal).finally(()=>clearTimeout(timer));return()=>{clearTimeout(timer);c.abort();};},[load,retry]);
 const toggle=()=>{setBooks([]);setState('loading');setBrowseAll(v=>!v);};
 return <section className="knowledge-books" aria-label="Knowledge-base books"><div className="knowledge-books-heading"><BookOpen size={23} aria-hidden="true"/><div><h2>Go deeper with the source books</h2><p>Catalogue records retain original titles and attribution. Listing a book does not establish that its pages are indexed or that an AI answer is grounded in it.</p></div></div>
 {hasProfile&&<button type="button" className="learn-clear" onClick={toggle}>{personal?'Browse all source books':'Show my grade and subjects'}</button>}
 {state==='loading'?<p role="status">Loading source books…</p>:state==='error'?<div role="alert"><p>Source books could not be loaded. You can still use the visual guides and official curriculum links.</p><button className="learn-clear" type="button" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={15}/> Retry source books</button></div>:books.length?<><details><summary>Browse {capped?'first ':''}{books.length} {personal?'matching ':''}source {books.length===1?'book':'books'}</summary><div className="knowledge-books-grid">{books.map(b=><article key={b.id}><span>{b.grade} · {b.subject}</span><h3>{b.title}</h3>{b.resource_url&&(b.is_premium&&!paid?<p className="text-xs">{access.loading?'Checking paid access…':access.error?<button onClick={access.refresh}>Retry paid access check</button>:'Paid resource · preview unavailable'}</p>:<FileLink reference={b.resource_url}>Open source book</FileLink>)}</article>)}</div></details>{capped&&<p className="text-xs">More source records may exist. Narrow your selection by grade and subjects.</p>}</>:<p>{personal?'No source books match your grade and subjects yet. Browse the wider catalogue or official DBE references.':'No source books are currently available.'}</p>}
 <p className="knowledge-books-note">Check source titles and page references in any explanation; web research or general knowledge may also be used. {user.role==='student'&&<Link to="/student-dashboard?section=ai">Open premium AI study tools →</Link>}</p></section>;
}
