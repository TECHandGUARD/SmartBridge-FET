const dates=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
export const meetingIdValid=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const roles=['admin','parent','tutor','sace_tutor','student_tutor'];
const responses=['accepted','declined','invited'];
export function meetingReceipt(row,userId,expectedId=null){
 if(!row||!meetingIdValid(row.id)||(expectedId&&row.id!==expectedId)||!meetingIdValid(row.host_id)||typeof row.title!=='string'||typeof row.agenda!=='string'||!['parent_support','tutor_reflection','staff_support'].includes(row.purpose)||!dates(row.starts_at)||!dates(row.ends_at)||Date.parse(row.ends_at)<=Date.parse(row.starts_at)||!['scheduled','ended','cancelled'].includes(row.status)||typeof row.can_join!=='boolean'||!Array.isArray(row.participants)||row.participants.length<1||row.participants.length>6)throw Error('Meeting details could not be verified.');
 const participants=row.participants.map(p=>{
  if(!meetingIdValid(p?.user_id)||!roles.includes(p.role)||!responses.includes(p.response)||(p.full_name!=null&&typeof p.full_name!=='string')||(p.first_joined_at!=null&&!dates(p.first_joined_at))||(p.entry_deadline!=null&&!dates(p.entry_deadline)))throw Error('Participant details could not be verified.');
  return {user_id:p.user_id,full_name:p.full_name||'Participant',role:p.role,response:p.response,first_joined_at:p.first_joined_at??null,entry_deadline:p.entry_deadline??null};
 });
 if(new Set(participants.map(p=>p.user_id)).size!==participants.length||!participants.some(p=>p.user_id===userId)||!participants.some(p=>p.user_id===row.host_id&&p.response==='accepted'))throw Error('Meeting invitation could not be verified.');
 return {id:row.id,host_id:row.host_id,title:row.title,purpose:row.purpose,agenda:row.agenda,starts_at:row.starts_at,ends_at:row.ends_at,status:row.status,can_join:row.can_join,can_attempt_join:typeof row.can_attempt_join==='boolean'?row.can_attempt_join:undefined,participants,request_id:typeof row.request_id==='string'?row.request_id:null};
}
export function instantCallReceipt(row,actor){
 if(!row||!meetingIdValid(row.id)||!meetingIdValid(row.caller_id)||!meetingIdValid(row.callee_id)||row.caller_id===row.callee_id||(row.caller_id!==actor&&row.callee_id!==actor)||!['audio','video'].includes(row.kind)||!['ringing','accepted','declined','missed','ended'].includes(row.status)||!dates(row.created_at)||!dates(row.expires_at)||(row.answered_at!=null&&!dates(row.answered_at))||(row.status==='accepted'&&!dates(row.answered_at)))throw Error('Call details could not be verified.');
 const {id,caller_id,callee_id,kind,status,created_at,expires_at,answered_at,ended_at}=row;return {id,caller_id,callee_id,kind,status,created_at,expires_at,answered_at,ended_at};
}
export function isActiveInstantCall(row,now=Date.now()){
 return row.status==='ringing'&&Date.parse(row.expires_at)>now||row.status==='accepted'&&Date.parse(row.answered_at)>now-7200000;
}
