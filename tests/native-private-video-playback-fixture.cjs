// TEST-ONLY native local signed delivery. No real videos/users, production data, provider CDN or app UI.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{chromium}=require('playwright');
const {execFile}=require('node:child_process'),{promisify}=require('node:util'),execute=promisify(execFile);
module.exports=async function verifyPlayback({url,admin,account,ok,project}){
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Refuse hosted fixture');
 assert.match(project,/^sb-video-fixture-[a-f0-9]{8}$/);
 const container='supabase_db_'+project;
 assert.equal((await execute('docker',['inspect','--format','{{.Name}}',container])).stdout.trim(),'/'+container,'Only unique disposable database');
 const tutor=await account('sace_tutor'),learner=await account('student'),free=await account('student'),reviewer=await account('student');
 for(const a of [tutor,learner,free,reviewer]) assert.match(a.id,/^[0-9a-f-]{36}$/);
 const payload=fs.readFileSync(path.join(__dirname,'fixtures/video-playback/silent-native-fixture.webm'));
 assert.ok(payload.length>200&&payload.length<100000,'Small original silent fixture only');
 const mime='video/webm',bucket='lesson-media-private-qa';
 ok(await admin.from('feature_toggles').update({is_enabled:true,enabled_for_emails:[],disabled_for_emails:[]}).eq('feature_key','video_lessons'));
 ok(await admin.from('users').update({role:'sace_tutor',is_verified:true,is_active:true}).eq('id',tutor.id));
 ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true,subjects:['Mathematics']}).eq('user_id',tutor.id).select('id').single());
 ok(await admin.from('users').update({role:'admin',is_active:true}).eq('id',reviewer.id));
 const activeTrial=new Date(Date.now()-3600000).toISOString(),expiredTrial=new Date(Date.now()-96*3600000).toISOString();
 ok(await admin.from('users').update({trial_started_at:activeTrial}).eq('id',learner.id));
 ok(await admin.from('users').update({trial_started_at:expiredTrial}).eq('id',free.id));
 const lesson=ok(await admin.from('video_lessons').insert({id:randomUUID(),tutor_id:tutor.id,tutor_email:tutor.email,tutor_name:'Disposable tutor',title:'Silent synthetic fixture',subject:'Mathematics',grade:'Grade 10',video_url:'fixture://never-a-public-url',is_approved:false,is_published:false,is_premium:true}).select('id').single());
 const reservation=ok(await tutor.client.rpc('reserve_video_upload_v1',{p_lesson:lesson.id,p_mime:mime,p_bytes:payload.length}));
 assert.equal(reservation.bucket,bucket);
 ok(await tutor.client.storage.from(bucket).upload(reservation.object_name,payload,{contentType:mime,upsert:false}));
 assert.equal(ok(await tutor.client.rpc('finalize_video_upload_v1',{p_intent:reservation.intent_id})).review_state,'pending');
 // Server adapter simulation: validate the exact user at local Auth, then derive verified session id
 // from that SAME token. Caller cannot submit actor/session/object path to this trusted function.
 async function resolve(actor){
  const session=ok(await actor.client.auth.getSession()).session;
  if(!session)return {error:'No session'};
  const token=session.access_token,auth=ok(await admin.auth.getUser(token)).user;
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
  assert.equal(auth.id,actor.id);assert.equal(claims.sub,auth.id);assert.match(claims.session_id,/^[0-9a-f-]{36}$/);
  return admin.rpc('resolve_video_asset_v1',{p_actor:auth.id,p_session:claims.session_id,p_lesson:lesson.id});
 }
 assert.ok((await resolve(learner)).error,'No learner access before independent review');
 assert.equal(ok(await resolve(tutor)).purpose,'owner_draft');
 assert.match(lesson.id,/^[0-9a-f-]{36}$/);
 // Seed the reviewed state ONLY in this unique local database. This does not prove an admin review API.
 const localSeed="update smartbridge_private.video_asset_candidates set review_state='approved',reviewed_by='"+reviewer.id+"',reviewed_at=clock_timestamp() where lesson_id='"+lesson.id+"' and owner_id='"+tutor.id+"' and review_state='pending'; update public.video_lessons set is_approved=true,is_published=true where id='"+lesson.id+"' and tutor_id='"+tutor.id+"';";
 await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c',localSeed],{timeout:30000,maxBuffer:102400});
 assert.ok((await resolve(free)).error,'Expired trial cannot resolve premium fixture');
 const deniedRpc=await learner.client.rpc('resolve_video_asset_v1',{p_actor:learner.id,p_session:randomUUID(),p_lesson:lesson.id});assert.ok(deniedRpc.error,'Browser cannot call service-only resolver');
 const authorized=ok(await resolve(learner));
 assert.deepEqual(authorized,{bucket,object_name:reservation.object_name,ttl_seconds:180,purpose:'approved_playback'});
 async function sign(resolved,ttl){assert.equal(resolved.bucket,bucket);assert.equal(resolved.object_name,reservation.object_name);assert.ok(ttl>0&&ttl<=resolved.ttl_seconds);const {signedUrl}=ok(await admin.storage.from(resolved.bucket).createSignedUrl(resolved.object_name,ttl));assert.equal(new URL(signedUrl).origin,url,'No signed delivery outside local stack');return signedUrl;}
 const signed=await sign(authorized,60);
 const r=await fetch(signed,{headers:{Range:'bytes=100-199'},cache:'no-store',redirect:'error'});
 assert.equal(r.status,206,'Native Storage range must be partial content');
 assert.equal(r.headers.get('content-range'),'bytes 100-199/'+payload.length);
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),payload.subarray(100,200));
 const whole=await fetch(signed,{cache:'no-store',redirect:'error'});assert.ok(whole.ok);assert.deepEqual(Buffer.from(await whole.arrayBuffer()),payload,'Native signed asset exact bytes');
 const publicUrl=new URL(signed);publicUrl.pathname=publicUrl.pathname.replace('/object/sign/','/object/public/');publicUrl.search='';
 assert.notEqual(publicUrl.pathname,new URL(signed).pathname);
 assert.equal((await fetch(publicUrl,{redirect:'error',cache:'no-store'})).ok,false,'No public path fallback');
 const direct=await learner.client.storage.from(bucket).download(reservation.object_name);assert.ok(direct.error,'No raw authenticated read');
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const blocked=[];await ctx.route('**/*',route=>{if(new URL(route.request().url()).origin!==url){blocked.push('foreign');return route.abort();}return route.continue();});
  const page=await ctx.newPage();const cdp=await ctx.newCDPSession(page);await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:256*1024,uploadThroughput:128*1024});
  await page.setContent('<video id="v" playsinline muted controls></video>');
  await page.evaluate(async src=>{const v=document.querySelector('video');await new Promise((resolve,reject)=>{v.addEventListener('loadedmetadata',resolve,{once:true});v.addEventListener('error',()=>reject(new Error('Native video metadata error')),{once:true});v.src=src;v.load();});await v.play();},signed);
  await page.waitForFunction(()=>document.querySelector('video').currentTime>1);
  await page.evaluate(()=>{const v=document.querySelector('video');v.pause();v.currentTime=5.5;});
  await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&Math.abs(v.currentTime-5.5)<0.5;});
  assert.deepEqual(blocked,[]);
  await ctx.close();
 }finally{await browser?.close();}
 // Mint a second short test URL while entitled. Actual account revocation denies new resolution;
 // existing signed 60s capability may still work. No claim that issued/buffered bytes can be recalled.
 const short=await sign(ok(await resolve(learner)),2);
 ok(await admin.from('users').update({trial_started_at:expiredTrial}).eq('id',learner.id));
 assert.ok((await resolve(learner)).error,'New access denied when trial expires');
 const previouslyIssued=await fetch(signed,{headers:{Range:'bytes=0-99'},cache:'no-store',redirect:'error'});
 assert.ok([200,206,400,401,403,404].includes(previouslyIssued.status),'Unexpected prior link status');
 await new Promise(r=>setTimeout(r,3500));
 const expired=await fetch(short,{headers:{Range:'bytes=0-99'},cache:'no-store',redirect:'error'});
 assert.equal(expired.ok,false,'Expired local signed capability must refuse new bytes');
 // Existing verified session revoked: former local user cannot get fresh source after account/session loss.
 ok(await learner.client.auth.signOut({scope:'local'}));assert.ok((await resolve(learner)).error);
 console.log('PASS: native private local signed Range/bytes and mobile Chromium playback/seek; no public or raw fallback, premium entitlement rechecked for new access, expired short signed URL denies new bytes. Prior valid link HTTP '+previouslyIssued.status+' (local only); no hosted CDN or real account/media claim.');
};
