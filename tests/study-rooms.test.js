import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeRuntime,fakeClient} from './helpers/edge-runtime.js';
const post='00000000-0000-4000-8000-000000000711';
const key='00000000-0000-4000-8000-000000000712';
const request=(body={},headers={Authorization:'Bearer test'})=>new Request('https://example.test',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
test('study posting derives actor identity and queues content through one atomic RPC',async()=>{
 const calls=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push({name,args});return {data:{id:post,status:'pending',approved:false,reason:'queued'},error:null};};
 const response=await edgeRuntime('moderatePost',{client}).handle(request({room_id:'math',type:'Note',title:'  Calculus  ',body:' Explain derivatives ',request_id:key,author_id:'someone-else',author_email:'private@example.test',is_visible:true,moderation_status:'approved'}));
 assert.equal(response.status,200);assert.equal((await response.json()).approved,false);
 assert.equal(calls.length,1);assert.equal(calls[0].name,'submit_study_content');
 assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)),{actor_id:'user-id',action_name:'posts',payload:{room_id:'math',type:'Note',title:'Calculus',body:'Explain derivatives',request_id:key}});
});
test('study preflight ignores client identities and limits; write RPC remains authoritative',async()=>{
 const calls=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push({name,args});return {data:{allowed:false,remaining:0},error:null};};
 const response=await edgeRuntime('checkRateLimit',{client}).handle(request({action:'posts',user_id:'foreign',limits:{max:100000}}));
 assert.equal(response.status,200);assert.equal((await response.json()).allowed,false);assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)),{actor_id:'user-id',action_name:'posts'});
 assert.equal((await edgeRuntime('checkRateLimit',{client}).handle(request({action:'arbitrary'}))).status,400);
});
test('missing authentication, inactive accounts and oversized posts cannot reach submission RPC',async()=>{
 const client=fakeClient();
 assert.equal((await edgeRuntime('moderatePost',{client}).handle(request({},{}))).status,401);
 const inactive=fakeClient({id:'user-id',is_active:false,role:'student'});
 assert.equal((await edgeRuntime('moderatePost',{client:inactive}).handle(request({}))).status,403);
 assert.equal((await edgeRuntime('moderatePost',{client}).handle(request({room_id:'math',type:'Note',body:'x'.repeat(10001),request_id:key}))).status,400);
 assert.ok(!client.calls.some(call=>call.operation==='rpc'));
});
test('replies are persisted server-side and never auto-published by the edge handler',async()=>{
 const calls=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push({name,args});return {data:{id:post,status:'pending',approved:false},error:null};};
 const response=await edgeRuntime('moderateReply',{client}).handle(request({post_id:post,body:'A reply',request_id:key,author_id:'foreign'}));
 assert.equal(response.status,200);assert.equal((await response.json()).status,'pending');assert.equal(calls[0].args.actor_id,'user-id');assert.equal(calls[0].args.action_name,'replies');
 assert.equal((await edgeRuntime('moderateReply',{client}).handle(request({post_id:'bad',body:'A reply',request_id:key}))).status,400);
});
test('reports restrict reasons and explanation length and cannot forge the reporter',async()=>{
 const calls=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push({name,args});return {data:{id:post,approved:true,status:'received'},error:null};};
 const response=await edgeRuntime('reportContent',{client}).handle(request({post_id:post,reason:'privacy',comment:'Contact details included',reported_by:'foreign'}));
 assert.equal(response.status,200);assert.equal(calls[0].args.actor_id,'user-id');assert.equal(calls[0].args.payload.reason,'privacy');
 assert.equal((await edgeRuntime('reportContent',{client}).handle(request({post_id:post,reason:'invented'}))).status,400);
 assert.equal((await edgeRuntime('reportContent',{client}).handle(request({post_id:post,reason:'other',comment:'x'.repeat(1001)}))).status,400);
});
test('study quota, membership and database errors fail clearly without leaking details',async()=>{
 const client=fakeClient();client.rpc=async()=>({data:null,error:{message:'Study action limit reached'}});
 const body={room_id:'math',type:'Note',body:'Test',request_id:key};
 assert.equal((await edgeRuntime('moderatePost',{client}).handle(request(body))).status,429);
 client.rpc=async()=>({data:null,error:{message:'private table and learner details'}});
 const denied=await edgeRuntime('moderatePost',{client}).handle(request(body));assert.equal(denied.status,403);assert.ok(!(await denied.text()).includes('private table'));
 assert.equal((await edgeRuntime('checkRateLimit',{client}).handle(request({action:'posts'}))).status,503);
});

const jpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6pooooA//2Q==';
test('study images reject four, invalid formats and 1 MB before reserving or uploading',async()=>{
 const calls=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push(name);return {data:null,error:null};};
 const run=images=>edgeRuntime('moderatePost',{client}).handle(request({room_id:'math',type:'Note',body:'Study images',request_id:key,images}));
 assert.equal((await run([jpeg,jpeg,jpeg,jpeg])).status,400);
 assert.equal((await run([btoa('<svg xmlns="http://www.w3.org/2000/svg"/>')])).status,400);
 assert.equal((await run([btoa('a'.repeat(1000000))])).status,400);
 assert.equal(calls.length,0);
});
test('three JPEG images are validated, metadata stripped, reserved and linked by the trusted service',async()=>{
 const calls=[],uploads=[],client=fakeClient();client.rpc=async(name,args)=>{calls.push({name,args});if(name==='reserve_study_images')return {data:args.manifest.map((item,i)=>({...item,name:'00000000-0000-4000-8000-00000000072'+i+'.jpg'})),error:null};return {data:{id:post,approved:true,status:'approved'},error:null};};
 client.storage={from(bucket){assert.equal(bucket,'study-room-images');return {async upload(name,bytes,options){uploads.push({name,bytes,options});return {error:null};}};}};
 const response=await edgeRuntime('moderateReply',{client}).handle(request({post_id:post,body:'Study work',request_id:key,images:[jpeg,jpeg,jpeg]}));
 assert.equal(response.status,200);assert.equal(uploads.length,3);
 assert.equal(calls[0].name,'reserve_study_images');assert.equal(calls[1].name,'submit_study_content');assert.equal(calls[1].args.payload.images.length,3);
 for(const upload of uploads){assert.equal(upload.options.upsert,false);assert.equal(upload.options.contentType,'image/jpeg');assert.ok(upload.bytes.length<atob(jpeg).length);assert.equal(upload.bytes[0],255);assert.equal(upload.bytes[2],255);assert.equal(upload.bytes[3],219);}
});
