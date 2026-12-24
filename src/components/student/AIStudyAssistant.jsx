import LearningAnswer from './LearningAnswer';
import ReleaseGate from '@/components/operations/ReleaseGate';
import { useState,useRef,useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Card,CardContent,CardHeader,CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from 'react-router-dom';
import { Bot,Send,Loader2,RotateCcw } from 'lucide-react';
import { SUBJECTS } from '@/lib/subjects';
import {readStudyProfile} from './LearnerStudyProfile';
import {questionIssue} from '@/lib/external-ai-safety';
import {displayStudyResponse,safeStudyHistory,MAX_STUDY_QUESTION} from '@/lib/study-assistant-safety';
const prompts=[['Explain a concept','Explain this CAPS concept in simple terms: '],['Compare two ideas','Explain the difference between: '],['Show the method','Show me the method and explain why it works for: '],['Study strategy','Suggest a practical revision method for: ']];
const grades=['Grade 10','Grade 11','Grade 12'];
function Chat({user}){
 const profile=readStudyProfile(user?.user_metadata?.learner_study_profile);
 const [messages,setMessages]=useState([]),[input,setInput]=useState(''),[loading,setLoading]=useState(false),[consented,setConsented]=useState(false),[error,setError]=useState('');
 const [subject,setSubject]=useState(SUBJECTS.find(s=>profile.subjects.includes(s.code))?.name||''),[grade,setGrade]=useState(profile.grade||'');
 const lock=useRef(false),generation=useRef(0),bottom=useRef(null);
 useEffect(()=>()=>{++generation.current;},[]);
 useEffect(()=>{if(messages.length||loading)bottom.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[messages,loading]);
 const send=async()=>{
  if(lock.current)return;const text=input.trim();if(!consented){setError('Review the external AI notice before sending.');return;}
  const issue=questionIssue(text);if(issue){setError(issue);return;}
  lock.current=true;setLoading(true);setError('');const run=++generation.current,context={subject:subject||null,grade:grade||null};
  try{
   const {data:identity,error:authError}=await supabase.auth.getUser();if(authError||identity?.user?.id!==user.id)throw Error('Account changed. Sign in again.');
   const history=safeStudyHistory(messages);
   const {data,error:invoError}=await supabase.functions.invoke('invoke-llm',{body:{prompt:text,question:text,history,task:'study-assistant',...context},signal:AbortSignal.timeout(45000)});
   if(invoError){let m='AI response not verified. Your question is kept; retry explicitly if appropriate.';try{const details=await invoError.context?.json();if(['The AI provider has reached its usage allowance. Please try again later.','Usage limit reached. Try again later.','AI provider is not configured','Provider busy. Try again later.','Provider temporarily unavailable'].includes(details?.error))m=details.error;}catch{/* safe fallback */}throw Error(m);}
   const answer=displayStudyResponse(data);
   if(run===generation.current){setMessages(old=>[...old.slice(-18),{role:'user',content:text},{role:'assistant',...answer,context}]);setInput('');}
  }catch(e){if(run===generation.current)setError(e.message||'AI response unavailable.');}
  finally{lock.current=false;if(run===generation.current)setLoading(false);}
 };
 const reset=()=>{if(lock.current)return;++generation.current;setMessages([]);setInput('');setError('');setConsented(false);};
 return <Card className="border-border min-w-0" role="region" aria-label="AI Study Assistant">
 <CardHeader className="pb-3 space-y-3"><div className="flex flex-wrap justify-between gap-3 items-center"><CardTitle className="text-lg flex items-center gap-2"><Bot className="w-5 h-5 text-primary"/> AI Study Assistant</CardTitle><Button variant="outline" size="sm" disabled={loading} onClick={reset}><RotateCcw className="w-4 h-4 mr-1"/> New chat</Button></div>
 <div className="rounded-lg border p-3 space-y-2 text-sm"><p><strong>External AI and source notice.</strong> Your educational question and a limited recent chat may be sent to the configured AI service, and the current service may use web research even when indexed excerpts are found. Avoid names, school details, phone numbers, ID numbers, passwords, bank information and private notes. AI answers can be inaccurate; check the supplied sources and your teacher’s plan.</p><p className="text-xs text-muted-foreground">This notice is not legal consent for a child’s data and does not certify provider privacy. <Link className="underline" to="/resources-library">Open the official curriculum reference library instead.</Link></p><label className="flex gap-2 items-start"><input type="checkbox" checked={consented} disabled={loading} onChange={e=>setConsented(e.target.checked)}/>I understand and will enter only a general educational question.</label></div>
 <div className="grid sm:grid-cols-2 gap-3"><label className="block text-sm">Subject<select aria-label="AI study subject" className="w-full min-h-11 bg-background border rounded p-2" disabled={loading} value={subject} onChange={e=>setSubject(e.target.value)}><option value="">All supported subjects</option>{SUBJECTS.map(s=><option key={s.code}>{s.name}</option>)}</select></label><label className="block text-sm">Grade<select aria-label="AI study grade" className="w-full min-h-11 bg-background border rounded p-2" disabled={loading} value={grade} onChange={e=>setGrade(e.target.value)}><option value="">Choose for better curriculum scope</option>{grades.map(g=><option key={g}>{g}</option>)}</select></label></div>
 <div className="flex flex-wrap gap-2">{prompts.map(([label,text])=><Button variant="outline" size="sm" key={label} disabled={loading} onClick={()=>setInput(text)}>{label}</Button>)}</div>
 </CardHeader>
 <CardContent className="p-0">
 {error&&<p role="alert" className="mx-4 my-2 border rounded-lg p-3 text-sm">{error}</p>}
 <div className="h-[25rem] overflow-y-auto px-3 sm:px-4 py-3 space-y-4" aria-label="Study chat">
 {!messages.length&&!loading&&<div className="rounded-xl border p-4 text-sm space-y-2"><strong>Start with a concept you want to understand.</strong><p>Choose your subject and grade, then ask a general curriculum question. You can request an explanation or a worked method. Check any source reference before relying on it.</p></div>}
 {messages.map((m,i)=><div key={i} className={'flex '+(m.role==='user'?'justify-end':'justify-start')}><div className={'min-w-0 max-w-[95%] rounded-xl p-3 break-words text-sm '+(m.role==='user'?'bg-primary text-primary-foreground whitespace-pre-wrap':'bg-muted/60 text-foreground')}>
 {m.role==='user'?m.content:<><LearningAnswer content={m.content}/><details className="mt-3 border-t pt-2 text-xs text-muted-foreground"><summary className="font-semibold cursor-pointer py-2">Sources and answer basis</summary><p className="mt-1">{m.sourceMode?.includes('documents')?'The service returned retrieved learning document references; these do not establish full CAPS coverage. ':m.sourceMode?'No matching uploaded document evidence was reported. ':'The answer basis was not verified. '}{m.webSearch==='completed'?'Web research was reported for this response; references require verification.':'Web research was not verified for this response.'}</p>{m.sources.length>0&&<ul className="list-disc pl-4 mt-2 space-y-1">{m.sources.map((s,j)=><li key={j}>{s.url?<a href={s.url} className="underline" target="_blank" rel="noopener noreferrer">{s.title} ({s.hostname})</a>:<>{s.title}{s.page?', page '+s.page:''}</>}</li>)}</ul>}</details></>}
 </div></div>)}
 {loading&&<p role="status" className="flex gap-2 items-center text-sm"><Loader2 className="w-4 h-4 animate-spin"/> Checking educational sources and preparing response…</p>}<div ref={bottom}/>
 </div>
 <div className="border-t p-3 flex gap-2"><Input aria-label="General educational question" placeholder="Ask about a CAPS concept, request a summary, or get practice questions…" maxLength={MAX_STUDY_QUESTION} disabled={loading} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}}/><Button disabled={loading||!input.trim()||!consented} onClick={send}><Send className="w-4 h-4 mr-1"/>Send</Button></div>
 <p className="px-3 pb-3 text-xs text-muted-foreground">Chat contents are kept in this page session; resetting clears the local chat. External service processing and retention are separate. A response that fails to arrive may still have used an allowance.</p>
 </CardContent></Card>;
}
export default function AIStudyAssistant({user}){return <ReleaseGate feature="externalAi">{user?.id?<Chat key={user.id} user={user}/>:null}</ReleaseGate>;}
