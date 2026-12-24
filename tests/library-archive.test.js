import {test} from 'node:test';import assert from 'node:assert/strict';
import {fetchLibraryArchive} from '../src/lib/library-archive.js';
const fixture=Buffer.from('UEsDBBQAAAAIAGQRmF15AXWjGwAAABkAAAALAAAAZml4dHVyZS50eHQLrswryUgtyUxWSCxKzsgsS1XIz8upVDi8GgBQSwECFAMUAAAACABkEZhdeQF1oxsAAAAZAAAACwAAAAAAAAAAAAAAgAEAAAAAZml4dHVyZS50eHRQSwUGAAAAAAEAAQA5AAAARAAAAAAA','base64');
const args={projectUrl:'https://fixture.supabase.co',publicKey:'public-fixture',accessToken:'test-token',filters:{subject:'all',grade:'all',document_type:'CAPS'}};
test('library ZIP preserves exact binary bytes and sends only to configured endpoint',async()=>{
 const blob=await fetchLibraryArchive({...args,fetcher:async(url,init)=>{
 assert.equal(url,'https://fixture.supabase.co/functions/v1/download-caps-zip');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'Bearer test-token');assert.deepEqual(JSON.parse(init.body),args.filters);
 return new Response(fixture,{headers:{'content-type':'application/zip'}});
 }});
 assert.deepEqual(Buffer.from(await blob.arrayBuffer()),fixture);
});
test('library ZIP rejects JSON error, truncated bytes, missing auth and oversized response',async()=>{
 const make=(body,type,length)=>async()=>new Response(body,{headers:{'content-type':type,...(length?{'content-length':length}:{})}});
 for(const response of [make('{}','application/json'),make(fixture.slice(0,-8),'application/zip'),make(fixture,'application/zip',99*1024*1024)])await assert.rejects(fetchLibraryArchive({...args,fetcher:response}));
 await assert.rejects(fetchLibraryArchive({...args,accessToken:'',fetcher:()=>{throw Error('must not call');}}),/Sign in/);
});
