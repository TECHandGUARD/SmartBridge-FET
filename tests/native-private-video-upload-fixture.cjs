// Disposable local CI services only: no protected/real media, actual user accounts,
// hosted storage, billing, production data, or external calls. These bytes are deliberately
// not a playable video; declared MIME checks are not content/safeguarding validation.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async function verifyPrivateUpload({url,anonKey,options,admin,account,ok,createClient}){
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Refuse non-local fixture');
 const tutor=await account('sace_tutor'),other=await account('sace_tutor'),learner=await account('student');
 for(const a of [tutor,other]){
  ok(await admin.from('users').update({role:'sace_tutor',is_verified:true,is_active:true}).eq('id',a.id));
  ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true,subjects:['Mathematics']}).eq('user_id',a.id).select('id').single());
 }
 ok(await admin.from('feature_toggles').upsert({feature_key:'video_lessons',label:'Disposable video lessons',is_enabled:true,enabled_for_emails:[],disabled_for_emails:[]},{onConflict:'feature_key'}));
 const draft=async a=>ok(await admin.from('video_lessons').insert({id:randomUUID(),tutor_id:a.id,tutor_email:a.email,tutor_name:'Disposable tutor',title:'Non-media native fixture',subject:'Mathematics',grade:'Grade 10',video_url:'fixture://not-a-real-object',is_approved:false,is_published:false,is_premium:false}).select('id').single());
 const first=await draft(tutor),second=await draft(tutor),foreign=await draft(other);
 const payload=Buffer.from('Disposable non-media QA fixture.');
 const mime='video/mp4',args={p_lesson:first.id,p_mime:mime,p_bytes:payload.length};
 const anonymous=createClient(url,anonKey,options);
 const bucket='lesson-media-private-qa',store=a=>a.client.storage.from(bucket);
 const denied=async(p,label)=>assert.ok((await p).error,label);
 await denied(anonymous.rpc('reserve_video_upload_v1',args),'Anonymous reservation denied');
 await denied(learner.client.rpc('reserve_video_upload_v1',args),'Learner reservation denied');
 await denied(other.client.rpc('reserve_video_upload_v1',args),'Foreign tutor reservation denied');
 await denied(tutor.client.rpc('reserve_video_upload_v1',{...args,p_lesson:foreign.id}),'Foreign draft denied');
 const reservation=ok(await tutor.client.rpc('reserve_video_upload_v1',args));
 assert.equal(reservation.bucket,bucket);
 assert.ok(reservation.object_name.startsWith('video-lessons/'+tutor.id+'/'));
 assert.deepEqual(ok(await tutor.client.rpc('reserve_video_upload_v1',args)),reservation,'Lost acknowledgement must reuse reservation');
 await denied(store(tutor).createSignedUploadUrl(reservation.object_name),'Signed upload capability must be rejected even on owned reserved path');
 await denied(store(other).upload(reservation.object_name,payload,{contentType:mime,upsert:false}),'Other tutor cannot upload');
 await denied(store(tutor).upload('unreserved/'+randomUUID()+'.mp4',payload,{contentType:mime,upsert:false}),'Arbitrary path denied');
 await denied(tutor.client.rpc('finalize_video_upload_v1',{p_intent:reservation.intent_id}),'Finalize before upload denied');
 await denied(store(tutor).upload(reservation.object_name,payload,{contentType:'text/plain',upsert:false}),'Wrong MIME denied by bucket');
 ok(await store(tutor).upload(reservation.object_name,payload,{contentType:mime,upsert:false}));
 const result=ok(await tutor.client.rpc('finalize_video_upload_v1',{p_intent:reservation.intent_id}));
 assert.equal(result.review_state,'pending');
 assert.equal(result.already_finalized,false);
 assert.equal(ok(await tutor.client.rpc('finalize_video_upload_v1',{p_intent:reservation.intent_id})).already_finalized,true);
 assert.equal(ok(await admin.from('video_lessons').select('is_approved').eq('id',first.id).single()).is_approved,false);
 await denied(store(tutor).download(reservation.object_name),'Owner direct download denied');
 await denied(store(learner).download(reservation.object_name),'Learner direct download denied');
 await denied(store(tutor).createSignedUrl(reservation.object_name,60),'Owner cannot issue read capability');
 const listing=await store(tutor).list('video-lessons/'+tutor.id);
 assert.ok(listing.error||!listing.data?.length,'Must not disclose raw listing');
 await denied(store(tutor).upload(reservation.object_name,payload,{contentType:mime,upsert:true}),'No overwrite');
 await denied(store(tutor).update(reservation.object_name,payload,{contentType:mime}),'No direct update');
 const attemptedRemoval=await store(tutor).remove([reservation.object_name]);
 assert.ok(attemptedRemoval.error||!attemptedRemoval.data?.length,'No client removal');
 const retained=ok(await admin.storage.from(bucket).download(reservation.object_name));
 assert.deepEqual(Buffer.from(await retained.arrayBuffer()),payload,'Unauthorized mutations cannot change fixture bytes');
 const mismatch=ok(await tutor.client.rpc('reserve_video_upload_v1',{p_lesson:second.id,p_mime:mime,p_bytes:payload.length+1}));
 ok(await store(tutor).upload(mismatch.object_name,payload,{contentType:mime,upsert:false}));
 await denied(tutor.client.rpc('finalize_video_upload_v1',{p_intent:mismatch.intent_id}),'Stored byte mismatch cannot finalize');
 await denied(other.client.rpc('finalize_video_upload_v1',{p_intent:mismatch.intent_id}),'Foreign finalize denied');
 const otherRes=ok(await other.client.rpc('reserve_video_upload_v1',{p_lesson:foreign.id,p_mime:mime,p_bytes:payload.length}));
 ok(await admin.from('feature_toggles').update({is_enabled:false}).eq('feature_key','video_lessons'));
 await denied(store(other).upload(otherRes.object_name,payload,{contentType:mime,upsert:false}),'Feature revocation blocks previously reserved upload');
 await denied(tutor.client.rpc('finalize_video_upload_v1',{p_intent:mismatch.intent_id}),'Feature revocation blocks finalize');
 // All created objects, users, and config belong to disposable CI stack, which is destroyed by the caller.
 // Do not output user IDs, object paths, tokens, signed URLs or bytes.
 console.log('PASS: native isolated reserved direct upload, signed capability denial, metadata finalize, no approval, no raw access, feature revocation and byte mismatch');
};
