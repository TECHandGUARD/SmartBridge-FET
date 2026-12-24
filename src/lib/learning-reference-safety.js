// Curated revision links are data, not navigation authority. Only the existing
// SmartBridge study-pack route and the official DBE domain are allowed here.
export function safeLessonReference(value){
 return typeof value==='string'&&/^\/study-packs\/[a-z][a-z0-9-]{0,30}-(10|11|12)$/.test(value)?value:null;
}
export function safeAtpReference(value){
 if(typeof value!=='string'||value.length>2048||/[\u0000-\u001f\u007f\\]/.test(value))return null;
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&['www.education.gov.za','education.gov.za'].includes(url.hostname)&&!url.username&&!url.password&&!url.port?url.href:null;
 }catch{return null;}
}
