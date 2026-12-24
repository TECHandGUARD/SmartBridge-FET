import {useCallback,useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {assessmentAnswers,assessmentDraftReceipt,sameAnswers} from '@/lib/assessment-integrity';
const deadline=()=>AbortSignal.timeout(12000);
const ordinaryFailure='Not saved — check your connection and retry';
const conflictFailure='Not saved — another session changed this draft. Keep your unsaved work before reopening.';
const fetchDraft=async id=>{const {data,error}=await supabase.rpc('assessment_draft',{p_assessment:id}).abortSignal(deadline());if(error)throw error;return assessmentDraftReceipt(data);};
export default function useAssessmentDraft(){
 const session=useRef(null),latest=useRef({}),saved=useRef({}),queue=useRef(Promise.resolve()),generation=useRef(0);
 const [answers,setAnswersState]=useState({}),[status,setStatus]=useState('No draft open'),[clock,setClock]=useState(Date.now()),[due,setDue]=useState(null);
 const load=useCallback(async id=>{
  const epoch=++generation.current;session.current=null;setStatus('Loading saved draft…');setDue(null);
  const data=await fetchDraft(id);
  if(epoch!==generation.current)throw Error('Assessment changed');
  const offset=Date.parse(data.server_now)-Date.now();
  session.current={id,revision:data.revision,offset,conflict:false};latest.current=data.answers;saved.current=data.answers;
  setAnswersState(data.answers);setDue(data.deadline);setClock(Date.now()+offset);setStatus('Saved');
 },[]);
 const setAnswers=useCallback(update=>{
  if(!session.current)return;const next=assessmentAnswers(typeof update==='function'?update(latest.current):update);latest.current=next;setAnswersState(next);setStatus(session.current.conflict?conflictFailure:'Unsaved changes');
 },[]);
 const persist=useCallback(()=>{
  const active=session.current,snapshot=assessmentAnswers(latest.current);
  if(!active)return Promise.reject(Error('Open the assessment again.'));
  const task=queue.current.catch(()=>{}).then(async()=>{
   if(session.current!==active)throw Error('Assessment changed');
   if(active.conflict)throw Error(conflictFailure);
   if(sameAnswers(snapshot,saved.current))return;
   setStatus('Saving…');const expected=active.revision;
   try{
    const {data,error}=await supabase.rpc('save_assessment_draft',{p_assessment:active.id,p_answers:snapshot,p_revision:expected}).abortSignal(deadline());
    if(error||data!==expected+1)throw Error('Draft save not confirmed');
    if(session.current!==active)throw Error('Assessment changed');
    active.revision=data;
   }catch(error){
    if(session.current!==active)throw Error('Assessment changed');
    // A lost response may have committed. Never advance the edit revision on a differing remote draft.
    try{
     const remote=await fetchDraft(active.id);if(session.current!==active)throw Error('Assessment changed');
     if(remote.revision>=expected&&sameAnswers(remote.answers,snapshot)){active.revision=remote.revision;active.offset=Date.parse(remote.server_now)-Date.now();setDue(remote.deadline);}
     else if(remote.revision!==expected){active.conflict=true;setStatus(conflictFailure);throw Error(conflictFailure);}
     else throw error;
    }catch(recovery){if(session.current===active&&!active.conflict)setStatus(ordinaryFailure);throw recovery;}
   }
   if(session.current!==active)throw Error('Assessment changed');
   saved.current=snapshot;setStatus(sameAnswers(latest.current,snapshot)?'Saved':'Unsaved changes');
  });queue.current=task;return task;
 },[]);
 useEffect(()=>{if(!session.current||session.current.conflict||sameAnswers(answers,saved.current))return;const timer=setTimeout(()=>persist().catch(()=>{}),900);return()=>clearTimeout(timer);},[answers,persist]);
 useEffect(()=>{
  const warn=e=>{if(session.current&&!sameAnswers(latest.current,saved.current)){e.preventDefault();e.returnValue='';}};
  const retry=()=>{if(session.current&&!session.current.conflict)persist().catch(()=>{});};
  window.addEventListener('beforeunload',warn);window.addEventListener('online',retry);
  const tick=setInterval(()=>setClock(Date.now()+(session.current?.offset||0)),1000);
  return()=>{generation.current++;session.current=null;window.removeEventListener('beforeunload',warn);window.removeEventListener('online',retry);clearInterval(tick);};
 },[persist]);
 const remaining=due?Math.max(0,Math.ceil((Date.parse(due)-clock)/1000)):null;
 const close=useCallback(()=>{generation.current++;session.current=null;latest.current={};saved.current={};setAnswersState({});setDue(null);setStatus('No draft open');},[]);
 return {answers,setAnswers,load,persist,status,remaining,close};
}
