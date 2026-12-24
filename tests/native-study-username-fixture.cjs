// Test-only actual Auth, Edge, PostgREST, storage; refuse all hosted URLs.
const assert=require('node:assert/strict'),{randomUUID,createHmac}=require('node:crypto');
function totp(secret){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let n=0,bits=0;const bytes=[];for(const ch of secret.toUpperCase().replace(/=+$/,'')){const v=alphabet.indexOf(ch);assert.ok(v>=0);n=(n<<5)|v;bits+=5;if(bits>=8){bits-=8;bytes.push((n>>>bits)&255);}}const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const mac=createHmac('sha1',Buffer.from(bytes)).update(counter).digest();const offset=mac[mac.length-1]&15;return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
module.exports=async function verifyStudy({url,anonKey,learner,tutor,parent,offender,other,moderator,newHandle,forumStaff,studyStaff,forumReport,admin,options,createClient,ok,account}){
 assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname));
 const edge=async(actor,slug,body)=>{assert.ok(['check-rate-limit','moderate-post','moderate-reply','report-content'].includes(slug));const token=ok(await actor.client.auth.getSession()).session.access_token;return fetch(url+'/functions/v1/'+slug,{method:'POST',headers:{Authorization:'Bearer '+token,apikey:anonKey,'Content-Type':'application/json'},body:JSON.stringify(body)});};
 let response;for(let attempt=0;attempt<60;attempt++){try{response=await edge(learner,'check-rate-limit',{action:'posts'});if(response.status===200)break;}catch{}await new Promise(r=>setTimeout(r,1000));}
 assert.equal(response?.status,200,'Local Edge runtime readiness');
 for(const actor of [learner,tutor,offender,newHandle])assert.equal(ok(await actor.client.rpc('join_study_room',{chosen_room:'math'})),true);
 const intent={room_id:'math',type:'Note',title:'Native username study note',body:'Disposable fixture',request_id:randomUUID()};
 const send=async(actor,slug,body)=>{const result=await edge(actor,slug,body);assert.equal(result.status,200);return result.json();};
 assert.equal((await edge(newHandle,'moderate-post',intent)).status,403,'Unclaimed handles cannot publish');
 const submitted=await send(offender,'moderate-post',intent);assert.equal(submitted.status,'approved');assert.equal((await send(offender,'moderate-post',intent)).id,submitted.id);
 assert.equal((await other.client.rpc('study_post_page_v1',{p_room:'math'})).error?.code,'42501');
 assert.equal((await parent.client.rpc('study_post_page_v1',{p_room:'math'})).error?.code,'42501');
 assert.equal(ok(await other.client.rpc('join_study_room',{chosen_room:'math'})),true);
 const studyRow=ok(await other.client.rpc('study_post_page_v1',{p_room:'math'})).find(p=>p.id===submitted.id);
 assert.equal(studyRow.author_name,offender.username);assert.equal(studyRow.is_mine,false);assert.ok(!('author_email' in studyRow)&&!('author_id' in studyRow)&&!('account_ref' in studyRow));
 assert.equal(ok(await offender.client.rpc('study_post_page_v1',{p_room:'math'})).find(p=>p.id===submitted.id).is_mine,true);
 for(const table of ['study_room_posts','study_room_replies'])for(const field of ['author_name','author_id','body'])assert.equal((await other.client.from(table).select(field).limit(1)).error?.code,'42501');
 // Retain reaction behavior despite raw contribution grants being narrowed.
 ok(await other.client.from('study_room_reactions').insert({post_id:submitted.id,user_id:other.id,type:'heart'}));
 assert.equal(ok(await other.client.from('study_room_reactions').select('post_id').eq('post_id',submitted.id)).length,1);
 ok(await other.client.from('study_room_reactions').delete().eq('post_id',submitted.id).eq('user_id',other.id));
 // New and legacy stored names are projected only via the actual chosen username.
 const stale=ok(await admin.from('study_room_posts').insert({room_id:'math',subject:'Mathematics',room_name:'Mathematics',author_id:newHandle.id,author_email:newHandle.email,author_name:'Synthetic Legal Name',type:'Note',title:'Legacy unclaimed note',body:'Synthetic legacy body',moderation_status:'approved',is_hidden:false,is_archived:false}).select('id').single());
 assert.ok(!ok(await other.client.rpc('study_post_page_v1',{p_room:'math'})).some(p=>p.id===stale.id));
 assert.equal(ok(await newHandle.client.rpc('claim_community_username_v1',{p_username:'late_owl',p_expected_current:null})).ok,true);
 const restored=ok(await other.client.rpc('study_post_page_v1',{p_room:'math'})).find(p=>p.id===stale.id);assert.equal(restored.author_name,'late_owl');
 assert.equal(ok(await admin.from('study_room_posts').select('author_name').eq('id',stale.id).single()).author_name,'Synthetic Legal Name','No bulk rewrite');
 const studyReport=await send(other,'report-content',{post_id:submitted.id,reason:'harassment',comment:'Synthetic shared identity case'});
 const queue=ok(await studyStaff.client.rpc('study_control_centre',{chosen_room:'math',report_offset:0}));const report=queue.reports.find(r=>r.id===studyReport.id);assert.ok(report);assert.equal(report.target_username,offender.username);assert.equal(report.target_account_ref,forumReport.target_account_ref);assert.notEqual(report.target_account_ref,offender.id);assert.ok(!('author_id' in report)&&!JSON.stringify(report).includes(offender.email));
 assert.ok((await forumStaff.client.rpc('study_control_centre',{chosen_room:'math',report_offset:0})).error);
 assert.ok((await studyStaff.client.rpc('set_study_member_restriction',{target_kind:'post',target:submitted.id,restricted:true,reason:'Unauthorized staff suspension'})).error);
 assert.equal((await studyStaff.client.rpc('reveal_study_report_identity_v1',{p_report:report.id,p_purpose:'safeguarding',p_justification:'Synthetic documented study case'})).error?.code,'42501');
 const review=await account('admin','Disposable independent reviewer');const revealStudy={p_report:report.id,p_purpose:'safeguarding',p_justification:'Synthetic documented study case'},revealForum={...revealStudy,p_report:forumReport.report_id};
 for(const [slug,args] of [['reveal_study_report_identity_v1',revealStudy],['reveal_forum_report_identity_v1',revealForum]])assert.equal((await review.client.rpc(slug,args)).error?.code,'42501');
 const factor=ok(await review.client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable community case review'}));const remaining=30000-Date.now()%30000;if(remaining<3000)await new Promise(r=>setTimeout(r,remaining+250));
 ok(await review.client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}));
 assert.deepEqual(ok(await review.client.rpc('admin_assurance_status')),{required:false,verified:true});
 for(const [slug,args] of [['reveal_study_report_identity_v1',revealStudy],['reveal_forum_report_identity_v1',revealForum]]){const identity=ok(await review.client.rpc(slug,args));assert.equal(identity.account_id,offender.id);assert.equal(identity.email,offender.email);assert.deepEqual(Object.keys(identity).sort(),['account_id','email','full_name']);}
 const revokedToken=ok(await review.client.auth.getSession()).session.access_token;ok(await review.client.auth.signOut({scope:'local'}));const staleClient=createClient(url,anonKey,{...options,global:{headers:{Authorization:'Bearer '+revokedToken}}});assert.ok((await staleClient.rpc('reveal_study_report_identity_v1',revealStudy)).error,'Revoked verified session cannot reveal identities');
 console.log('PASS: actual cross-community reference, scoped staff, genuine MFA and revoked-session denial; no global enforcement.');
 assert.equal(ok(await moderator.client.rpc('set_study_member_restriction',{target_kind:'post',target:submitted.id,restricted:true,reason:'Disposable scoped study suspension'})),true);
 assert.ok((await offender.client.rpc('study_post_page_v1',{p_room:'math'})).error);assert.ok(ok(await offender.client.rpc('forum_list_v2')).length>0,'Study-specific restriction must not suspend Forum access');
 assert.equal(ok(await moderator.client.rpc('set_study_member_restriction',{target_kind:'member',target:report.target_account_ref,restricted:false,reason:'Disposable scoped restoration'})),true);
 assert.ok(ok(await offender.client.rpc('study_post_page_v1',{p_room:'math'})).some(p=>p.id===submitted.id));
 const fixtureJpeg='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6pooooA//2Q==';

 const imageIntent={room_id:'math',type:'Note',title:'Synthetic image note',body:'Private fixture',request_id:randomUUID(),images:[fixtureJpeg,fixtureJpeg,fixtureJpeg]};
 const sendImage=body=>edge(learner,'moderate-post',body);
 const initial=ok(await learner.client.rpc('study_image_mode'));assert.equal(initial.uploads_enabled,true);assert.equal(initial.peer_reads_enabled,true);
 // Unclaimed image attempt before storage reservation (use another fresh synthetic account).
 const unclaimed=await account('student','Disposable unclaimed image account');ok(await unclaimed.client.rpc('join_study_room',{chosen_room:'math'}));
 const reservedBefore=Number(ok(await moderator.client.rpc('study_image_mode')).reserved_bytes);
 assert.equal((await edge(unclaimed,'moderate-post',imageIntent)).status,403);
 assert.equal(Number(ok(await moderator.client.rpc('study_image_mode')).reserved_bytes),reservedBefore);
 let img=await sendImage(imageIntent);assert.equal(img.status,200);const imagePost=await img.json();img=await sendImage(imageIntent);assert.equal(img.status,200);assert.equal((await img.json()).id,imagePost.id);
 const paths=ok(await other.client.rpc('study_image_paths',{post_ids:[imagePost.id],reply_ids:[]}));assert.equal(paths.length,3);
 for(const item of paths){const file=ok(await other.client.storage.from('study-room-images').download(item.name));assert.ok(file.size>0&&file.size<1000000);assert.ok((await parent.client.storage.from('study-room-images').download(item.name)).error);}
 assert.equal((await sendImage({...imageIntent,request_id:randomUUID(),images:[fixtureJpeg,fixtureJpeg,fixtureJpeg,fixtureJpeg]})).status,400);
 assert.ok((await other.client.storage.from('study-room-images').upload(randomUUID()+'.jpg',Uint8Array.from(Buffer.from(fixtureJpeg,'base64')),{contentType:'image/jpeg'})).error);
 const reply=await send(other,'moderate-reply',{post_id:imagePost.id,body:'Synthetic reply image',request_id:randomUUID(),images:[fixtureJpeg]});
 const replyPaths=ok(await learner.client.rpc('study_image_paths',{post_ids:[],reply_ids:[reply.id]}));assert.equal(replyPaths.length,1);
 assert.equal(ok(await learner.client.rpc('study_reply_page_v1',{p_post:imagePost.id})).find(x=>x.id===reply.id).author_name,other.username);
 assert.ok(ok(await learner.client.storage.from('study-room-images').download(replyPaths[0].name)).size>0);
 ok(await studyStaff.client.rpc('review_study_content',{kind:'reply',target:reply.id,decision:'rejected'}));
 assert.equal(ok(await learner.client.rpc('study_image_paths',{post_ids:[],reply_ids:[reply.id]})).length,0);
 assert.ok((await learner.client.storage.from('study-room-images').download(replyPaths[0].name)).error);
 assert.ok(ok(await studyStaff.client.storage.from('study-room-images').download(replyPaths[0].name)).size>0);
 assert.ok((await forumStaff.client.storage.from('study-room-images').download(replyPaths[0].name)).error);
 assert.ok(!ok(await learner.client.rpc('study_reply_page_v1',{p_post:imagePost.id})).some(x=>x.id===reply.id));
 ok(await moderator.client.rpc('set_study_image_controls',{allow_uploads:false,allow_peer_reads:false,reason:'Disposable financial lock'}));
 assert.equal((await sendImage({...imageIntent,request_id:randomUUID(),images:[fixtureJpeg]})).status,403);
 const text=await sendImage({...imageIntent,request_id:randomUUID(),images:[]});assert.equal(text.status,200);assert.equal((await text.json()).status,'approved');
 assert.ok((await other.client.storage.from('study-room-images').download(paths[0].name)).error);
 assert.ok(ok(await studyStaff.client.storage.from('study-room-images').download(paths[0].name)).size>0);
 ok(await moderator.client.rpc('set_study_image_controls',{allow_uploads:true,allow_peer_reads:true,reason:'Disposable financial unlock'}));
 assert.ok(ok(await other.client.storage.from('study-room-images').download(paths[0].name)).size>0);
 console.log('PASS: actual private Study Room image storage, username admission before reservation, three-item limit, duplicate retry, access scope, reply removal, financial lock/unlock, text unaffected.');
};
