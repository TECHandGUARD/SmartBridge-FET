import {questionIssue} from './external-ai-safety.js';
export const MAX_STUDY_QUESTION=1200;
const MODES=new Set(['documents_and_web','documents_and_general','web_and_general','general']);
export function displayStudyResponse(value){
 if(!value||typeof value.response!=='string'||!value.response.trim()||value.response.length>30000)throw Error('AI response could not be verified.');
 const sourceMode=MODES.has(value.source_mode)?value.source_mode:null;
 const sources=[];const seen=new Set();
 if(Array.isArray(value.sources))for(const row of value.sources){
  if(typeof row?.title!=='string'||!row.title.trim())continue;
  const title=row.title.trim().slice(0,220),page=Number.isSafeInteger(row.page)&&row.page>0?row.page:null;
  let url=null,hostname=null;
  if(row.source_type==='web'){try{const u=new URL(row.url);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port){url=u.href;hostname=u.hostname;}}catch{/* metadata only */}}
  const key=title+':'+page+':'+url;if(seen.has(key))continue;seen.add(key);sources.push({title,page,url,hostname,type:row.source_type==='web'?'web':'document'});if(sources.length===12)break;
 }
 const content=sourceMode?value.response.split(/\n\n(?:Web-assisted explanation;|General explanations may supplement uploaded material;)/)[0].trim():value.response.trim();
 if(!content)throw Error('AI response could not be verified.');
 return {content,sources,sourceMode,webSearch:value.web_search==='completed'?'completed':'unverified'};
}
export function safeStudyHistory(messages){
 if(!Array.isArray(messages))return [];
 return messages.filter(m=>['user','assistant'].includes(m?.role)&&typeof m.content==='string')
 .slice(-6).map(m=>({role:m.role,content:m.content.slice(0,700)})).filter(m=>!questionIssue(m.content));
}
