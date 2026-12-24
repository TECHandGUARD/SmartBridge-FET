// Date-only application deadlines are South African calendar dates, not device-local times.
export function daysToSastDeadline(value,now=new Date()){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const parsed=new Date(value+'T00:00:00Z');
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)return null;
  const sast=new Date(now.getTime()+2*3600000).toISOString().slice(0,10);
  return Math.round((parsed.getTime()-Date.parse(sast+'T00:00:00Z'))/86400000);
}
export function counselorEvidence(data){
  if(!Array.isArray(data?.students)||!Array.isArray(data.applications)||!Array.isArray(data.documents))throw Error('Roster unavailable');
  if(data.students.length>500||data.applications.length>3000||data.documents.length>10000)throw Error('Roster is larger than the verified display limit. Ask an administrator to narrow the roster.');
  const students=new Map(),apps=new Map(),docIds=new Set();
  for(const s of data.students){
    if(!s?.id||students.has(s.id)||typeof s.email!=='string')throw Error('Roster unavailable');
    students.set(s.id,s);
  }
  for(const a of data.applications){
    if(!a?.id||apps.has(String(a.id))||!students.has(a.student_id)||a.student_email!==students.get(a.student_id).email)throw Error('Roster unavailable');
    apps.set(String(a.id),a);
  }
  for(const d of data.documents){
    if(!d?.id||docIds.has(d.id)||!apps.has(String(d.application_id))||d.student_email!==apps.get(String(d.application_id)).student_email)throw Error('Roster unavailable');
    docIds.add(d.id);
  }
  return data;
}
export function evidenceForLearner(student,applications,documents){
  const apps=applications.filter(a=>a.student_id===student.id);
  const ids=new Set(apps.map(a=>String(a.id)));
  return {apps,docs:documents.filter(d=>ids.has(String(d.application_id))&&d.student_email===student.email)};
}
