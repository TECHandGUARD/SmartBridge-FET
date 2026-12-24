// Supabase FunctionsClient converts unrecognised application/zip to UTF-8 text.
// Use an authenticated, non-redirecting binary fetch to the configured project.
const MAX_ARCHIVE_BYTES=34*1024*1024; // server allows 32 MiB input plus ZIP headers
function completeZip(bytes){
 if(bytes.length<22||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)return false;
 for(let pos=bytes.length-22;pos>=Math.max(0,bytes.length-22-65535);pos--){
  if(bytes[pos]===80&&bytes[pos+1]===75&&bytes[pos+2]===5&&bytes[pos+3]===6){
   const comment=bytes[pos+20]+bytes[pos+21]*256;
   if(pos+22+comment===bytes.length)return true;
  }
 }
 return false;
}
export async function fetchLibraryArchive({projectUrl,publicKey,accessToken,filters,fetcher=globalThis.fetch,signal}){
 if(!accessToken||!publicKey)throw new Error('Sign in before downloading');
 const root=new URL(projectUrl);
 if(root.protocol!=='https:'||root.username||root.password)throw new Error('Invalid library connection');
 const url=new URL('/functions/v1/download-caps-zip',root.origin);
 const response=await fetcher(url.href,{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+accessToken,'Content-Type':'application/json',Accept:'application/zip'},body:JSON.stringify(filters),redirect:'error',signal});
 const mime=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(!response.ok||!['application/zip','application/octet-stream'].includes(mime)||!response.body)throw new Error('Archive unavailable');
 if(Number(response.headers.get('content-length'))>MAX_ARCHIVE_BYTES){await response.body.cancel();throw new Error('Archive too large');}
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_ARCHIVE_BYTES)throw new Error('Archive too large');chunks.push(value);}
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 if(!completeZip(bytes))throw new Error('Incomplete archive');
 return new Blob([bytes],{type:'application/zip'});
}
