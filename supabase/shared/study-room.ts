import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {serverConnection} from './config.ts';
import {authorize,withHttp,failure} from './http.ts';
import {readJson,readText,text,json,apiError} from './api.ts';
const actions=new Set(['posts','replies','reports']);
const reasons=new Set(['spam','harassment','hate_speech','inappropriate','false_info','privacy','other']);
function uuid(value:unknown,name:string):string {
 const result=text(value,name,36);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(result))failure(400,`Invalid ${name}`);
 return result;
}
const IMAGE_LIMIT=1000000;
const IMAGE_BUCKET='study-room-images';
async function readContribution(request:Request) {
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))failure(415,'Use application/json');
 const raw=await readText(request,4100000);let value:any;
 try{value=JSON.parse(raw);}catch{failure(400,'Invalid JSON');}
 if(!value||typeof value!=='object'||Array.isArray(value))failure(400,'JSON object required');
 return value;
}
// Accept only a bounded baseline JPEG, strip all APP/COM metadata including EXIF and reject trailing bytes.
function safeJpeg(encoded:unknown):Uint8Array {
 if(typeof encoded!=='string'||encoded.length>1333332||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))failure(400,'Invalid image');
 let raw:string;
 try{raw=atob(encoded);}catch{failure(400,'Invalid image');}
 if(raw.length<20||raw.length>=IMAGE_LIMIT)failure(400,'Each image must be below 1 MB');
 const b=Uint8Array.from(raw,c=>c.charCodeAt(0));
 if(b[0]!==255||b[1]!==216)failure(400,'Only JPEG images are accepted');
 const parts:Uint8Array[]=[b.slice(0,2)];let i=2,frame=false,scan=false;
 while(i<b.length){
  const start=i;if(b[i++]!==255)failure(400,'Malformed JPEG');
  while(b[i]===255)i++;
  const type=b[i++];if(i+2>b.length)failure(400,'Malformed JPEG');
  const size=b[i]*256+b[i+1],end=i+size;if(size<2||end>b.length)failure(400,'Malformed JPEG');
  if(type===192){if(frame||size<11||b[i+2]!==8)failure(400,'Unsupported JPEG');
   const h=b[i+3]*256+b[i+4],w=b[i+5]*256+b[i+6];if(!w||!h||w>2048||h>2048)failure(400,'Image dimensions must fit 2048 pixels');frame=true;
  }
  if(type===218){if(!frame||size<6)failure(400,'Malformed JPEG');scan=true;let j=end;let complete=false;
   while(j<b.length){if(b[j++]!==255)continue;while(b[j]===255)j++;const marker=b[j++];if(marker===0||(marker>=208&&marker<=215))continue;if(marker===217&&j===b.length){complete=true;break;}failure(400,'Unsupported or malformed JPEG scan');}
   if(!complete)failure(400,'Incomplete JPEG');parts.push(b.slice(start,j));break;
  }
  // Retain baseline image coding segments; discard metadata only.
  if([192,196,219,221].includes(type))parts.push(b.slice(start,end));
  else if(!((type>=224&&type<=239)||type===254))failure(400,'Unsupported JPEG format');
  i=end;
 }
 if(!scan)failure(400,'Invalid JPEG');const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let pos=0;for(const p of parts){out.set(p,pos);pos+=p.length;}return out;
}
async function imageHash(bytes:Uint8Array):Promise<string>{
 const buffer=new ArrayBuffer(bytes.byteLength);new Uint8Array(buffer).set(bytes);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('');
}
async function attachImages(client:any,actor:string,action:'posts'|'replies',payload:Record<string,unknown>,images:unknown){
 if(images===undefined)return;
 if(!Array.isArray(images)||images.length>3)failure(400,'Maximum three images per contribution');
 if(!images.length)return;
 const bytes=images.map(safeJpeg);
 const manifest=await Promise.all(bytes.map(async b=>({size:b.length,sha256:await imageHash(b)})));
 const {data:paths,error}=await client.rpc('reserve_study_images',{actor,request_key:payload.request_id,action_name:action,chosen_room:action==='posts'?payload.room_id:null,chosen_post:action==='replies'?payload.post_id:null,manifest});
 if(error||!Array.isArray(paths)||paths.length!==bytes.length)failure(403,'Image sharing unavailable or upload limit reached');
 const bucket=client.storage.from(IMAGE_BUCKET);
 for(let i=0;i<bytes.length;i++){
  const path=paths[i];if(path.sha256!==manifest[i].sha256||path.size!==manifest[i].size||typeof path.name!=='string'||!/^([0-9a-f-]{36})\.jpg$/.test(path.name))failure(503,'Invalid image reservation');
  const upload=await bucket.upload(path.name,bytes[i],{contentType:'image/jpeg',upsert:false});
  if(upload.error){const previous=await bucket.download(path.name);
   if(previous.error||!previous.data||previous.data.size!==manifest[i].size||await imageHash(new Uint8Array(await previous.data.arrayBuffer()))!==manifest[i].sha256)failure(503,'Image could not be saved. Retry your contribution.');
  }
 }
 payload.images=manifest;
}
export function studyRoomHandler(action:'posts'|'replies'|'reports'|'quota',slug:string) {
 return withHttp(async request=>{
  try {
   const {url,key}=serverConnection();
   const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
   const actor=await authorize(request,client);
   const body=action==='posts'||action==='replies'?await readContribution(request):await readJson(request);
   if(action==='quota') {
    const selected=text(body.action,'action',10);if(!actions.has(selected))failure(400,'Invalid study action');
    const {data,error}=await client.rpc('study_room_quota_status',{actor_id:actor.id,action_name:selected});
    if(error)failure(503,'Study limits unavailable');return json(data);
   }
   const payload:Record<string,unknown>={};
   if(action==='posts') {
    payload.room_id=text(body.room_id,'room_id',30);payload.type=text(body.type,'type',8);
    if(!['Note','Question'].includes(String(payload.type)))failure(400,'Invalid post type');
    payload.title=body.title?text(body.title,'title',200):null;
    payload.body=text(body.body,'body',10000);payload.request_id=uuid(body.request_id,'request_id');
   }else {
    payload.post_id=uuid(body.post_id,'post_id');
    if(action==='replies'){payload.body=text(body.body,'body',5000);payload.request_id=uuid(body.request_id,'request_id');}
    else {if(body.reply_id)payload.reply_id=uuid(body.reply_id,'reply_id');payload.reason=text(body.reason,'reason',20);if(!reasons.has(String(payload.reason)))failure(400,'Invalid report reason');payload.comment=body.comment?text(body.comment,'comment',1000):null;}
   }
   if(action==='posts'||action==='replies')await attachImages(client,actor.id,action,payload,body.images);
   const {data,error}=await client.rpc('submit_study_content',{actor_id:actor.id,action_name:action,payload});
   if(error){if(error.message==='Study action limit reached')failure(429,'Study action limit reached');failure(403,'Study action unavailable; check room membership and post status');}
   return json(data);
  }catch(error){return apiError(error);}
 },slug);
}
