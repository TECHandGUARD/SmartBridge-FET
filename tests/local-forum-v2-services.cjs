// Genuine disposable local Supabase Auth/PostgREST integration for the forum prototype.
// Never applies to a hosted instance. No providers, real identities, data, mail or payments.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile,spawn}=require('node:child_process'),{promisify}=require('node:util'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');const execute=promisify(execFile);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'smartbridge-forum-native-'));const cli=process.env.SUPABASE_TEST_CLI||'supabase';const fixtureId='sb-community-'+randomUUID().replace(/-/g,'').slice(0,16);
const clean=text=>String(text).replace(/[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g,'[redacted]').split('\n').filter(line=>!/key|secret|token|password/i.test(line)).slice(-25).join('\n');
const cmd=async args=>{const label=args.slice(0,2).join(' ');console.log('LOCAL CLI:',label);try{return await execute(cli,[...args,'--workdir',root],{maxBuffer:20*1024*1024,timeout:600000});}catch(e){throw Error('Local Supabase '+label+' failed ('+String(e.code||e.signal||'unknown')+'): '+clean(e.stderr||e.stdout||e.message));}};
const ok=r=>{if(r.error)throw Error('Local REST request failed: '+r.error.message);return r.data;};
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
let attemptedStart=false,worker;
(async()=>{try{
 fs.cpSync(path.resolve('supabase'),path.join(root,'supabase'),{recursive:true});
 // The repository's historical COO cron migration contains a hosted callback.
 // Neutralize only that URL in this disposable copy before any local services start.
 const cronFile=path.join(root,'supabase','migrations','20261025220000_coo_autonomous_schedule_and_reporting.sql');
 const cronSql=fs.readFileSync(cronFile,'utf8');const hostedCallback='https://bbhrnidzjeccggununzq.supabase.co/functions/v1/coo-tutor-onboarding';
 assert.equal(cronSql.split(hostedCallback).length,2,'Review changed scheduler fixture before starting services');
 fs.writeFileSync(cronFile,cronSql.replace(hostedCallback,'http://127.0.0.1:9/disabled-in-local-tests'));
 const config=path.join(root,'supabase/config.toml');
 // Short unique project ID for EVERY native phase: avoid CLI name truncation and retained volumes.
 // A copied migration filename is no proof of a freshly applied database.
 const originalConfig=fs.readFileSync(config,'utf8');assert.equal((originalConfig.match(/^project_id\s*=\s*"[^"]+"\s*$/gm)||[]).length,1);
 assert.ok(!fs.existsSync(path.join(root,'supabase','.temp','project-ref')),'Refuse linked project fixture');
 fs.writeFileSync(config,originalConfig.replace(/^project_id\s*=\s*"[^"]+"\s*$/m,'project_id = "'+fixtureId+'"\n'));
 assert.ok(fs.readFileSync(config,'utf8').startsWith('project_id = "'+fixtureId+'"'));
 fs.appendFileSync(config,'\n[db]\nmajor_version = 17\n[auth]\nsite_url = "http://127.0.0.1:5173"\n[auth.email]\nenable_confirmations = false\n[auth.mfa.totp]\nenroll_enabled = true\nverify_enabled = true\n[analytics]\nenabled = false\n[studio]\nenabled = false\n');
 const dir=path.join(root,'supabase','migrations'),existing=fs.readdirSync(dir);
 // This is a disposable fixture file, NOT a production migration. Append a deterministic late version
 // without invoking the CLI migration-new command (the previous runner timed out before any diagnostic).
 const fixture='20991231235959_forum_v2_disposable_test.sql';assert.ok(fixture>[...existing].sort().at(-1),'Prototype must replay after baseline');
 console.log('FORUM NATIVE: write test-only disposable migration');
 const additiveOnly=process.env.FORUM_ADDITIVE_COMPATIBILITY==='1';
 // Test mirror of the already-live anonymous SELECT revocation and production raw publication, not production DDL instructions.
 const mirror=`revoke select on table public.forum_posts, public.forum_comments from anon;
 do $$declare relation_name text;begin
  if not exists(select 1 from pg_publication where pubname='supabase_realtime') then raise exception 'Local Realtime publication unavailable';end if;
  foreach relation_name in array array['forum_posts','forum_comments','study_room_posts','study_room_replies'] loop
   if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=relation_name) then execute format('alter publication supabase_realtime add table public.%I',relation_name);end if;
  end loop;
 end$$;`;
 const identity=f=>fs.readFileSync(path.join('db','prototypes','community-identity',f),'utf8');
 const prototype=[identity('live-assurance-helper-test-only.sql'),identity('core.sql'),identity('forum-moderation-permission.sql'),...['projection.sql','posting.sql','pagination.sql'].map(f=>fs.readFileSync(path.join('db','prototypes','forum-v2',f),'utf8')),identity('forum-identity-reveal.sql')].join('\n');
 const forumCutover=fs.readFileSync(path.join('db','prototypes','forum-v2','deny-legacy-test-only.sql'),'utf8');
 const studySql=['01-live-with-shared-username.sql','02-private-images-shared-username.sql','03-member-projection.sql','04-raw-cutover-test-only.sql'].map(f=>fs.readFileSync(path.join('db','prototypes','study-username',f),'utf8')).join('\n');
 const studyFixture=additiveOnly?'':studySql;
 const cutover=additiveOnly?'':forumCutover;
 const phaseAssertion=additiveOnly?`do $$begin if not has_table_privilege('authenticated','public.forum_posts','SELECT') or not has_table_privilege('authenticated','public.forum_posts','INSERT') or not has_table_privilege('authenticated','public.forum_comments','SELECT') then raise exception 'Additive compatibility raw baseline grants missing';end if;end$$;`:'';
 fs.writeFileSync(path.join(dir,fixture),[mirror,prototype,cutover,studyFixture,phaseAssertion].join('\n'),{flag:'wx'});
 console.log('FORUM NATIVE: start unique disposable fixture '+fixtureId+' (no hosted callback)');attemptedStart=true;await cmd(['start','--exclude','studio,imgproxy,postgres-meta,logflare,vector,supavisor']);
 console.log('FORUM NATIVE: services started; verify loopback URL');const status=JSON.parse((await cmd(['status','-o','json'])).stdout),api=new URL(status.API_URL);assert.ok(['localhost','127.0.0.1','[::1]'].includes(api.hostname),'Refuse hosted API');assert.ok(status.ANON_KEY&&status.SERVICE_ROLE_KEY);const url=api.origin;
 const admin=createClient(url,status.SERVICE_ROLE_KEY,options),anon=createClient(url,status.ANON_KEY,options);
 const account=async(role,name)=>{const client=createClient(url,status.ANON_KEY,options),email=randomUUID()+'@example.invalid',password='Local-'+randomUUID()+'-9!';const signup=ok(await client.auth.signUp({email,password,options:{data:{full_name:name}}}));assert.ok(signup.session);ok(await client.rpc('complete_onboarding',{requested_role:role==='admin'?'student':role,sace_number:role==='sace_tutor'?'TEST-SACE':'',policy_accepted:true,tutor_agreement_accepted:role==='sace_tutor'}));if(role==='student')ok(await client.auth.updateUser({data:{learner_study_profile:{grade:'Grade 11',subjects:['math']}}}));if(role==='admin')ok(await admin.from('users').update({role:'admin'}).eq('id',signup.user.id));return {client,id:signup.user.id,email,password,role};};
 const learner=await account('student','Learner A'),tutor=await account('sace_tutor','Tutor A'),parent=await account('parent','Parent A'),offender=await account('student','Same Name'),other=await account('student','Same Name'),moderator=await account('admin','Moderator A'),pending=await account('sace_tutor','Pending Tutor');
 ok(await admin.from('users').update({role:'sace_tutor',is_verified:true}).eq('id',tutor.id));ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true}).eq('user_id',tutor.id));
 const claim=async(actor,name)=>{assert.equal(ok(await actor.client.rpc('my_community_username_v1')).username,null);const response=ok(await actor.client.rpc('claim_community_username_v1',{p_username:name,p_expected_current:null}));assert.equal(response.ok,true);assert.equal(response.username,name);assert.equal(ok(await actor.client.rpc('my_community_username_v1')).username,name);actor.username=name;};
 assert.equal((await anon.rpc('my_community_username_v1')).error?.code,'42501');
 assert.equal((await pending.client.rpc('claim_community_username_v1',{p_username:'pending_owl'})).error?.code,'42501');
 assert.ok((await learner.client.rpc('forum_create_v2',{p_title:'Before username',p_body:'Cannot publish without a username',p_category:'General',p_university:null,p_request:randomUUID()})).error);
 for(const [actor,name] of [[learner,'learner_owl'],[tutor,'tutor_owl'],[parent,'parent_owl'],[offender,'same_name_one'],[other,'same_name_two'],[moderator,'review_owl']])await claim(actor,name);
 assert.equal(ok(await other.client.rpc('claim_community_username_v1',{p_username:'LEARNER_OWL',p_expected_current:other.username})).reason,'rename_cooldown');
 const newHandle=await account('student','Unclaimed synthetic account');assert.equal(ok(await newHandle.client.rpc('claim_community_username_v1',{p_username:'LEARNER_OWL',p_expected_current:null})).reason,'unavailable');
 if(additiveOnly){
  console.log('ADDITIVE COMPATIBILITY: legacy and new clients, loopback only');
  assert.equal((await anon.from('forum_posts').select('id').limit(1)).error?.code,'42501');
  const legacy=ok(await learner.client.from('forum_posts').insert({title:'Synthetic old-client discussion',body:'Disposable compatibility question',category:'General',university_tag:null,author_email:learner.email,author_name:'Learner A',author_id:learner.id,likes:0,liked_by:[],comment_count:0,is_flagged:false,is_removed:false,is_pinned:false,created_at:new Date().toISOString()}).select('id').single());
  const legacyComment=ok(await tutor.client.rpc('submit_forum_comment',{target_post:legacy.id,comment_text:'Synthetic old-client tutor reply',client_request_id:randomUUID()}));
  assert.ok(legacyComment);
  assert.ok(ok(await parent.client.from('forum_posts').select('id').eq('id',legacy.id)).some(x=>x.id===legacy.id));
  const safe=ok(await parent.client.rpc('forum_page_v2',{p_post:legacy.id}));assert.equal(safe[0].author_name,'learner_owl');assert.equal(Number(safe[0].comment_count),1);assert.ok(!('author_email' in safe[0]));
  const safeReply=ok(await parent.client.rpc('forum_reply_page_v2',{p_post:legacy.id}));assert.equal(safeReply[0].author_name,'tutor_owl');assert.ok(!('author_id' in safeReply[0])&&!('author_email' in safeReply[0]));
  const newPost=ok(await parent.client.rpc('forum_create_v2',{p_title:'Synthetic new API topic',p_body:'Compatible with older clients',p_category:'General',p_university:null,p_request:randomUUID()}));
  assert.ok(ok(await learner.client.from('forum_posts').select('id').eq('id',newPost.id)).some(x=>x.id===newPost.id));
  const newReply=ok(await tutor.client.rpc('forum_reply_v2',{p_post:newPost.id,p_body:'Synthetic new API reply',p_request:randomUUID()}));
  assert.ok(ok(await learner.client.from('forum_comments').select('id').eq('id',newReply.id)).some(x=>x.id===newReply.id));
  // Control: the mirrored pre-cutover raw publication really emits a synthetic event to an eligible signed-in subscriber.
  await parent.client.realtime.setAuth((await parent.client.auth.getSession()).data.session.access_token);
  let signal,observed,readyResolve,readyReject;const postCutoverEvents=[];const event=new Promise(resolve=>{signal=resolve;});const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
  const readyTimer=setTimeout(()=>readyReject(Error('Additive Realtime replication readiness unavailable')),20000);
  // A WebSocket join can precede replication readiness; use the confirmed system event.
  const ch=parent.client.channel('additive-compatibility-'+randomUUID()).on('system',{},payload=>{if(payload.extension==='postgres_changes'&&payload.status==='ok'){clearTimeout(readyTimer);readyResolve();}}).on('postgres_changes',{event:'INSERT',schema:'public',table:'forum_posts'},payload=>{if(payload.new?.title==='Synthetic realtime compatibility topic'){observed=payload.new.id;signal();}if(payload.new?.title==='Synthetic post-cutover control')postCutoverEvents.push(payload.new.id);});
  let eventTimer;
  try{
   ch.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'){clearTimeout(readyTimer);readyReject(Error('Additive Realtime subscription '+status));}});await ready;
   const sent=ok(await learner.client.rpc('forum_create_v2',{p_title:'Synthetic realtime compatibility topic',p_body:'Synthetic publication control',p_category:'General',p_university:null,p_request:randomUUID()}));
   await Promise.race([event,new Promise((_,reject)=>{eventTimer=setTimeout(()=>reject(Error('Expected local pre-cutover raw event did not arrive')),20000);})]);assert.equal(observed,sent.id);
   // Mirror the live Study Room publication and preserve membership in the old-client control.
   ok(await learner.client.rpc('join_study_room',{chosen_room:'math'}));ok(await other.client.rpc('join_study_room',{chosen_room:'math'}));
   await other.client.realtime.setAuth(ok(await other.client.auth.getSession()).session.access_token);
   const studyEvents=[];let studyReady,studyResolve,studyReject;
   const studyReadyPromise=new Promise((resolve,reject)=>{studyReady=resolve;studyReject=reject;});
   const studyEventPromise=new Promise(resolve=>{studyResolve=resolve;});
   const studyChannel=other.client.channel('study-old-'+randomUUID()).on('system',{},payload=>{if(payload.extension==='postgres_changes'&&payload.status==='ok')studyReady();}).on('postgres_changes',{event:'INSERT',schema:'public',table:'study_room_posts'},payload=>{if(payload.new?.title==='Legacy study publication control')studyResolve(payload.new.id);if(payload.new?.title==='Synthetic study after cutover')studyEvents.push(payload.new.id);});
   const studyTimeout=setTimeout(()=>studyReject(Error('Study Realtime readiness unavailable')),20000);
   let studyEventTimer;
   try{
    studyChannel.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')studyReject(Error('Study Realtime '+status));});
    await studyReadyPromise;clearTimeout(studyTimeout);
    const oldStudy=ok(await admin.from('study_room_posts').insert({room_id:'math',subject:'Mathematics',room_name:'Mathematics',author_id:learner.id,author_name:'Learner A',author_email:learner.email,type:'Note',title:'Legacy study publication control',body:'Disposable fixture',moderation_status:'approved',is_hidden:false,is_archived:false,request_id:randomUUID()}).select('id').single());
    assert.equal(await Promise.race([studyEventPromise,new Promise((_,reject)=>{studyEventTimer=setTimeout(()=>reject(Error('Expected old Study Realtime event did not arrive')),20000);})]),oldStudy.id);
    clearTimeout(studyEventTimer);
   // Keep the old browser tab and real subscription active across the local-only cutover.
   const {chromium}=require('playwright');const oldBrowser=await chromium.launch({headless:true});
   try{
    const oldTab=await oldBrowser.newPage({viewport:{width:320,height:900}});
    await oldTab.route(url+'/__legacy_forum_test',route=>route.fulfill({status:200,contentType:'text/html',body:'<html><body>Disposable legacy client</body></html>'}));
    await oldTab.goto(url+'/__legacy_forum_test');
    const bearer=(await parent.client.auth.getSession()).data.session.access_token;
    const oldRead=()=>oldTab.evaluate(async ({token,anonKey,legacyId})=>{const response=await fetch('/rest/v1/forum_posts?select=id,author_id,author_name,author_email&id=eq.'+legacyId,{headers:{Authorization:'Bearer '+token,apikey:anonKey}});const data=await response.json();return {status:response.status,containsIdentity:Array.isArray(data)&&data.some(x=>x.author_id&&x.author_email)};},{token:bearer,anonKey:status.ANON_KEY,legacyId:legacy.id});
    assert.deepEqual(await oldRead(),{status:200,containsIdentity:true},'Local legacy control confirmed');
    const oldStudyTab=await oldBrowser.newPage({viewport:{width:320,height:900}});
    await oldStudyTab.route(url+'/__legacy_study_test',route=>route.fulfill({status:200,contentType:'text/html',body:'<html><body>Disposable old study client</body></html>'}));
    await oldStudyTab.goto(url+'/__legacy_study_test');
    const studyBearer=ok(await other.client.auth.getSession()).session.access_token;
    const oldStudyRead=()=>oldStudyTab.evaluate(async ({token,anonKey,id})=>{const response=await fetch('/rest/v1/study_room_posts?select=id,author_id,author_name,body&id=eq.'+id,{headers:{Authorization:'Bearer '+token,apikey:anonKey}});const data=await response.json();return {status:response.status,containsIdentity:Array.isArray(data)&&data.some(x=>x.author_id&&x.author_name==='Learner A')};},{token:studyBearer,anonKey:status.ANON_KEY,id:oldStudy.id});
    assert.deepEqual(await oldStudyRead(),{status:200,containsIdentity:true},'Old joined Study member control confirmed');
    assert.ok(/^sb-community-[a-f0-9]{16}$/.test(fixtureId));assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname));
    const container='supabase_db_'+fixtureId;const inspect=await execute('docker',['inspect','--format','{{.Name}}',container]);assert.equal(inspect.stdout.trim(),'/'+container);
    await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c','begin;\n'+forumCutover+'\n'+studySql+"\nnotify pgrst, 'reload schema';\ncommit;"],{timeout:30000,maxBuffer:1048576});
    const after=await oldRead();assert.ok([401,403].includes(after.status));assert.equal(after.containsIdentity,false);
    const studyAfter=await oldStudyRead();assert.ok([401,403].includes(studyAfter.status));assert.equal(studyAfter.containsIdentity,false);
    const pub=await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-tA','-c',"select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('forum_posts','forum_comments','study_room_posts','study_room_replies')"]);assert.equal(pub.stdout.trim(),'0');
    let readyStudy;for(let attempt=0;attempt<20;attempt++){readyStudy=await other.client.rpc('study_post_page_v1',{p_room:'math'});if(!readyStudy.error)break;if(readyStudy.error.code!=='PGRST202')throw Error('Study safe projection unavailable: '+readyStudy.error.message);await new Promise(resolve=>setTimeout(resolve,500));}ok(readyStudy);
    const published=ok(await admin.rpc('submit_study_content',{actor_id:learner.id,action_name:'posts',payload:{room_id:'math',type:'Note',title:'Synthetic study after cutover',body:'Safe new study post',request_id:randomUUID()}}));assert.equal(published.status,'approved');
    const safeStudy=ok(await other.client.rpc('study_post_page_v1',{p_room:'math'}));
    for(const id of [oldStudy.id,published.id]){const row=safeStudy.find(x=>x.id===id);assert.equal(row.author_name,'learner_owl');assert.ok(!('author_id' in row)&&!('author_email' in row));}
    assert.equal(ok(await admin.from('study_room_posts').select('author_name').eq('id',oldStudy.id).single()).author_name,'Learner A');
    const newAfter=ok(await learner.client.rpc('forum_create_v2',{p_title:'Synthetic post-cutover control',p_body:'Safe new post',p_category:'General',p_university:null,p_request:randomUUID()}));
    await new Promise(resolve=>setTimeout(resolve,2500));assert.deepEqual(postCutoverEvents,[]);assert.deepEqual(studyEvents,[]);
    const projected=ok(await parent.client.rpc('forum_page_v2',{p_post:newAfter.id}));assert.equal(projected[0].author_name,'learner_owl');assert.ok(!('author_email' in projected[0])&&!('author_id' in projected[0]));
    console.log('PASS: old Forum and Study mobile tabs and actual raw subscriptions denied new identity after coordinated local cutover; all four raw publications removed, safe APIs operational, legacy names untouched.');
   }finally{await oldBrowser.close();}
   }finally{clearTimeout(studyTimeout);clearTimeout(studyEventTimer);await other.client.removeChannel(studyChannel);}
  }finally{clearTimeout(readyTimer);clearTimeout(eventTimer);await parent.client.removeChannel(ch);}
  console.log('PASS: actual disposable additive phase preserves old signed-in reads/post/comments and raw subscription, new username APIs and no anonymous SELECT. No production data or provider calls.');return;
 }
  for(const client of [anon,learner.client,tutor.client,parent.client,moderator.client]){for(const table of ['forum_posts','forum_comments']){assert.equal((await client.from(table).select('author_email').limit(1)).error?.code,'42501');assert.equal((await client.from(table).insert({id:randomUUID()})).error?.code,'42501');assert.equal((await client.from(table).update({id:randomUUID()}).eq('id',randomUUID())).error?.code,'42501');}assert.equal((await client.rpc('submit_forum_comment',{target_post:randomUUID(),comment_text:'Legacy raw access',client_request_id:randomUUID()})).error?.code,'42501');}
 // Local Realtime after the cutover: explicit absence of publication verified in migration, and no raw event reaches a signed-in subscriber.
 await parent.client.realtime.setAuth((await parent.client.auth.getSession()).data.session.access_token);
 const rawEvents=[];let denied=false;const rawChannel=parent.client.channel('cutover-raw-'+randomUUID()).on('postgres_changes',{event:'INSERT',schema:'public',table:'forum_posts'},payload=>rawEvents.push(payload.new?.id));
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Cutover Realtime handshake timed out')),10000);rawChannel.subscribe((status)=>{if(status==='SUBSCRIBED'){clearTimeout(timer);resolve();}else if(status==='CHANNEL_ERROR'){denied=true;clearTimeout(timer);resolve();}else if(status==='TIMED_OUT'){clearTimeout(timer);reject(Error('Cutover Realtime handshake timed out'));}});});
  ok(await other.client.rpc('forum_create_v2',{p_title:'Synthetic cutover raw event control',p_body:'Username API posting must not broadcast raw identity',p_category:'General',p_university:null,p_request:randomUUID()}));
  await new Promise(resolve=>setTimeout(resolve,1500));assert.deepEqual(rawEvents,[]);
  console.log('PASS: native raw forum Realtime publication removed and no signed-in raw INSERT delivery (subscription '+(denied?'denied':'no payload')+').');
 }finally{await parent.client.removeChannel(rawChannel);}
  assert.equal((await anon.rpc('forum_list_v2')).error?.code,'42501');assert.equal((await pending.client.rpc('forum_list_v2')).error?.code,'42501');
 const args={p_title:'How do I apply to university?',p_body:'I would like official application guidance.',p_category:'University Questions',p_university:null,p_request:randomUUID()};
 const post=ok(await learner.client.rpc('forum_create_v2',args));assert.equal(post.duplicate,false);assert.equal(ok(await learner.client.rpc('forum_create_v2',args)).duplicate,true);
 assert.ok((await learner.client.rpc('forum_create_v2',{...args,p_request:randomUUID(),p_body:'Email me at synthetic@example.invalid'})).error);
 const reply=async(actor,body)=>ok(await actor.client.rpc('forum_reply_v2',{p_post:post.id,p_body:body,p_request:randomUUID()}));
 const helpful=await reply(tutor,'A tutor volunteers guidance at https://example.invalid/applications.');const harmful=await reply(offender,'Synthetic inappropriate reply for review.');const sameNameHelpful=await reply(other,'A constructive answer by a different account.');
 for(const actor of [learner,tutor,parent]){const rows=ok(await actor.client.rpc('forum_list_v2'));const row=rows.find(x=>x.id===post.id);assert.equal(row.author_name,'learner_owl');assert.equal(Number(row.comment_count),3);assert.equal('author_email' in row,false);assert.equal('author_id' in row,false);assert.equal('liked_by' in row,false);const rs=ok(await actor.client.rpc('forum_replies_v2',{p_post:post.id}));assert.equal(rs.find(x=>x.id===helpful.id).author_name,'tutor_owl');assert.equal(rs.find(x=>x.id===harmful.id).author_name,'same_name_one');assert.ok(rs.every(x=>!('author_email' in x)&&!('author_id' in x)&&!('liked_by' in x)));}
 assert.deepEqual(ok(await parent.client.rpc('forum_set_like_v2',{p_kind:'reply',p_id:helpful.id,p_liked:true})),{liked:true,likes:1});assert.deepEqual(ok(await parent.client.rpc('forum_set_like_v2',{p_kind:'reply',p_id:helpful.id,p_liked:true})),{liked:true,likes:1});
 const reporting={p_kind:'reply',p_id:harmful.id,p_reason:'harassment',p_details:'Disposable report'};assert.deepEqual(ok(await parent.client.rpc('report_forum_item_v2',reporting)),{received:true,duplicate:false});assert.deepEqual(ok(await parent.client.rpc('report_forum_item_v2',reporting)),{received:true,duplicate:true});
 assert.equal((await parent.client.rpc('forum_moderation_queue_v2')).error?.code,'42501');const queue=ok(await moderator.client.rpc('forum_moderation_queue_v2'));const r=queue.find(x=>x.target_id===harmful.id);assert.ok(r.target_account_ref);assert.notEqual(r.target_account_ref,offender.id);assert.notEqual(r.target_account_ref,other.id);assert.equal(r.target_username,offender.username);assert.ok(!('target_author_id' in r)&&!('target_author_name' in r));offender.accountRef=r.target_account_ref;
 const forumStaff=await account('parent','Synthetic forum staff'),studyStaff=await account('parent','Synthetic study staff');
 const setDuty=(actor,permissions,enabled,version)=>moderator.client.rpc('set_staff_account',{p_email:actor.email,p_permissions:permissions,p_enabled:enabled,p_expected_version:version});
 assert.equal(ok(await setDuty(forumStaff,['forum_moderation'],true,0)),true);
 assert.equal(ok(await setDuty(studyStaff,['study_moderation'],true,0)),true);
 const scopedQueue=ok(await forumStaff.client.rpc('forum_moderation_queue_v2'));assert.equal(scopedQueue.find(x=>x.report_id===r.report_id).target_account_ref,offender.accountRef);
 assert.equal((await studyStaff.client.rpc('forum_moderation_queue_v2')).error?.code,'42501');
 assert.deepEqual(ok(await forumStaff.client.from('users').select('id').eq('id',offender.id)),[]);
 assert.equal((await forumStaff.client.rpc('forum_suspended_members_v2')).error?.code,'42501');
 assert.equal((await forumStaff.client.rpc('forum_membership_action_v2',{p_report:r.report_id,p_action:'suspend',p_reason:'Synthetic unauthorized suspension'})).error?.code,'42501');
 const revealArgs={p_report:r.report_id,p_purpose:'safeguarding',p_justification:'Synthetic safeguarding review'};
 assert.equal((await forumStaff.client.rpc('reveal_forum_report_identity_v1',revealArgs)).error?.code,'42501');
 const envFile=path.join(root,'edge.env');fs.writeFileSync(envFile,'SMARTBRIDGE_LOCAL_TEST=true\nAPP_BASE_URL=http://127.0.0.1:5173\n');
 worker=spawn(cli,['functions','serve','--env-file',envFile,'--workdir',root],{stdio:'ignore'});
 await require('./native-study-username-fixture.cjs')({url,anonKey:status.ANON_KEY,learner,tutor,parent,offender,other,moderator,newHandle,forumStaff,studyStaff,forumReport:r,admin,options,createClient,ok,account});
 assert.equal(ok(await setDuty(forumStaff,['forum_moderation'],false,1)),true);
 assert.equal((await forumStaff.client.rpc('forum_moderation_queue_v2')).error?.code,'42501');
 assert.equal((await parent.client.rpc('reveal_forum_report_identity_v1',revealArgs)).error?.code,'42501');assert.equal((await moderator.client.rpc('reveal_forum_report_identity_v1',revealArgs)).error?.code,'42501');
 const decision={p_report:r.report_id,p_decision:'removed',p_reason:'Synthetic moderator review'};assert.equal((await parent.client.rpc('decide_forum_report_v2',decision)).error?.code,'42501');assert.equal(ok(await moderator.client.rpc('decide_forum_report_v2',decision)),true);
 const remaining=ok(await parent.client.rpc('forum_replies_v2',{p_post:post.id}));assert.deepEqual(remaining.map(x=>x.id).sort(),[helpful.id,sameNameHelpful.id].sort());assert.ok(ok(await parent.client.rpc('forum_list_v2')).some(x=>x.id===post.id));
 assert.equal(ok(await moderator.client.rpc('forum_membership_action_v2',{p_report:r.report_id,p_action:'suspend',p_reason:'Reviewed harmful reply'})),true);assert.equal((await offender.client.rpc('forum_list_v2')).error?.code,'42501');assert.ok(ok(await other.client.rpc('forum_list_v2')).length>0);assert.equal(ok(await moderator.client.rpc('forum_suspended_members_v2'))[0].target_account_ref,offender.accountRef);
 assert.equal(ok(await moderator.client.rpc('forum_membership_action_v2',{p_report:r.report_id,p_action:'restore',p_reason:'Synthetic reviewed restoration'})),true);assert.ok(ok(await offender.client.rpc('forum_list_v2')).length>0);
 ok(await admin.from('forum_comments').update({is_flagged:true,flag_reason:'Synthetic legacy flag'}).eq('id',sameNameHelpful.id));assert.equal((await parent.client.rpc('forum_legacy_flags_v2')).error?.code,'42501');const legacy=ok(await moderator.client.rpc('forum_legacy_flags_v2')).find(x=>x.id===sameNameHelpful.id);assert.equal(legacy.kind,'reply');assert.equal(legacy.username,other.username);assert.ok(legacy.account_ref);assert.notEqual(legacy.account_ref,other.id);assert.notEqual(legacy.account_ref,offender.accountRef);assert.ok(!('author_email' in legacy)&&!('author_id' in legacy));assert.equal(ok(await moderator.client.rpc('forum_resolve_legacy_flag_v2',{p_kind:'reply',p_id:sameNameHelpful.id,p_decision:'dismiss',p_reason:'Synthetic historical flag review'})),true);assert.ok(!ok(await moderator.client.rpc('forum_legacy_flags_v2')).some(x=>x.id===sameNameHelpful.id));assert.ok(ok(await parent.client.rpc('forum_replies_v2',{p_post:post.id})).some(x=>x.id===sameNameHelpful.id));
 if(process.env.FORUM_NATIVE_BROWSER==='1')await require('./native-forum-browser-fixture.cjs')({url,anonKey:status.ANON_KEY,learner,tutor,parent,offender,other,moderator,ok,fixtureAdmin:admin,switchFirst:newHandle,switchSecond:await account('student','Disposable unclaimed account switch')});
 // Long-thread pagination uses disposable synthetic fixture rows only, not provider APIs.
 const pagePost=ok(await learner.client.rpc('forum_create_v2',{p_title:'Synthetic long discussion',p_body:'Disposable pagination fixture',p_category:'General',p_university:null,p_request:randomUUID()}));
 const older='2026-12-02T00:00:00Z';const synthetic=Array.from({length:125},(_,i)=>({post_id:pagePost.id,body:'Synthetic reply '+(i+1),author_id:tutor.id,author_email:tutor.email,author_name:'Tutor A',created_at:i===0?null:older,is_hidden:i===124,is_removed:i===123}));
 ok(await admin.from('forum_comments').insert(synthetic));
 const firstPage=ok(await parent.client.rpc('forum_reply_page_v2',{p_post:pagePost.id,p_limit:51}));assert.equal(firstPage.length,51);const cursor=firstPage[49];
 const fresh=ok(await tutor.client.rpc('forum_reply_v2',{p_post:pagePost.id,p_body:'New voluntary guidance while paging',p_request:randomUUID()}));
 const secondPage=ok(await parent.client.rpc('forum_reply_page_v2',{p_post:pagePost.id,p_limit:51,p_before_at:cursor.sort_at,p_before_id:cursor.id}));assert.ok(secondPage.every(row=>!firstPage.slice(0,50).some(x=>x.id===row.id)));assert.ok(!secondPage.some(x=>x.id===fresh.id));
 const firstAfter=ok(await parent.client.rpc('forum_reply_page_v2',{p_post:pagePost.id,p_limit:51}));assert.equal(firstAfter[0].id,fresh.id);assert.equal(firstAfter[0].author_name,'tutor_owl');assert.ok(!('author_email' in firstAfter[0]));
 const selectedPost=ok(await parent.client.rpc('forum_page_v2',{p_post:pagePost.id,p_limit:1}));assert.equal(selectedPost[0].id,pagePost.id);assert.equal(Number(selectedPost[0].comment_count),124);
 assert.equal((await anon.rpc('forum_page_v2')).error?.code,'42501');assert.equal((await pending.client.rpc('forum_reply_page_v2',{p_post:pagePost.id})).error?.code,'42501');
 console.log('PASS: native long-thread bounded pages, fresh reply and stable cursor, hidden/removed content excluded, member gate.');
 // Legacy item identity and lifecycle regressions: only local synthetic accounts/records.
 const orphan=ok(await admin.from('forum_posts').insert({title:'Synthetic orphan discussion',body:'Legacy author unavailable',category:'General',author_id:null,author_email:'orphan@example.invalid',author_name:'Old client name',is_removed:false,is_hidden:false}).select('id').single());
 const invalid=await account('student','Invalid Name Fixture');
 ok(await admin.from('users').update({full_name:'not-a-name@example.invalid'}).eq('id',invalid.id));
 const badName=ok(await admin.from('forum_posts').insert({title:'Synthetic invalid name',body:'Legacy invalid identity',category:'General',author_id:invalid.id,author_email:invalid.email,author_name:'Untrusted client name',is_removed:false,is_hidden:false}).select('id').single());
 const orphanReply=ok(await admin.from('forum_comments').insert({post_id:pagePost.id,body:'Legacy orphan reply',author_id:null,author_email:'orphan@example.invalid',author_name:'Unverified legacy name',is_removed:false,is_hidden:false}).select('id').single());
 for(const id of [orphan.id,badName.id]){assert.deepEqual(ok(await parent.client.rpc('forum_page_v2',{p_post:id})),[]);assert.ok((await parent.client.rpc('forum_reply_v2',{p_post:id,p_body:'Unavailable',p_request:randomUUID()})).error);assert.ok((await parent.client.rpc('forum_set_like_v2',{p_kind:'post',p_id:id,p_liked:true})).error);}
 assert.ok(!ok(await parent.client.rpc('forum_reply_page_v2',{p_post:pagePost.id})).some(x=>x.id===orphanReply.id));
 assert.equal(Number(ok(await parent.client.rpc('forum_page_v2',{p_post:pagePost.id,p_limit:1}))[0].comment_count),124);
 assert.ok((await invalid.client.rpc('forum_create_v2',{p_title:'Invalid name',p_body:'Not eligible',p_category:'General',p_university:null,p_request:randomUUID()})).error);
 // A separate disposable learner creates one reply, is reported and suspended, then its Auth account is deleted.
 // Revoke new audit actor linkage without obstructing legitimate account erasure or fabricating a public name.
 const retiring=await account('student','Synthetic retiring account');await claim(retiring,'retiring_owl');
 const retiringReply=ok(await retiring.client.rpc('forum_reply_v2',{p_post:pagePost.id,p_body:'Synthetic lifecycle proof',p_request:randomUUID()}));
 ok(await parent.client.rpc('report_forum_item_v2',{p_kind:'reply',p_id:retiringReply.id,p_reason:'other',p_details:'Disposable moderation evidence'}));
 const retiringReport=ok(await moderator.client.rpc('forum_moderation_queue_v2')).find(x=>x.target_id===retiringReply.id);assert.equal(retiringReport.target_username,retiring.username);assert.notEqual(retiringReport.target_account_ref,retiring.id);
 assert.equal(ok(await moderator.client.rpc('decide_forum_report_v2',{p_report:retiringReport.report_id,p_decision:'removed',p_reason:'Synthetic lifecycle decision'})),true);
 assert.equal(ok(await moderator.client.rpc('forum_membership_action_v2',{p_report:retiringReport.report_id,p_action:'suspend',p_reason:'Synthetic lifecycle suspension'})),true);
 ok(await admin.auth.admin.deleteUser(retiring.id));
 assert.ok(!ok(await moderator.client.rpc('forum_suspended_members_v2')).some(x=>x.target_account_ref===retiringReport.target_account_ref));
 assert.ok(!ok(await parent.client.rpc('forum_reply_page_v2',{p_post:pagePost.id})).some(x=>x.id===retiringReply.id));
 assert.equal(ok(await admin.from('forum_comments').select('author_id').eq('id',retiringReply.id).single()).author_id,null);
 console.log('PASS: native legacy unlinked and invalid names hidden without deletion, named posts retained, moderation exact, disposable Auth account deletion does not strand forum suspension FKs.');
 console.log('PASS: native isolated forum Auth/REST shared username participation, private projection, legacy raw reads/writes denied, exact same-name report, moderation, suspension/restoration and idempotent likes. No external providers.');
}finally{worker?.kill('SIGTERM');console.log('FORUM NATIVE: stop disposable services');if(attemptedStart)try{assert.ok(/^sb-community-[a-f0-9]{16}$/.test(fixtureId)&&path.basename(root).startsWith('smartbridge-forum-native-'));await cmd(['stop','--project-id',fixtureId,'--no-backup']);}catch{}fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(clean(e.message));process.exitCode=1;});
