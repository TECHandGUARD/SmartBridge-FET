import {linkedLabAssignment} from './lab-assignment.js';
// Canonical receipt comparison is independent of JSON object key order.
export function assessmentAnswers(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.entries(raw).some(([k,v])=>!/^\d{1,2}$/.test(k)||typeof v!=='string'||v.length>10000))throw Error('Unverified assessment answers');
 return Object.fromEntries(Object.entries(raw).sort(([a],[b])=>Number(a)-Number(b)));
}
export const sameAnswers=(a,b)=>JSON.stringify(assessmentAnswers(a))===JSON.stringify(assessmentAnswers(b));
export function assessmentDraftReceipt(raw){
 if(!raw||!Number.isSafeInteger(raw.revision)||raw.revision<0||!Number.isFinite(Date.parse(raw.deadline))||!Number.isFinite(Date.parse(raw.server_now))||!Number.isFinite(Date.parse(raw.started_at)))throw Error('Assessment draft response not verified');
 return {...raw,answers:assessmentAnswers(raw.answers)};
}
export function sastInput(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Use a valid South African date and time.');
 const date=new Date(value+':00+02:00');if(!Number.isFinite(date.getTime())||new Date(date.getTime()+7200000).toISOString().slice(0,16)!==value)throw Error('Use a valid South African date and time.');return date.toISOString();
}
export const formatAssessmentDate=value=>{const n=Date.parse(value);return Number.isFinite(n)?new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'}).format(new Date(n))+' SAST':'Date unavailable';};
export function learnerAssessmentMetadata(row){
 if(!row||typeof row.id!=='string'||typeof row.title!=='string'||typeof row.subject!=='string'||!Number.isFinite(Date.parse(row.opens_at))||!Number.isFinite(Date.parse(row.due_at))||!Number.isInteger(row.max_marks)||row.max_marks<1||row.max_marks>500||!['published','closed'].includes(row.status))throw Error('Assessment metadata unavailable');
 const {id,title,subject,grade,kind,opens_at,due_at,time_limit_minutes,max_marks,status,submission_status,score,feedback}=row;
 return {id,title,subject,grade,kind,opens_at,due_at,time_limit_minutes,max_marks,status,submission_status,score,lab:linkedLabAssignment(row),feedback:submission_status==='marked'&&typeof feedback==='string'?feedback:''};
}
export function learnerAssessmentDetail(row,expectedId){
 const meta=learnerAssessmentMetadata(row);
 if(meta.id!==expectedId||meta.status!=='published'||meta.submission_status!=='in_progress'||!Array.isArray(row.questions)||row.questions.length<1||row.questions.length>50)throw Error('Assessment contents unavailable');
 const questions=row.questions.map(q=>{
  if(!q||!['mcq','written'].includes(q.type)||typeof q.prompt!=='string'||!Number.isInteger(q.marks)||q.marks<1||q.marks>100)throw Error('Question unavailable');
  if(q.type==='mcq'&&(!Array.isArray(q.options)||q.options.length!==4||q.options.some(o=>typeof o!=='string')))throw Error('Question options unavailable');
  return {type:q.type,prompt:q.prompt,marks:q.marks,...(q.type==='mcq'?{options:q.options.slice()}: {})};
 });
 return {...meta,instructions:typeof row.instructions==='string'?row.instructions:'',questions};
}
