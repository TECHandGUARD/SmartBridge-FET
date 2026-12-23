import {useEffect,useRef,useState} from 'react';
import {supabase} from '@/lib/supabaseClient';
import {Button} from '@/components/ui/button';
const LIMIT=1000000;
const TYPES=new Set(['image/jpeg','image/png','image/webp']);
const BUCKET='study-room-images';

function blobUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Could not open image'));reader.readAsDataURL(file);});}
async function prepare(file){
 if(!TYPES.has(file.type)||!file.size||file.size>=LIMIT)throw new Error('Choose a JPEG, PNG or WebP image smaller than 1 MB.');
 const source=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=source;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>24000000)throw new Error('Image dimensions are too large.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing is unavailable.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [.85,.7,.55,.4,.3]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob?.size&&blob.size<LIMIT)return (await blobUrl(blob)).split(',')[1];
  }
  throw new Error('The processed image is too large. Choose a smaller image.');
 }finally{URL.revokeObjectURL(source);}
}
export function StudyImagePicker({images,onChange,disabled=false,uploadsEnabled=true,label='Images (optional)',onBusy}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const change=async event=>{
  const files=Array.from(event.target.files||[]);event.target.value='';setError('');
  if(!files.length)return;if(files.length+images.length>3){setError('A maximum of three images is allowed.');return;}
  setBusy(true);onBusy?.(true);
  try{const result=[];for(const file of files)result.push(await prepare(file));onChange([...images,...result]);}
  catch(e){setError(e.message||'Could not prepare image.');}
  finally{setBusy(false);onBusy?.(false);}
 };
 return <fieldset className="space-y-2 min-w-0" disabled={disabled||busy}><legend className="text-sm font-medium">{label}</legend>
 <p className="text-xs text-muted-foreground">Share only schoolwork. Up to 3 JPEG, PNG or WebP images, each strictly below 1 MB. Do not share faces, contact details or private documents.</p>
 <input aria-label={label} type="file" multiple accept="image/jpeg,image/png,image/webp" className="block w-full min-w-0 text-sm" onChange={change} disabled={!uploadsEnabled||images.length>=3}/>{!uploadsEnabled&&<p role="status" className="text-xs">New image uploads are paused. You can remove attached images and send text.</p>}
 {busy&&<p role="status" className="text-xs">Preparing images…</p>}{error&&<p role="alert" className="text-sm">{error}</p>}
 <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{images.map((base64,index)=><div key={index} className="min-w-0 space-y-1"><img src={'data:image/jpeg;base64,'+base64} alt={'Selected study image '+(index+1)} className="w-full h-28 object-contain border rounded"/><Button type="button" variant="outline" size="sm" onClick={()=>onChange(images.filter((_,i)=>i!==index))}>Remove image {index+1}</Button></div>)}</div></fieldset>;
}
export async function loadStudyImageMode(){const {data,error}=await supabase.rpc('study_image_mode');if(error||typeof data?.uploads_enabled!=='boolean'||typeof data?.peer_reads_enabled!=='boolean')throw new Error('Study image controls unavailable');return data;}
export async function loadStudyImagePaths(postIds=[],replyIds=[]){
 const {data,error}=await supabase.rpc('study_image_paths',{post_ids:postIds,reply_ids:replyIds});
 if(error||!Array.isArray(data))throw new Error('Study images unavailable');
 return data;
}
function PrivateStudyImage({name,position}){
 const ref=useRef(null),[url,setUrl]=useState(''),[state,setState]=useState('waiting'),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let active=true,localUrl;let observer;
  const load=async()=>{
   if(!active)return;
   setState('loading');
   try{const {data,error}=await supabase.storage.from(BUCKET).download(name);if(error||!data||data.size>=LIMIT||data.type!=='image/jpeg')throw new Error();
    if(!active)return;localUrl=URL.createObjectURL(data);setUrl(localUrl);setState('ready');
   }catch{if(active){setUrl('');setState('error');}}
  };
  setUrl('');
  if(typeof IntersectionObserver==='function'){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();load();}},{rootMargin:'150px'});if(ref.current)observer.observe(ref.current);}
  else load();
  return()=>{active=false;observer?.disconnect();if(localUrl)URL.revokeObjectURL(localUrl);};
 },[name,retry]);
 return <div ref={ref} className="min-w-0 rounded-lg border p-1 min-h-12">{url?<img src={url} alt={'Shared study image '+position} className="w-full max-h-96 object-contain rounded" loading="lazy" onError={()=>{setUrl('');setState('error');}}/>:state==='error'?<Button type="button" variant="outline" size="sm" onClick={()=>setRetry(n=>n+1)}>Retry image {position}</Button>:<p role="status" className="text-xs p-2">{state==='loading'?'Loading study image…':'Study image'}</p>}</div>;
}
export function StudyImages({images=[]}){
 return images.length>0?<div className="grid gap-2 sm:grid-cols-2">{images.map(item=><PrivateStudyImage key={item.name} name={item.name} position={item.position}/>)}</div>:null;
}
