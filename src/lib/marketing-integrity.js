export const POST_FIELDS='id,slug,title,summary,body,kind,event_at,published,version,updated_by';
export const validSlug=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9-]{2,79}$/.test(value);
export const validReferral=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function parseSastDate(value){
 if(!value)return null;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Enter a South African date and time.');
 const d=new Date(value+':00+02:00');if(!Number.isFinite(d.getTime())||sastDateInput(d.toISOString())!==value)throw Error('Enter a valid South African date and time.');return d.toISOString();
}
export function sastDateInput(value){
 if(!value||!Number.isFinite(Date.parse(value)))return '';
 return new Date(Date.parse(value)+2*3600000).toISOString().slice(0,16);
}
export function postPayload(form,actor){
 if(!UUID.test(actor||'')||!validSlug(form.slug)||typeof form.title!=='string'||form.title.trim().length<3||form.title.trim().length>160||!['article','campaign','event'].includes(form.kind)||typeof form.published!=='boolean'||!Number.isInteger(form.version)||form.version<0||form.id&&!UUID.test(form.id))throw Error('Complete valid post fields.');
 const title=form.title.trim(),summary=String(form.summary??''),body=String(form.body??''),event_at=form.kind==='event'?parseSastDate(form.event_at):null;
 if(summary.length>400||body.length>30000||form.published&&(body.trim().length<20||form.kind==='event'&&!event_at))throw Error('Published posts need content and events need a date.');
 return {id:form.id,slug:form.slug,title,summary,body,kind:form.kind,event_at,published:form.published,version:form.version+1,updated_by:actor};
}
export function postMatches(row,expected,resultId){
 if(!row||!UUID.test(row.id||'')||resultId&&row.id!==resultId||expected.id&&row.id!==expected.id)return false;
 return Object.entries(expected).every(([k,v])=>k==='id'||(k==='event_at'&&v!==null?Date.parse(row[k])===Date.parse(v):row[k]===v));
}
export function validCount(value){const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;return Number.isSafeInteger(n)&&n>=0?n:null;}
