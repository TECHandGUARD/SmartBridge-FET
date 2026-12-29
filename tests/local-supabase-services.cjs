// Real, disposable Auth/PostgREST/Storage/Edge services on the CI runner only.
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {execFile,spawn}=require('node:child_process');const {promisify}=require('node:util');
const {randomUUID}=require('node:crypto');const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const execute=promisify(execFile);const root=fs.mkdtempSync(path.join(os.tmpdir(),'smartbridge-services-'));
const cli=process.env.SUPABASE_TEST_CLI||'supabase';let worker;
const clean=text=>String(text).replace(/[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g,'[redacted]').split('\n').filter(line=>!/key|secret|token|password/i.test(line)).slice(-25).join('\n');
async function command(args){try{return await execute(cli,[...args,'--workdir',root],{maxBuffer:20*1024*1024,timeout:600000});}catch(error){throw new Error('Local Supabase command failed: '+clean(error.stderr));}}
function localOnly(url){const parsed=new URL(url);assert.ok(['localhost','127.0.0.1','[::1]'].includes(parsed.hostname),'Refuse any hosted test target');return parsed.origin;}
function ok(result){if(result.error)throw new Error('Local API request failed: '+result.error.message);return result.data;}
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
(async()=>{try{
 fs.cpSync(path.resolve('supabase'),path.join(root,'supabase'),{recursive:true});
 const fixturePdf=Buffer.from('%PDF-1.4\nSynthetic reference only\n%%EOF');
 const fixtureHash=require('node:crypto').createHash('sha256').update(fixturePdf).digest('hex');
 const isolatedMigration=path.join(root,'supabase/migrations/20261229080000_upcoming_restricted_legal_references.sql');
 const originalMigration=fs.readFileSync(isolatedMigration,'utf8');
 const manifestHashes=originalMigration.match(/when '[^']+' then '[a-f0-9]{64}'/g);
 assert.equal(manifestHashes.length,5,'Exact release manifest must have five hashes');
 fs.writeFileSync(isolatedMigration,originalMigration.replace(/(when '[^']+' then ')[a-f0-9]{64}(')/g,(match,before,after)=>before+fixtureHash+after));
 const config=path.join(root,'supabase/config.toml');
 fs.appendFileSync(config,'\n[db]\nmajor_version = 17\n[auth]\nsite_url = "http://127.0.0.1:5173"\n[auth.email]\nenable_confirmations = false\n[analytics]\nenabled = false\n[studio]\nenabled = false\n');
 await command(['start','--exclude','studio,imgproxy,postgres-meta,logflare,vector,supavisor']);
 const status=JSON.parse((await command(['status','-o','json'])).stdout);
 const url=localOnly(status.API_URL);assert.ok(status.ANON_KEY&&status.SERVICE_ROLE_KEY,'Local legacy test keys required');
 const admin=createClient(url,status.SERVICE_ROLE_KEY,options);
 async function account(role){const client=createClient(url,status.ANON_KEY,options);const email=randomUUID()+'@example.invalid';const password='Local-'+randomUUID()+'-9!';
  const signup=ok(await client.auth.signUp({email,password,options:{data:{role:'admin',full_name:'Disposable '+role}}}));
  assert.ok(signup.session,'Local signup must create a session');
  const profile=ok(await client.from('users').select('role,is_super_admin').eq('id',signup.user.id).single());
  assert.equal(profile.role,'user');assert.equal(profile.is_super_admin,false);
  ok(await client.rpc('complete_onboarding',{requested_role:role,sace_number:role==='sace_tutor'?'TEST-SACE':'',university_name:role==='student_tutor'?'Synthetic University':'',student_number:role==='student_tutor'?'SYNTHETIC-123':'',policy_accepted:true,tutor_agreement_accepted:['sace_tutor','student_tutor'].includes(role)}));
  return {client,id:signup.user.id,email,token:signup.session.access_token};}
 const student=await account('student'),other=await account('student'),parent=await account('parent'),tutor=await account('sace_tutor');
 const studyProfile={grade:'Grade 11',subjects:['math','phsc']};
 ok(await student.client.auth.updateUser({data:{learner_study_profile:studyProfile}}));
 assert.deepEqual(ok(await student.client.auth.getUser()).user.user_metadata.learner_study_profile,studyProfile);
 assert.equal(ok(await other.client.auth.getUser()).user.user_metadata.learner_study_profile,undefined);
 const accountProjection='id,role,is_super_admin,onboarding_complete,is_active,is_verified,is_premium,trial_started_at,full_name,created_at';
 const accountRow=ok(await student.client.from('users').select(accountProjection).eq('id',student.id).single());
 assert.equal(accountRow.id,student.id);assert.equal(accountRow.role,'student');assert.deepEqual(Object.keys(accountRow).sort(),accountProjection.split(',').sort());
 assert.deepEqual(ok(await other.client.from('users').select(accountProjection).eq('id',student.id)),[]);
 console.log('PASS: real Auth signup, protected metadata, onboarding and REST account isolation');
 ok(await admin.from('users').update({role:'sace_tutor',is_verified:true}).eq('id',tutor.id));
 const profile=ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true,subjects:['Mathematics'],hourly_rate:100}).eq('user_id',tutor.id).select('id').single());
 const profileEditorFields='id,user_id,bio,avatar_url,subjects,grades,sace_number,qualifications,specializations,teaching_languages,institution,study_field,study_year,session_price_per_hour,group_session_price,hourly_rate,subject_rates,offers_free_intro,is_verified,metadata,updated_at';
 const editorProfile=ok(await tutor.client.from('tutor_profiles').select(profileEditorFields).eq('user_id',tutor.id).single());
 assert.equal(editorProfile.id,profile.id);assert.equal(editorProfile.user_id,tutor.id);assert.deepEqual(Object.keys(editorProfile).sort(),profileEditorFields.split(',').sort());
 assert.deepEqual(ok(await other.client.from('tutor_profiles').select(profileEditorFields).eq('user_id',tutor.id)),[]);
 console.log('PASS: exact own tutor editor projection and unrelated account denial');


 // A signed-in administrator can manage grants without exposing the allowlist to tutors.
 const operator=await account('student');
 ok(await admin.from('users').update({role:'admin'}).eq('id',operator.id));
 const featureKey='opportunities-http-'+randomUUID();
 const toggle=ok(await operator.client.from('feature_toggles').insert({
  feature_key:featureKey,label:'Opportunities test',is_enabled:false,enabled_for_emails:[tutor.email],
 }).select('id').single());
 async function effectiveAccess(client) {
  return ok(await client.rpc('my_feature_access')).find(flag=>flag.feature_key===featureKey);
 }
 assert.deepEqual(Object.keys(await effectiveAccess(tutor.client)).sort(),['feature_key','is_enabled','locked_message']);
 assert.equal((await effectiveAccess(tutor.client)).is_enabled,true);
 assert.equal((await effectiveAccess(other.client)).is_enabled,false);
 assert.deepEqual(ok(await tutor.client.from('feature_toggles').select('enabled_for_emails').eq('id',toggle.id)),[]);
 const anonymousAccess=await createClient(url,status.ANON_KEY,options).rpc('my_feature_access');
 assert.ok(anonymousAccess.error,'Anonymous feature access must be denied');
 ok(await operator.client.from('feature_toggles').update({
  is_enabled:true,disabled_for_emails:[tutor.email],
 }).eq('id',toggle.id).select('id').single());
 assert.equal((await effectiveAccess(tutor.client)).is_enabled,false);
 ok(await operator.client.from('feature_toggles').update({
  is_enabled:false,enabled_for_emails:[],disabled_for_emails:[],
 }).eq('id',toggle.id).select('id').single());
 assert.equal((await effectiveAccess(tutor.client)).is_enabled,false);
 console.log('PASS: real Auth sessions apply administrator grants, blocks, and revocations without exposing override emails');

 // Admin overrides are evaluated independently of subscription entitlement.
 const setOpportunityFlag=async (enabled,allow=[],deny=[]) => ok(await operator.client
  .from('feature_toggles').upsert({feature_key:'opportunities',label:'Student Opportunities',
   is_enabled:enabled,enabled_for_emails:allow,disabled_for_emails:deny},{onConflict:'feature_key'}).select('id').single());
 const opportunityEnabled=async (account) => ok(await account.client.rpc('my_feature_access'))
  .find(row=>row.feature_key==='opportunities')?.is_enabled;
 const upcomingFixture=Buffer.from('%PDF-1.4\nSynthetic reference only\n%%EOF');
 const upcomingKeys=['terms_parent','guardian_consent','indemnity_parent','indemnity_student','indemnity_tutor'];
 const upcomingRows=upcomingKeys.map(doc_key=>({doc_key,version:'2.2',title:'Synthetic upcoming '+doc_key,publication_date:'2020-01-01',pdf_base64:upcomingFixture.toString('base64'),sha256:require('node:crypto').createHash('sha256').update(upcomingFixture).digest('hex')}));
 const fixtureCatalogue=[...upcomingKeys,'privacy_student','privacy_service_addendum','terms_service','refund_policy'];
 const audienceFor=key=>key==='indemnity_tutor'?'tutor':key==='indemnity_student'?'student':upcomingKeys.includes(key)?'parent':'public';
 const existingFixtureKeys=ok(await admin.from('legal_documents').select('doc_key').in('doc_key',fixtureCatalogue)).map(row=>row.doc_key);
 const missingFixtureKeys=fixtureCatalogue.filter(key=>!existingFixtureKeys.includes(key));
 console.log('Disposable upcoming legal catalogue missing seeded keys:',missingFixtureKeys.join(', ')||'none');
 for(const doc_key of missingFixtureKeys)ok(await admin.from('legal_documents').insert({doc_key,title:'Synthetic blank '+doc_key,content:'Disposable fictional reference only',version:'fixture-1',audience:audienceFor(doc_key),is_published:true,contains_personal_information:false}));
 for(const doc_key of fixtureCatalogue)ok(await admin.from('legal_documents').update({is_published:true,audience:audienceFor(doc_key),contains_personal_information:false}).eq('doc_key',doc_key));
 const catalogCheck=ok(await admin.from('legal_documents').select('doc_key,audience,is_published,contains_personal_information').in('doc_key',fixtureCatalogue));
 assert.equal(catalogCheck.length,9,'Synthetic catalogue must contain nine required rows');
 assert.ok(catalogCheck.every(d=>d.is_published&&!d.contains_personal_information&&d.audience===audienceFor(d.doc_key)),'Synthetic catalogue must match all audience predicates');
 assert.ok((await admin.from('upcoming_legal_reference_release').update({ready:true}).eq('singleton',true)).error,'Incomplete set must not activate');
 ok(await admin.from('upcoming_restricted_references').insert(upcomingRows));
 assert.deepEqual(ok(await parent.client.from('upcoming_restricted_references').select('doc_key')),[]);
 ok(await admin.from('legal_documents').update({is_published:false}).eq('doc_key','terms_parent'));
 assert.ok((await admin.from('upcoming_legal_reference_release').update({ready:true}).eq('singleton',true)).error,'Missing current catalogue publication blocks release');
 ok(await admin.from('legal_documents').update({is_published:true}).eq('doc_key','terms_parent'));
 ok(await admin.from('upcoming_legal_reference_release').update({ready:true}).eq('singleton',true));
 for(const [client,keys] of [[parent.client,upcomingKeys.slice(0,3)],[student.client,['indemnity_student']],[tutor.client,['indemnity_tutor']]]){
  const refs=ok(await client.from('upcoming_restricted_references').select('doc_key,pdf_base64'));
  assert.deepEqual(refs.map(r=>r.doc_key).sort(),keys.sort());
  assert.ok(refs.every(r=>Buffer.from(r.pdf_base64,'base64').equals(upcomingFixture)));
 }
 ok(await admin.from('upcoming_restricted_references').delete().eq('doc_key','indemnity_tutor'));
 assert.equal(ok(await admin.from('upcoming_legal_reference_release').select('ready').single()).ready,false);
 assert.deepEqual(ok(await tutor.client.from('upcoming_restricted_references').select('doc_key')),[]);
 ok(await admin.from('upcoming_restricted_references').delete().in('doc_key',upcomingKeys));
 const directory=ok(await admin.from('university_directory')
  .insert({name:'Disposable test university',url:'https://example.invalid',is_active:true}).select('id').single());
 const readDirectory=async (account) => ok(await account.client.from('university_directory').select('id').eq('id',directory.id));
 const pendingTutor=await account('sace_tutor');
 await setOpportunityFlag(false,[tutor.email,pendingTutor.email]);
 assert.equal(await opportunityEnabled(tutor),true);
 assert.equal(await opportunityEnabled(student),false);
 assert.equal(await opportunityEnabled(pendingTutor),false);
 assert.deepEqual(ok(await tutor.client.from('feature_toggles').select('feature_key')),[]);
 assert.deepEqual(await readDirectory(tutor),[directory]);
 ok(await admin.from('users').update({trial_started_at:new Date(Date.now()-4*86400000).toISOString()}).eq('id',tutor.id));
 assert.deepEqual(await readDirectory(tutor),[]);
 const paidAccess=ok(await admin.from('subscriptions').insert({user_id:tutor.id,user_email:tutor.email,plan:'premium',
  status:'active',start_date:'2000-01-01',end_date:'2099-12-31',metadata:{product:'tutor_pro'}}).select('id').single());
 assert.deepEqual(await readDirectory(tutor),[directory]);
 await setOpportunityFlag(true,[tutor.email],[tutor.email]);
 assert.equal(await opportunityEnabled(tutor),false);
 assert.deepEqual(await readDirectory(tutor),[]);
 await setOpportunityFlag(true);
 assert.equal(await opportunityEnabled(tutor),true);
 assert.deepEqual(await readDirectory(tutor),[directory]);
 ok(await admin.from('subscriptions').delete().eq('id',paidAccess.id));
 ok(await admin.from('users').update({trial_started_at:new Date().toISOString()}).eq('id',tutor.id));
 console.log('PASS: real Auth, administration, private overrides, role bounds, Premium dates and catalogue RLS');

 // Presentations use real authenticated REST and private account ownership.
 const deckContent={theme:'forest',show_author:true,slides:[{title:'Fractions',body:'Compare values',notes:'Private tutor notes',layout:'content'}]};
 const deck=ok(await tutor.client.from('presentation_decks').insert({title:'Private lesson slides',content:deckContent}).select('*').single());
 assert.equal(deck.owner_id,tutor.id);assert.equal(deck.revision,1);
 assert.deepEqual(ok(await parent.client.from('presentation_decks').select('*').eq('id',deck.id)),[]);
 assert.ok((await student.client.from('presentation_decks').insert({title:'Unauthorized slides',content:deckContent})).error);
 const changed=ok(await tutor.client.from('presentation_decks').update({title:'Revised lesson slides'}).eq('id',deck.id).eq('revision',1).select('*').single());assert.equal(changed.revision,2);
 assert.equal(ok(await tutor.client.from('presentation_decks').update({title:'Stale overwrite'}).eq('id',deck.id).eq('revision',1).select('*').maybeSingle()),null);
 console.log('PASS: real presentation saves, private notes, author isolation and optimistic revision checks');

 // Adult meetings use the real Auth/PostgREST and RLS services, independently of payments.
 const meetingArgs={meeting_title:'Local parent support',meeting_purpose:'parent_support',meeting_agenda:'Private support discussion',scheduled_start:new Date(Date.now()-60000).toISOString(),duration_minutes:30,invite_emails:[parent.email],client_request_id:randomUUID()};
 const meetingId=ok(await tutor.client.rpc('create_virtual_meeting',meetingArgs));
 assert.equal(ok(await tutor.client.rpc('create_virtual_meeting',meetingArgs)),meetingId);
 assert.ok((await parent.client.rpc('create_virtual_meeting',{...meetingArgs,client_request_id:randomUUID()})).error);
 assert.ok((await student.client.rpc('virtual_meeting_details',{meeting_key:meetingId})).error);
 assert.equal(ok(await parent.client.rpc('virtual_meeting_details',{meeting_key:meetingId})).can_join,false);
 ok(await parent.client.rpc('respond_virtual_meeting',{meeting_key:meetingId,decision:'accepted'}));
 assert.equal(ok(await parent.client.rpc('join_virtual_meeting',{meeting_key:meetingId})).can_join,true);
 assert.ok(ok(await parent.client.rpc('virtual_meeting_details',{meeting_key:meetingId})).participants.find(p=>p.user_id===parent.id).first_joined_at);
 const earlyMeeting=ok(await tutor.client.rpc('create_virtual_meeting',{...meetingArgs,scheduled_start:new Date(Date.now()+60000).toISOString(),client_request_id:randomUUID()}));
 assert.ok((await parent.client.rpc('join_virtual_meeting',{meeting_key:earlyMeeting})).error);
 ok(await tutor.client.rpc('close_virtual_meeting',{meeting_key:earlyMeeting,decision:'cancelled'}));
 ok(await parent.client.from('virtual_meeting_signals').insert({meeting_id:meetingId,sender_id:parent.id,recipient_id:tutor.id,kind:'ready',payload:{session_id:randomUUID()}}));
 assert.equal(ok(await tutor.client.from('virtual_meeting_signals').select('id').eq('meeting_id',meetingId)).length,1);
 assert.deepEqual(ok(await other.client.from('virtual_meetings').select('id').eq('id',meetingId)),[]);
 ok(await tutor.client.rpc('close_virtual_meeting',{meeting_key:meetingId,decision:'ended'}));
 assert.equal(ok(await parent.client.rpc('virtual_meeting_details',{meeting_key:meetingId})).can_join,false);
 console.log('PASS: real adult meeting invitations, parent acceptance, sender/recipient RLS, outsider denial and host termination');

 // Verify legal-file controls against the actual Storage HTTP service.
 const legalId=randomUUID(), legalPath=randomUUID()+'.pdf';
 const pdf=Buffer.from('%PDF-1.7\nDisposable legal test fixture');
 ok(await admin.storage.from('legal-documents').upload(legalPath,pdf,{contentType:'application/pdf'}));
 ok(await admin.from('legal_documents').insert({id:legalId,doc_key:'legal-http-'+legalId,title:'Private signed form',content:'Fixture',version:'1.0',is_published:true,audience:'owner',owner_user_id:student.id,contains_personal_information:true,file_path:legalPath,file_sha256:require('node:crypto').createHash('sha256').update(pdf).digest('hex')}));
 assert.deepEqual(ok(await other.client.from('legal_documents').select('id').eq('id',legalId)),[]);
 assert.ok((await other.client.storage.from('legal-documents').download(legalPath)).error,'Cross-user download must fail');
 const ownPdf=ok(await student.client.storage.from('legal-documents').download(legalPath));
 assert.equal(Buffer.from(await ownPdf.arrayBuffer()).toString(),pdf.toString());
 assert.ok((await student.client.storage.from('legal-documents').createSignedUrl(legalPath,3600)).error,'User signed URL creation must fail');
 assert.ok((await other.client.storage.from('legal-documents').upload(randomUUID()+'.pdf',pdf,{contentType:'application/pdf'})).error,'Non-admin upload must fail');
 assert.ok((await admin.from('legal_documents').update({audience:'public'}).eq('id',legalId)).error,'Confidential document cannot become public');
 ok(await admin.from('legal_documents').update({is_published:false}).eq('id',legalId));
 assert.ok((await student.client.storage.from('legal-documents').download(legalPath)).error,'Unpublishing must revoke future downloads');
 const tutorId=randomUUID(),tutorPath=randomUUID()+'.pdf';
 ok(await admin.storage.from('legal-documents').upload(tutorPath,pdf,{contentType:'application/pdf'}));
 ok(await admin.from('legal_documents').insert({id:tutorId,doc_key:'legal-tutor-'+tutorId,title:'Tutor timetable',content:'Fixture',version:'1.0',is_published:true,audience:'tutor',file_path:tutorPath,file_sha256:require('node:crypto').createHash('sha256').update(pdf).digest('hex')}));
 ok(await tutor.client.storage.from('legal-documents').download(tutorPath));
 assert.ok((await student.client.storage.from('legal-documents').download(tutorPath)).error,'Learner cannot read tutor-only file');
 ok(await admin.from('legal_documents').delete().in('id',[legalId,tutorId]));
 assert.ok((await tutor.client.storage.from('legal-documents').download(tutorPath)).error,'Deleted metadata must block remaining bytes');
 ok(await admin.storage.from('legal-documents').remove([legalPath,tutorPath]));
 console.log('PASS: real legal metadata/file privacy, owner and SACE tutor downloads, forbidden signed URLs/uploads, confidential publication guard and unpublish/delete revocation');

 const bookingArgs={profile_id:profile.id,chosen_subject:'Mathematics',chosen_date:'2099-12-01',chosen_time:'10:00',hours:1,booking_message:'Local fixture',request_id:randomUUID()};
 const booking=ok(await student.client.rpc('create_booking',bookingArgs));
 assert.equal(ok(await student.client.rpc('create_booking',bookingArgs)).id,booking.id);assert.equal(Number(booking.amount),100);
 assert.deepEqual(ok(await other.client.from('tutor_bookings').select('id').eq('id',booking.id)),[]);
 assert.ok((await tutor.client.from('tutor_bookings').update({status:'confirmed'}).eq('id',booking.id)).error,'Unpaid booking must not be accepted');
 const bookingOrder=ok(await admin.rpc('create_booking_payment_order',{actor_id:student.id,booking_key:booking.id,payment_mode:'test',provider_key:'yoco'}));
 assert.equal(bookingOrder.amount_cents,10000);
 const checkoutId='checkout-local-'+randomUUID(),paymentId='payment-local-'+randomUUID();
 ok(await admin.from('payment_orders').update({checkout_id:checkoutId}).eq('id',bookingOrder.id));
 ok(await admin.rpc('fulfill_gateway_payment',{event_key:randomUUID(),checkout_key:checkoutId,payment_key:paymentId,paid_amount:10000,paid_currency:'ZAR',paid_mode:'test',provider_key:'yoco'}));
 const receipt=ok(await student.client.from('tutor_bookings').select('payment_status,amount_paid').eq('id',booking.id).single());
 assert.equal(receipt.payment_status,'test_paid');assert.equal(Number(receipt.amount_paid),0);
 ok(await tutor.client.from('tutor_bookings').update({status:'confirmed',session_link:'https://example.invalid/session'}).eq('id',booking.id));
 assert.equal(ok(await student.client.from('tutor_bookings').select('status').eq('id',booking.id).single()).status,'confirmed');
 // Tutor workspace consumes only actual, narrowly scoped booking columns.
 const rosterProjection='id,tutor_id,student_id,student_name,subject,date,status';
 const financeProjection='id,tutor_id,booking_reference,subject,date,status,payment_status,payment_mode,amount,amount_paid,platform_fee,tutor_net,payout_status,sponsorship_allocation_id,currency';
 const calendarProjection='id,tutor_id,student_name,subject,date,time,duration_hours,status';
 const upcomingProjection=calendarProjection+',start_time,end_time,amount,payment_status,session_link';
 for(const projection of [rosterProjection,financeProjection,calendarProjection,upcomingProjection]){
  const ownRows=ok(await tutor.client.from('tutor_bookings').select(projection).eq('tutor_id',tutor.id).eq('id',booking.id));
  assert.equal(ownRows.length,1);assert.equal(ownRows[0].tutor_id,tutor.id);
  assert.deepEqual(Object.keys(ownRows[0]).sort(),projection.split(',').sort());
  assert.deepEqual(ok(await pendingTutor.client.from('tutor_bookings').select(projection).eq('tutor_id',tutor.id).eq('id',booking.id)),[]);
 }
 const scoped=ok(await tutor.client.from('tutor_bookings').select(upcomingProjection).eq('tutor_id',tutor.id).gte('date',bookingArgs.chosen_date).lte('date',bookingArgs.chosen_date).in('status',['pending','confirmed']).eq('id',booking.id));
 assert.equal(scoped.length,1);
 assert.deepEqual(ok(await tutor.client.from('tutor_bookings').select(calendarProjection).eq('tutor_id',tutor.id).lt('date',bookingArgs.chosen_date).eq('id',booking.id)),[]);
 console.log('PASS: disposable authenticated tutor workspace projections, foreign tutor denied and date/status scope verified');


 // Lesson plans use UUID ownership and expose only learner-facing content.
 const lessonPlan=ok(await tutor.client.from('lesson_plans').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:student.id,student_email:student.email,
  student_name:'Disposable learner',booking_id:booking.id,session_date:'2099-12-01',
  session_title:'Linear equations',subject:'Mathematics',grade:'Grade 12',
  objectives:['Solve a two-step linear equation'],resources_used:['Practice worksheet'],
  homework_assigned:'Complete questions 1-5',notes:null,reflection_notes:null,status:'planned'
 }).select('id,student_id,booking_id').single());
 assert.equal(lessonPlan.student_id,student.id);
 assert.equal(lessonPlan.booking_id,booking.id);
 const learnerPlan=ok(await student.client.from('lesson_plans').select('id,student_id,notes,reflection_notes').eq('id',lessonPlan.id).single());
 assert.equal(learnerPlan.student_id,student.id);
 assert.equal(learnerPlan.notes,null,'Learner-visible lesson plan has no private notes');
 assert.equal(learnerPlan.reflection_notes,null,'Learner-visible lesson plan has no private reflection notes');
 assert.deepEqual(ok(await other.client.from('lesson_plans').select('id').eq('id',lessonPlan.id)),[],
  'Unrelated learner cannot read a lesson plan');
 assert.ok((await student.client.from('lesson_plans').insert({
  tutor_id:student.id,tutor_email:student.email,student_id:student.id,student_email:student.email,
  session_date:'2099-12-03',session_title:'Learner-created plan',subject:'Mathematics',grade:'Grade 12',status:'draft'
 })).error,'Learner cannot create tutor lesson plans');
 assert.ok((await tutor.client.from('lesson_plans').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:other.id,student_email:other.email,
  session_date:'2099-12-02',session_title:'Unbooked plan',subject:'Mathematics',grade:'Grade 12',status:'draft'
 })).error,'Tutor cannot create a plan for a learner without a confirmed/completed booking');
 assert.ok((await tutor.client.from('lesson_plans').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:student.id,student_email:student.email,
  booking_id:booking.id,session_date:'2099-12-01',session_title:'Leaking notes',subject:'Mathematics',
  grade:'Grade 12',status:'draft',notes:'Private notes must not be stored on a learner-readable row'
 })).error,'Private notes cannot be written to learner-readable lesson plans');
 assert.ok((await tutor.client.from('lesson_plans').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:student.id,student_email:student.email,
  booking_id:booking.id,session_date:'2099-12-01',session_title:'Metadata leak',subject:'Mathematics',
  grade:'Grade 12',status:'draft',metadata:{private_note:'Must not be exposed to the learner'}
 })).error,'Arbitrary metadata cannot be written to learner-readable lesson plans');
 const reflection=ok(await tutor.client.from('tutor_lesson_reflections').insert({
  lesson_plan_id:lessonPlan.id,tutor_id:tutor.id,preparation_notes:'Private preparation',
  what_went_well:'Worked examples helped',areas_for_improvement:'Slow down the first explanation',
  next_session_goals:['Revisit equations','Check independent practice'],confidence_rating:4
 }).select('id,lesson_plan_id').single());
 assert.equal(reflection.lesson_plan_id,lessonPlan.id);
 assert.equal(ok(await tutor.client.from('tutor_lesson_reflections').select('id').eq('id',reflection.id)).length,1,
  'Owning tutor can read their private reflection');
 assert.deepEqual(ok(await student.client.from('tutor_lesson_reflections').select('id').eq('id',reflection.id)),[],
  'Learner cannot read tutor-only reflections');
 assert.deepEqual(ok(await other.client.from('tutor_lesson_reflections').select('id').eq('id',reflection.id)),[],
  'Unrelated account cannot read tutor-only reflections');
 assert.ok((await student.client.from('tutor_lesson_reflections').insert({
  lesson_plan_id:lessonPlan.id,tutor_id:student.id,preparation_notes:'Learner-forged reflection'
 })).error,'Learner cannot create tutor-only reflections');
 assert.ok((await tutor.client.from('lesson_plans').update({student_id:other.id}).eq('id',lessonPlan.id).select('id').maybeSingle()).error,
  'Tutor cannot reassign a lesson plan to an unbooked learner');
 const removedPlan=ok(await tutor.client.from('lesson_plans').delete().eq('id',lessonPlan.id).select('id').single());
 assert.equal(removedPlan.id,lessonPlan.id,'Tutor can delete their own lesson plan');
 assert.deepEqual(ok(await tutor.client.from('tutor_lesson_reflections').select('id').eq('id',reflection.id)),[],
  'Deleting a lesson plan also deletes its private reflection');
 console.log('PASS: lesson-plan UUID ownership, booked-learner enforcement, learner-safe fields, private reflection isolation and owner deletion');

 // Tutor Hub privacy/ownership hardening: exercise the new RLS policies with real JWTs.
 const privateNote=ok(await tutor.client.from('student_notes').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:student.id,student_email:student.email,
  student_name:'Disposable learner',note:'Private session observation',subject:'Mathematics',
  is_confidential:true,is_shared_with_student:false
 }).select('id').single());
 assert.deepEqual(ok(await student.client.from('student_notes').select('id').eq('id',privateNote.id)),[],
  'Learner cannot read a private tutor note');
 assert.deepEqual(ok(await other.client.from('student_notes').select('id').eq('id',privateNote.id)),[],
  'Unrelated learner cannot read another learner note');
 assert.equal(ok(await tutor.client.from('student_notes').select('id').eq('id',privateNote.id)).length,1,
  'Owning tutor can read their note');
 ok(await tutor.client.from('student_notes').update({is_confidential:false,is_shared_with_student:true})
  .eq('id',privateNote.id));
 assert.equal(ok(await student.client.from('student_notes').select('id').eq('id',privateNote.id)).length,1,
  'Learner can read only after tutor explicitly shares a non-confidential note');
 ok(await tutor.client.from('student_notes').update({is_confidential:true,is_shared_with_student:false})
  .eq('id',privateNote.id));
 assert.deepEqual(ok(await student.client.from('student_notes').select('id').eq('id',privateNote.id)),[],
  'Unsharing immediately revokes learner read access');
 assert.ok((await tutor.client.from('student_notes').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,student_id:other.id,student_email:other.email,
  note:'Must be rejected',is_confidential:true,is_shared_with_student:false
 })).error,'Tutor cannot create notes for a learner without a confirmed/completed booking');
 assert.ok((await tutor.client.from('student_notes').insert({
  tutor_id:other.id,tutor_email:tutor.email,student_id:student.id,student_email:student.email,
  note:'Forged tutor identity',is_confidential:true,is_shared_with_student:false
 })).error,'Tutor cannot forge note ownership');
 console.log('PASS: real tutor-note RLS, private-by-default, explicit share/unshare revocation and booked-learner enforcement');

 const availability=ok(await tutor.client.from('tutor_availability').insert({
  tutor_id:tutor.id,tutor_email:tutor.email,day_of_week:'Monday',start_time:'10:00',end_time:'11:00',
  is_available:true,notes:'Private availability fixture'
 }).select('id').single());
 assert.equal(ok(await tutor.client.from('tutor_availability').select('id').eq('id',availability.id)).length,1,
  'Tutor can read their own availability');
 assert.deepEqual(ok(await student.client.from('tutor_availability').select('id').eq('id',availability.id)),[],
  'Learner cannot read tutor availability rows');
 assert.deepEqual(ok(await other.client.from('tutor_availability').select('id').eq('id',availability.id)),[],
  'Unrelated account cannot read tutor availability rows');
 const anonymous=createClient(url,status.ANON_KEY,options);
 assert.deepEqual(ok(await anonymous.from('tutor_availability').select('id').eq('id',availability.id)),[],
  'Anonymous users cannot read tutor availability rows');
 ok(await tutor.client.from('tutor_availability').delete().eq('id',availability.id));
 console.log('PASS: real availability RLS, owner access and anonymous/cross-account denial');

 const ownDraft=ok(await tutor.client.from('resources').insert({
  title:'Disposable tutor draft',subject:'Mathematics',grade:'Grade 12',type:'Worksheet',
  tutor_id:tutor.id,tutor_email:tutor.email,is_approved:false
 }).select('id').single());
 const myResourceFields='id,tutor_id,title,subject,grade,type,file_url,is_premium,is_approved,is_rejected,download_count,created_at';
 const ownUploads=ok(await tutor.client.from('resources').select(myResourceFields).eq('tutor_id',tutor.id).eq('id',ownDraft.id).order('created_at',{ascending:false}).order('id').range(0,200));
 assert.equal(ownUploads.length,1);assert.equal(ownUploads[0].tutor_id,tutor.id);assert.deepEqual(Object.keys(ownUploads[0]).sort(),myResourceFields.split(',').sort());
 assert.deepEqual(ok(await other.client.from('resources').select(myResourceFields).eq('tutor_id',tutor.id).eq('id',ownDraft.id)),[]);
 console.log('PASS: exact own upload projection and other account private draft denial');
 const deletedDraft=ok(await tutor.client.from('resources').delete().eq('id',ownDraft.id).select('id').maybeSingle());
 assert.equal(deletedDraft.id,ownDraft.id,'Tutor can delete their own unapproved resource');
 const approvedResource=ok(await admin.from('resources').insert({
  title:'Disposable approved resource',subject:'Mathematics',grade:'Grade 12',type:'Worksheet',
  tutor_id:tutor.id,tutor_email:tutor.email,is_approved:true
 }).select('id').single());
 assert.equal(ok(await tutor.client.from('resources').delete().eq('id',approvedResource.id).select('id').maybeSingle()),null,
  'Tutor cannot delete an approved resource');
 // Real resource feedback: only the owner sees their private note; peers see aggregate stars.
 const feedbackArgs={p_resource_id:approvedResource.id,p_rating:4,p_comment:'Disposable private feedback',p_update_comment:true};
 assert.ok((await anonymous.rpc('resource_rating_summary',{p_resource_id:approvedResource.id})).error,'Signed-out summary denied');
 assert.ok((await anonymous.rpc('save_resource_feedback',feedbackArgs)).error,'Signed-out write denied');
 assert.equal(ok(await student.client.rpc('save_resource_feedback',feedbackArgs)),true);
 const ownFeedback=ok(await student.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id}));
 assert.equal(ownFeedback.mine.rating,4);assert.equal(ownFeedback.mine.comment,'Disposable private feedback');
 const peerFeedback=ok(await other.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id}));
 assert.deepEqual(Object.keys(peerFeedback).sort(),['average','count','mine']);
 assert.equal(peerFeedback.count,1);assert.equal(peerFeedback.average,4);assert.equal(peerFeedback.mine,null);
 assert.equal((await other.client.from('resource_ratings').select('user_email,user_id,comment')).error?.code,'42501');
 assert.equal((await other.client.from('resource_ratings').insert({resource_id:approvedResource.id,user_id:student.id,user_email:student.email,rating:5})).error?.code,'42501');
 assert.equal((await student.client.from('resource_ratings').update({is_hidden:false}).eq('resource_id',approvedResource.id)).error?.code,'42501');
 assert.equal((await student.client.from('resource_ratings').delete().eq('resource_id',approvedResource.id)).error?.code,'42501');
 assert.equal((await other.client.rpc('admin_resource_feedback')).error?.code,'42501');
 assert.ok((await student.client.rpc('save_resource_feedback',{...feedbackArgs,p_rating:6})).error);
 assert.ok((await student.client.rpc('save_resource_feedback',{...feedbackArgs,p_resource_id:randomUUID()})).error);
 assert.ok((await student.client.rpc('save_resource_feedback',{...feedbackArgs,p_comment:'x'.repeat(1001)})).error);
 assert.equal(ok(await student.client.rpc('save_resource_feedback',{p_resource_id:approvedResource.id,p_rating:5})),true);
 const revisedFeedback=ok(await student.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id}));
 assert.equal(revisedFeedback.count,1);assert.equal(revisedFeedback.mine.rating,5);assert.equal(revisedFeedback.mine.comment,'Disposable private feedback');
 const adminFeedback=ok(await operator.client.rpc('admin_resource_feedback')).find(row=>row.resource_id===approvedResource.id);
 assert.equal(adminFeedback.comment,'Disposable private feedback');assert.deepEqual(Object.keys(adminFeedback).sort(),['comment','created_at','id','rating','resource_id']);
 console.log('PASS: resource feedback private note/owner, explicit aggregate, direct access denial, secure admin projection and idempotent update');
 // Repeat saves concurrently from one account. The unique index must permit one row with the original note.
 const competingRatings=await Promise.all([1,2,3,4,5,3,2,4].map(p_rating=>student.client.rpc('save_resource_feedback',{p_resource_id:approvedResource.id,p_rating})));
 assert.ok(competingRatings.every(response=>ok(response)===true));
 const afterRace=ok(await student.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id}));
 assert.equal(afterRace.count,1);assert.equal(afterRace.mine.comment,'Disposable private feedback');
 assert.ok(afterRace.mine.rating>=1&&afterRace.mine.rating<=5);
 assert.equal(ok(await admin.from('resource_ratings').select('id').eq('resource_id',approvedResource.id).eq('user_id',student.id)).length,1);
 for(const flag of ['is_hidden','is_flagged']){
  ok(await admin.from('resource_ratings').update({[flag]:true}).eq('resource_id',approvedResource.id));
  const hiddenRating=ok(await other.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id}));
  assert.equal(hiddenRating.count,0);assert.equal(hiddenRating.mine,null);assert.equal(hiddenRating.average,0);
  assert.equal(ok(await student.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id})).mine.comment,'Disposable private feedback');
  ok(await admin.from('resource_ratings').update({[flag]:false}).eq('resource_id',approvedResource.id));
 }
 ok(await admin.from('users').update({is_active:false}).eq('id',student.id));
 assert.equal((await student.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id})).error?.code,'42501');
 assert.equal((await student.client.rpc('save_resource_feedback',feedbackArgs)).error?.code,'42501');
 ok(await admin.from('users').update({is_active:true}).eq('id',student.id));
 ok(await admin.from('resources').update({is_approved:false}).eq('id',approvedResource.id));
 assert.equal((await other.client.rpc('resource_rating_summary',{p_resource_id:approvedResource.id})).error?.code,'42501');
 assert.equal((await student.client.rpc('save_resource_feedback',feedbackArgs)).error?.code,'42501');
 ok(await admin.from('resources').update({is_approved:true}).eq('id',approvedResource.id));
 console.log('PASS: concurrent resource save upsert, hidden/flagged aggregate exclusion, disabled account and withdrawn resource denial');
 const savedResource=ok(await student.client.from('resource_bookmarks').insert({
  user_id:student.id,user_email:student.email,resource_id:approvedResource.id,resource_uuid:approvedResource.id,resource_title:'Disposable approved resource',subject:'Mathematics',grade:'Grade 12'
 }).select('id,resource_uuid').single());
 assert.equal(savedResource.resource_uuid,approvedResource.id);
 assert.equal(ok(await student.client.from('resource_bookmarks').select('id').eq('user_id',student.id)).length,1);
 assert.deepEqual(ok(await other.client.from('resource_bookmarks').select('id').eq('id',savedResource.id)),[]);
 const forgedBookmark=await other.client.from('resource_bookmarks').insert({user_id:student.id,user_email:other.email,resource_id:randomUUID(),resource_title:'Forged owner'});
 assert.ok(forgedBookmark.error);
 assert.equal(ok(await other.client.from('resource_bookmarks').delete().eq('id',savedResource.id).select('id')).length,0);
 assert.equal(ok(await student.client.from('resource_bookmarks').delete().eq('id',savedResource.id).eq('user_id',student.id).select('id')).length,1);
 console.log('PASS: real saved-resource ownership, cross-account read and delete denial, owner removal');
 ok(await admin.from('resources').delete().eq('id',approvedResource.id));
 console.log('PASS: real resource delete RLS, own unapproved allowed and approved resource protected');

 console.log('PASS: real booking retries, server price, ownership, unpaid rejection, verified test receipt and tutor confirmation');

 // Exercise flexible tutor prices through real PostgREST, not a mocked save response.
 assert.deepEqual(ok(await student.client.from('tutor_directory').select('id').eq('id',profile.id)),[]);
 const edited=ok(await tutor.client.from('tutor_profiles').update({bio:'I teach maths.',avatar_url:'https://example.invalid/tutor.png',study_year:null,hourly_rate:1250.50,subject_rates:{Mathematics:20,History:0},subjects:['Mathematics','History'],offers_free_intro:true})
  .eq('id',profile.id).eq('user_id',tutor.id).select('hourly_rate,session_price_per_hour,subject_rates,offers_free_intro').single());
 assert.equal(Number(edited.hourly_rate),1250.5);assert.equal(Number(edited.session_price_per_hour),1250.5);
 const learnerDirectory=ok(await student.client.from('tutor_directory').select('*').eq('id',profile.id).single());
 assert.equal(learnerDirectory.subject_rates.Mathematics,20);assert.equal(learnerDirectory.offers_free_intro,true);
 assert.equal('metadata' in learnerDirectory,false,'Directory must not expose private profile metadata');
 const subjectBooking=ok(await student.client.rpc('create_booking',{...bookingArgs,chosen_date:'2099-12-02',hours:1.5,request_id:randomUUID()}));
 assert.equal(Number(subjectBooking.amount),30);
 const freeRegular=ok(await student.client.rpc('create_booking',{...bookingArgs,chosen_subject:'History',chosen_date:'2099-12-03',request_id:randomUUID()}));
 assert.equal(Number(freeRegular.amount),0);assert.equal(freeRegular.is_intro,false);
 const introArgs={...bookingArgs,chosen_date:'2099-12-04',hours:0.5,free_intro:true,request_id:randomUUID()};
 const introduction=ok(await student.client.rpc('create_booking',introArgs));
 assert.equal(Number(introduction.amount),0);assert.equal(introduction.is_intro,true);
 assert.equal(ok(await student.client.rpc('create_booking',introArgs)).id,introduction.id);
 assert.ok((await student.client.rpc('create_booking',{...introArgs,chosen_date:'2099-12-05',request_id:randomUUID()})).error,'A second introduction must fail');
 assert.ok((await other.client.from('tutor_profiles').update({hourly_rate:1}).eq('id',profile.id).select('id').single()).error,'A different learner cannot save a tutor profile');
 assert.ok((await tutor.client.from('tutor_profiles').update({subject_rates:{Mathematics:-1}}).eq('id',profile.id)).error,'Negative subject price must fail');
 ok(await tutor.client.from('tutor_profiles').update({hourly_rate:100,subject_rates:{},subjects:['Mathematics'],offers_free_intro:false}).eq('id',profile.id));
 console.log('PASS: real tutor save/reload, directory privacy, subject/free prices and one-time introduction RPC contracts');

 // Only a learner with a verified completed booking may review; peers get anonymous aggregates.
 const reviewArgs={p_booking_id:freeRegular.id,p_rating:5,p_comment:'Disposable private tutor feedback'};
 assert.equal((await student.client.rpc('submit_verified_tutor_review',reviewArgs)).error?.code,'42501','Upcoming booking is not reviewable');
 // Trusted service transitions a synthetic free booking for this isolated fixture only.
 ok(await admin.from('tutor_bookings').update({status:'completed',completed_at:new Date().toISOString()}).eq('id',freeRegular.id));
 assert.equal(ok(await admin.from('tutor_bookings').select('status').eq('id',freeRegular.id).single()).status,'completed');
 assert.equal((await other.client.rpc('submit_verified_tutor_review',reviewArgs)).error?.code,'42501','Another learner cannot review a booking');
 assert.equal((await tutor.client.rpc('submit_verified_tutor_review',reviewArgs)).error?.code,'42501','Tutor cannot review their own service');
 assert.ok((await anonymous.rpc('submit_verified_tutor_review',reviewArgs)).error);
 assert.ok((await student.client.rpc('submit_verified_tutor_review',{...reviewArgs,p_rating:0})).error);
 assert.ok((await student.client.rpc('submit_verified_tutor_review',{...reviewArgs,p_comment:'x'.repeat(501)})).error);
 const racingReviews=await Promise.all(Array.from({length:8},()=>student.client.rpc('submit_verified_tutor_review',reviewArgs)));
 assert.deepEqual(racingReviews.map(ok).sort(),[false,false,false,false,false,false,false,true],'Concurrent same-booking submissions create exactly one verified review');
 assert.equal(ok(await student.client.rpc('submit_verified_tutor_review',reviewArgs)),false,'Duplicate booking review denied');
 const publicStars=ok(await anonymous.rpc('public_tutor_review_summary',{p_profile_ids:[profile.id]})).find(row=>row.profile_id===profile.id);
 assert.deepEqual(Object.keys(publicStars).sort(),['average','profile_id','review_count']);
 assert.equal(publicStars.review_count,1);assert.equal(publicStars.average,5);
 const tutorFeedback=ok(await tutor.client.rpc('private_tutor_feedback'));
 assert.equal(tutorFeedback.length,1);assert.equal(tutorFeedback[0].comment,'Disposable private tutor feedback');
 assert.deepEqual(Object.keys(tutorFeedback[0]).sort(),['comment','created_at','id','rating','subject']);
 assert.equal((await student.client.rpc('private_tutor_feedback')).error?.code,'42501');
 assert.equal((await other.client.rpc('admin_tutor_feedback')).error?.code,'42501');
 assert.equal(ok(await operator.client.rpc('admin_tutor_feedback'))[0].comment,'Disposable private tutor feedback');
 assert.equal((await anonymous.from('tutor_reviews').select('student_email,student_name')).error?.code,'42501');
 assert.equal((await other.client.from('tutor_reviews').select('student_email,comment')).error?.code,'42501');
 assert.equal((await student.client.from('tutor_reviews').insert({booking_id:freeRegular.id,student_id:other.id,rating:1})).error?.code,'42501');
 assert.equal((await student.client.from('tutor_reviews').update({is_verified:true}).eq('booking_id',freeRegular.id)).error?.code,'42501');
 assert.equal((await student.client.from('tutor_reviews').delete().eq('booking_id',freeRegular.id)).error?.code,'42501');
 console.log('PASS: verified completed-booking review, anti-forgery, duplicate denial, public aggregate and private tutor/admin feedback');
 const storedReviews=ok(await admin.from('tutor_reviews').select('id').eq('booking_uuid',freeRegular.id));
 assert.equal(storedReviews.length,1);
 for(const flag of ['is_hidden','is_flagged']){
  ok(await admin.from('tutor_reviews').update({[flag]:true}).eq('id',storedReviews[0].id));
  const summary=ok(await anonymous.rpc('public_tutor_review_summary',{p_profile_ids:[profile.id]})).find(row=>row.profile_id===profile.id);
  assert.equal(summary.review_count,0);assert.equal(summary.average,null);
  assert.equal(ok(await tutor.client.rpc('private_tutor_feedback')).length,0,'Moderated comment is not shown to the tutor');
  assert.equal(ok(await operator.client.rpc('admin_tutor_feedback')).length,1,'Moderator retains evidence');
  ok(await admin.from('tutor_reviews').update({[flag]:false}).eq('id',storedReviews[0].id));
 }
 assert.deepEqual(ok(await anonymous.rpc('public_tutor_review_summary',{p_profile_ids:Array.from({length:201},()=>profile.id)})),[],'Oversized public aggregate batch returns no data');
 ok(await admin.from('tutor_profiles').update({is_active:false}).eq('id',profile.id));
 assert.deepEqual(ok(await anonymous.rpc('public_tutor_review_summary',{p_profile_ids:[profile.id]})),[]);
 assert.equal((await tutor.client.rpc('private_tutor_feedback')).error?.code,'42501');
 ok(await admin.from('tutor_profiles').update({is_active:true}).eq('id',profile.id));
 ok(await admin.from('users').update({is_active:false}).eq('id',student.id));
 assert.equal((await student.client.rpc('submit_verified_tutor_review',reviewArgs)).error?.code,'42501','Revocation immediately denies even a formerly eligible booking');
 ok(await admin.from('users').update({is_active:true}).eq('id',student.id));
 console.log('PASS: concurrent review serialization, moderation exclusion, inactive tutor/learner denial and bounded public aggregate');
 const messageArgs={to_user:tutor.id,message_text:'Free ordinary learner message',client_request_id:randomUUID()};
 const direct=ok(await student.client.rpc('send_direct_message',messageArgs));
 assert.equal(ok(await student.client.rpc('send_direct_message',messageArgs)).id,direct.id);
 assert.equal(ok(await tutor.client.rpc('messaging_contacts')).find(row=>row.user_id===student.id).unread_count,1);
 assert.ok(ok(await tutor.client.rpc('read_direct_thread',{other_user:student.id})).some(row=>row.id===direct.id));
 ok(await tutor.client.rpc('mark_direct_read',{other_user:student.id,through_message:direct.id}));
 assert.ok(ok(await student.client.rpc('read_direct_thread',{other_user:tutor.id})).find(row=>row.id===direct.id).read_at);
 const tutorReply=ok(await tutor.client.rpc('send_direct_message',{to_user:student.id,message_text:'Free tutor reply',client_request_id:randomUUID()}));
 assert.ok(ok(await student.client.rpc('read_direct_thread',{other_user:tutor.id})).some(row=>row.id===tutorReply.id));
 assert.deepEqual(ok(await other.client.from('direct_messages').select('id')),[]);
 assert.ok((await other.client.rpc('send_direct_message',{to_user:student.id,message_text:'Unrelated learner',client_request_id:randomUUID()})).error);
 const chatParent=await account('parent');
 ok(await chatParent.client.rpc('send_direct_message',{to_user:tutor.id,message_text:'Parent tutor enquiry',client_request_id:randomUUID()}));
 ok(await tutor.client.rpc('send_direct_message',{to_user:chatParent.id,message_text:'Tutor parent reply',client_request_id:randomUUID()}));
 assert.ok((await chatParent.client.rpc('send_direct_message',{to_user:student.id,message_text:'Unlinked learner',client_request_id:randomUUID()})).error);
 ok(await chatParent.client.rpc('request_parent_link',{learner_email:student.email}));
 const messageLink=ok(await student.client.rpc('get_parent_links')).find(row=>row.parent_id===chatParent.id);
 ok(await student.client.rpc('respond_parent_link',{link_id:messageLink.id,decision:'approved'}));
 ok(await chatParent.client.rpc('send_direct_message',{to_user:student.id,message_text:'Linked parent message',client_request_id:randomUUID()}));
 ok(await student.client.rpc('respond_parent_link',{link_id:messageLink.id,decision:'revoked'}));
 assert.ok((await chatParent.client.rpc('send_direct_message',{to_user:student.id,message_text:'Revoked link message',client_request_id:randomUUID()})).error);
 // Unused legacy discussions must deny all direct client operations.
 for (const client of [createClient(url,status.ANON_KEY,options),student.client,other.client,parent.client,tutor.client,operator.client]) {
   for (const table of ['discussion_posts','discussion_answers']) {
     const denied=await client.from(table).select('id').limit(1);
     assert.equal(denied.error?.code,'42501','Legacy discussion read must be denied for '+table);
     assert.equal((await client.from(table).insert({id:randomUUID()})).error?.code,'42501','Legacy discussion insert must be denied for '+table);
     assert.equal((await client.from(table).update({id:randomUUID()}).eq('id',randomUUID())).error?.code,'42501','Legacy discussion update must be denied for '+table);
     assert.equal((await client.from(table).delete().eq('id',randomUUID())).error?.code,'42501','Legacy discussion delete must be denied for '+table);
   }
 }
 for (const table of ['discussion_posts','discussion_answers']) assert.ok(!(await admin.from(table).select('id').limit(1)).error,'Trusted service retains operational access');
 console.log('PASS: retired discussion API denied to anonymous and signed-in roles; active forum tested next');
 const forum=ok(await student.client.from('forum_posts').insert({title:'Free forum discussion',category:'General',body:'Ordinary non-AI question',author_id:student.id,author_email:student.email,author_name:'Disposable learner',is_removed:false}).select('id').single());
 const commentArgs={target_post:forum.id,comment_text:'Free ordinary parent reply',client_request_id:randomUUID()};
 const forumReply=ok(await chatParent.client.rpc('submit_forum_comment',commentArgs));
 assert.equal(ok(await chatParent.client.rpc('submit_forum_comment',commentArgs)).id,forumReply.id);
 assert.equal(ok(await student.client.from('forum_posts').select('comment_count').eq('id',forum.id).single()).comment_count,1);
 console.log('PASS: real free learner/tutor/parent messages, replies, read receipts, role isolation, revoked consent and retry-safe forum replies');

 // Two independent PostgREST requests compete for the last externally funded session.
 const grantAdmin=await account('student');
 ok(await admin.from('users').update({role:'admin'}).eq('id',grantAdmin.id));
 const programme=ok(await grantAdmin.client.rpc('manage_sponsorship',{action:'record_verified_funding',payload:{name:'Parallel funding test',organisation:'Disposable NPO',amount:100,reference:randomUUID(),note:'Disposable test receipt recorded by operator',verified:true}}));
 const allocation=ok(await grantAdmin.client.rpc('manage_sponsorship',{action:'allocate',payload:{programme_id:programme,student_id:student.id,amount:100}}));
 const parallelClient=createClient(url,status.ANON_KEY,{...options,global:{headers:{Authorization:'Bearer '+student.token}}});
 const raceArgs=[{...bookingArgs,allocation,chosen_date:'2099-12-10',request_id:randomUUID()},{...bookingArgs,allocation,chosen_date:'2099-12-11',request_id:randomUUID()}];
 const raced=await Promise.all([student.client.rpc('create_sponsored_booking',raceArgs[0]),parallelClient.rpc('create_sponsored_booking',raceArgs[1])]);
 assert.equal(raced.filter(r=>!r.error).length,1,'Exactly one reservation may spend the last funded session');
 assert.match(raced.find(r=>r.error).error.message,/not enough sponsored funding/i);
 const winner=raced.find(r=>!r.error).data;const losingArgs=raceArgs[raced.findIndex(r=>r.error)];
 assert.equal(winner.payment_status,'sponsored');assert.equal(Number(winner.amount_paid),0);
 assert.equal(ok(await admin.from('tutor_bookings').select('id').in('client_request_id',raceArgs.map(r=>r.request_id))).length,1,'Failed reservation leaves no orphan booking');
 assert.equal(ok(await admin.from('sponsorship_reservations').select('amount,state').eq('allocation_id',allocation)).length,1);
 const sponsoredCancellation=ok(await student.client.rpc('cancel_booking',{booking_id:winner.id,cancellation_message:'Disposable concurrency cancellation'}));
 assert.equal(Number(sponsoredCancellation.refundable_amount),0);
 assert.equal(ok(await student.client.from('sponsorship_reservations').select('state').eq('booking_id',winner.id).single()).state,'released');
 const retryRace=await Promise.all([student.client.rpc('create_sponsored_booking',losingArgs),parallelClient.rpc('create_sponsored_booking',losingArgs)]);
 assert.ok(retryRace.every(r=>!r.error),JSON.stringify(retryRace.map(r=>r.error?.message)));
 assert.equal(retryRace[0].data.id,retryRace[1].data.id,'Concurrent duplicate retries resolve to one booking');
 const charges=ok(await student.client.from('sponsorship_reservations').select('amount,state').eq('allocation_id',allocation));
 assert.equal(charges.filter(r=>r.state==='reserved').length,1);assert.equal(charges.filter(r=>r.state==='released').length,1);
 assert.deepEqual(ok(await other.client.from('sponsorship_allocations').select('id').eq('id',allocation)),[]);
 console.log('PASS: real concurrent sponsorship cap, rollback, cancellation release and parallel retry');
 ok(await admin.from('users').update({is_active:false}).eq('id',tutor.id));
 assert.deepEqual(ok(await student.client.from('tutor_directory').select('id').eq('user_id',tutor.id)),[]);
 assert.equal(ok(await tutor.client.rpc('is_tutor',{user_id:tutor.id})),false);
 assert.ok((await student.client.rpc('create_booking',{...bookingArgs,chosen_time:'12:00',request_id:randomUUID()})).error);
 console.log('PASS: inactive tutors lose eligibility/discovery immediately and cannot receive new bookings');
 ok(await parent.client.rpc('request_parent_link',{learner_email:student.email}));
 const links=ok(await student.client.rpc('get_parent_links'));const link=links.find(row=>row.parent_id===parent.id);assert.ok(link);
 ok(await student.client.rpc('respond_parent_link',{link_id:link.id,decision:'approved'}));
 ok(await student.client.rpc('log_study_session',{chosen_subject:'Mathematics',chosen_grade:'Grade 12',request_id:randomUUID()}));
 assert.ok(ok(await parent.client.from('study_progress').select('*').eq('student_id',student.id)).length>0);
 ok(await student.client.rpc('respond_parent_link',{link_id:link.id,decision:'revoked'}));
 assert.deepEqual(ok(await parent.client.from('study_progress').select('*').eq('student_id',student.id)),[]);
 console.log('PASS: real learner-approved parent consent, progress read and revocation');
 const topic={student_id:student.id,student_email:student.email,subject:'Mathematics',topic_id:'math_algebra'};
 ok(await student.client.from('syllabus_progress').upsert(topic,{onConflict:'student_id,subject,topic_id'}));
 ok(await student.client.from('syllabus_progress').upsert(topic,{onConflict:'student_id,subject,topic_id'}));
 assert.equal(ok(await student.client.from('syllabus_progress').select('*')).length,1);
 assert.deepEqual(ok(await other.client.from('syllabus_progress').select('*')),[]);
 ok(await student.client.from('nbt_planner_progress').upsert({student_id:student.id,student_email:student.email,completed_sessions:{'4_Monday':true}},{onConflict:'student_id'}));
 assert.equal(ok(await student.client.from('nbt_planner_progress').select('*').single()).completed_sessions['4_Monday'],true);
 console.log('PASS: real syllabus/NBT API persistence, uniqueness and privacy');
 const file=student.id+'/'+randomUUID()+'.pdf';const bytes=new Uint8Array([37,80,68,70,45,49,46,52]);
 ok(await student.client.storage.from('application_documents').upload(file,bytes,{contentType:'application/pdf'}));
 assert.ok((await other.client.storage.from('application_documents').download(file)).error);
 assert.deepEqual(new Uint8Array(await ok(await student.client.storage.from('application_documents').download(file)).arrayBuffer()),bytes);
 const signed=ok(await student.client.storage.from('application_documents').createSignedUrl(file,60));localOnly(signed.signedUrl);
 const downloaded=await fetch(signed.signedUrl);assert.equal(downloaded.status,200);assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()),bytes);
 assert.ok((await other.client.storage.from('application_documents').createSignedUrl(file,60)).error);
 ok(await student.client.storage.from('application_documents').upload(file,bytes,{contentType:'application/pdf',upsert:true}));
 ok(await student.client.storage.from('application_documents').remove([file]));
 assert.ok((await student.client.storage.from('application_documents').download(file)).error);
 console.log('PASS: real private binary upload/download/replacement/deletion and cross-account denial');
 // This approval exercises the actual administrator RPC, not a service-role impersonation.
 const moderator=await account('student'),newTutor=await account('student_tutor');
 ok(await admin.from('users').update({role:'admin'}).eq('id',moderator.id));
 assert.ok((await moderator.client.rpc('approve_account',{target_id:student.id,approved_role:'student_tutor'})).error);
 assert.ok((await moderator.client.rpc('approve_account',{target_id:newTutor.id,approved_role:'sace_tutor'})).error);
 assert.ok((await student.client.rpc('save_tutor_name',{p_first:'Synthetic',p_surname:'Student'})).error);
 // Only active administrator can inspect selected tutor's onboarding and document evidence.
 const legalEvidence=ok(await moderator.client.rpc('tutor_application_legal_evidence',{p_user:newTutor.id}));
 assert.equal(legalEvidence.user_id,newTutor.id);assert.equal(legalEvidence.native_signing_active,false);
 assert.deepEqual(legalEvidence.consents.map(x=>x.consent_type).sort(),['privacy_and_terms','tutor_service_agreement']);
 assert.ok(legalEvidence.consents.every(x=>x.consent_given===true&&x.consent_date));
 assert.equal(legalEvidence.consents.find(x=>x.consent_type==='tutor_service_agreement').version,'1.0.0');
 assert.ok(!JSON.stringify(legalEvidence).includes('ip_address')&&!JSON.stringify(legalEvidence).includes('user_agent'));
 assert.equal(legalEvidence.documents.length,8);
 assert.ok(legalEvidence.documents.every(x=>!x.current_acceptance));
 assert.ok((await student.client.rpc('tutor_application_legal_evidence',{p_user:newTutor.id})).error);
 assert.ok((await newTutor.client.rpc('tutor_application_legal_evidence',{p_user:newTutor.id})).error);
 assert.ok((await moderator.client.rpc('tutor_application_legal_evidence',{p_user:student.id})).error);
 const noConsentTutor=await account('student_tutor');
 ok(await admin.from('user_consents').delete().eq('user_id',noConsentTutor.id));
 assert.deepEqual(ok(await moderator.client.rpc('tutor_application_legal_evidence',{p_user:noConsentTutor.id})).consents,[]);
 assert.ok((await moderator.client.rpc('approve_account',{target_id:noConsentTutor.id,approved_role:'student_tutor'})).error);
 const approval=ok(await moderator.client.rpc('approve_account',{target_id:newTutor.id,approved_role:'student_tutor'}));
 assert.equal(ok(await moderator.client.rpc('approve_account',{target_id:newTutor.id,approved_role:'student_tutor'})).notification_id,approval.notification_id);
 assert.equal(ok(await newTutor.client.from('tutor_profiles').select('user_id,is_verified').eq('user_id',newTutor.id).single()).is_verified,true);
 assert.deepEqual(ok(await other.client.from('action_notifications').select('id').eq('id',approval.notification_id)),[]);
 assert.equal(ok(await newTutor.client.rpc('save_tutor_name',{p_first:'Synthetic',p_surname:'Tutor Example'})).status,'pending_review');
 assert.notEqual(ok(await newTutor.client.from('users').select('full_name').eq('id',newTutor.id).single()).full_name,'Synthetic Tutor Example');
 assert.ok((await student.client.rpc('tutor_name_review_queue')).error);
 assert.ok((await newTutor.client.from('users').update({full_name:'Unreviewed'}).eq('id',newTutor.id)).error);
 const pendingName=ok(await newTutor.client.rpc('own_tutor_name_request'));
 assert.equal(pendingName.requested_name,'Synthetic Tutor Example');assert.ok(pendingName.requested_at);
 assert.ok((await student.client.rpc('own_tutor_name_request')).error);
 assert.equal(ok(await pendingTutor.client.rpc('own_tutor_name_request')),null);
 const decision={p_user:newTutor.id,p_expected:'Synthetic Tutor Example',p_requested_at:pendingName.requested_at,p_approve:true,p_reason:'Synthetic credential identity match'};
 assert.ok((await newTutor.client.rpc('review_tutor_name',decision)).error);
 assert.ok((await moderator.client.rpc('review_tutor_name',{...decision,p_requested_at:'2000-01-01T00:00:00Z'})).error);
 assert.ok((await moderator.client.rpc('review_tutor_name',{...decision,p_reason:''})).error);
 assert.equal(ok(await moderator.client.rpc('review_tutor_name',decision)),true);
 assert.equal(ok(await newTutor.client.rpc('own_tutor_name_request')),null);
 const history=ok(await moderator.client.rpc('tutor_name_decision_history',{p_user:newTutor.id}));
 assert.equal(history.length,1);assert.equal(history[0].reviewer_id,moderator.id);assert.equal(history[0].requested_name,'Synthetic Tutor Example');assert.equal(history[0].approved,true);assert.ok(history[0].requested_at&&history[0].decided_at);
 assert.ok((await newTutor.client.rpc('tutor_name_decision_history',{p_user:newTutor.id})).error);
 assert.equal(ok(await newTutor.client.rpc('save_tutor_name',{p_first:'Rejected',p_surname:'Example'})).status,'pending_review');
 const rejectedPending=ok(await newTutor.client.rpc('own_tutor_name_request'));
 assert.equal(ok(await moderator.client.rpc('review_tutor_name',{...decision,p_expected:'Rejected Example',p_requested_at:rejectedPending.requested_at,p_approve:false,p_reason:'Synthetic identity did not match'})),true);
 assert.equal(ok(await newTutor.client.rpc('own_tutor_name_request')),null);
 assert.equal(ok(await moderator.client.rpc('tutor_name_decision_history',{p_user:newTutor.id})).filter(x=>x.approved===false).length,1);
 assert.equal(ok(await newTutor.client.from('users').select('full_name').eq('id',newTutor.id).single()).full_name,'Synthetic Tutor Example');
 assert.equal(ok(await newTutor.client.from('tutor_profiles').select('full_name,is_verified').eq('user_id',newTutor.id).single()).full_name,'Synthetic Tutor Example');
 assert.ok((await newTutor.client.rpc('save_tutor_name',{p_first:'',p_surname:'Tutor'})).error);
 const professionalFile=newTutor.id+'/'+randomUUID()+'.png';
 const picture=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9AAAAABJRU5ErkJggg==','base64');
 ok(await newTutor.client.storage.from('tutor-profile-media').upload(professionalFile,picture,{contentType:'image/png'}));
 assert.ok((await other.client.storage.from('tutor-profile-media').upload(newTutor.id+'/'+randomUUID()+'.png',picture,{contentType:'image/png'})).error);
 const professionalUrl=newTutor.client.storage.from('tutor-profile-media').getPublicUrl(professionalFile).data.publicUrl;localOnly(professionalUrl);
 ok(await newTutor.client.from('tutor_profiles').update({bio:'Verified local profile edit',avatar_url:professionalUrl.replace(/^http:/, 'https:'),subjects:['Mathematics'],hourly_rate:0}).eq('user_id',newTutor.id));
 assert.equal(ok(await student.client.from('tutor_directory').select('bio').eq('user_id',newTutor.id).single()).bio,'Verified local profile edit');

 // Legacy approved tutor with an incomplete credential record: document current listing behaviour and a reversible hold.
 // This deliberately does not migrate, revoke, or change any real account.
 const legacyTutor=await account('student_tutor');
 ok(await admin.from('users').update({role:'student_tutor',is_verified:true,tutor_type:null,university:null,student_number:null}).eq('id',legacyTutor.id));
 const legacyProfile=ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true,bio:'Synthetic legacy approved tutor',avatar_url:professionalUrl.replace(/^http:/,'https:'),subjects:['Mathematics'],hourly_rate:0}).eq('user_id',legacyTutor.id).select('id').single());
 assert.deepEqual(ok(await student.client.from('tutor_directory').select('user_id,full_name').eq('user_id',legacyTutor.id)).map(x=>x.user_id),[legacyTutor.id]);
 assert.deepEqual(ok(await student.client.rpc('public_tutors',{p_id:legacyProfile.id})).map(x=>x.id),[legacyProfile.id]);
 // New approval logic cannot reconfirm a legacy application missing category/credentials.
 assert.ok((await moderator.client.rpc('approve_account',{target_id:legacyTutor.id,approved_role:'student_tutor'})).error);
 assert.equal(ok(await legacyTutor.client.rpc('save_tutor_name',{p_first:'Legacy',p_surname:'Correction'})).status,'pending_review');
 assert.notEqual(ok(await legacyTutor.client.from('users').select('full_name').eq('id',legacyTutor.id).single()).full_name,'Legacy Correction');
 // Simulate an explicit authorised administrator hold on tutor verification (account stays active).
 ok(await admin.from('tutor_profiles').update({is_verified:false}).eq('user_id',legacyTutor.id));
 assert.deepEqual(ok(await student.client.from('tutor_directory').select('user_id').eq('user_id',legacyTutor.id)),[]);
 assert.deepEqual(ok(await student.client.rpc('public_tutors',{p_id:legacyProfile.id})),[]);
 assert.equal(ok(await legacyTutor.client.from('users').select('is_active,role').eq('id',legacyTutor.id).single()).is_active,true);
 assert.ok((await legacyTutor.client.from('tutor_profiles').update({is_verified:true}).eq('user_id',legacyTutor.id)).error);
 // Restore only the disposable test fixture to prove reversibility; never implicitly restore an actual applicant.
 ok(await admin.from('tutor_profiles').update({is_verified:true}).eq('user_id',legacyTutor.id));
 assert.deepEqual(ok(await student.client.rpc('public_tutors',{p_id:legacyProfile.id})).map(x=>x.id),[legacyProfile.id]);
 ok(await newTutor.client.storage.from('tutor-profile-media').remove([professionalFile]));
 const cancelled=ok(await student.client.rpc('cancel_booking',{booking_id:booking.id,cancellation_message:'I am cancelling; please rearrange your day.'}));
 assert.equal(cancelled.refund_eligibility,'no_payment');assert.equal(Number(sponsoredCancellation.refundable_amount),0);
 assert.equal(cancelled.notification_ids.length,2);
 assert.equal(ok(await student.client.rpc('cancel_booking',{booking_id:booking.id,cancellation_message:'Retry the same cancellation safely.'})).id,booking.id);
 console.log('PASS: real atomic tutor approval/profile edit, media ownership, cancellation and notification isolation');
 const envFile=path.join(root,'edge.env');fs.writeFileSync(envFile,'SMARTBRIDGE_LOCAL_TEST=true\nAPP_BASE_URL=http://127.0.0.1:5173\n');
 worker=spawn(cli,['functions','serve','--env-file',envFile,'--workdir',root],{stdio:'ignore'});
 const endpoint=url+'/functions/v1/check-rate-limit';let response;
 for(let attempt=0;attempt<60;attempt++){
  try{response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+student.token,apikey:status.ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'posts'})});if(response.status===200)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
 assert.equal(response?.status,200,'Local Edge runtime must serve its checked sources');
 ok(await student.client.rpc('join_study_room',{chosen_room:'math'}));
 const intent={room_id:'math',type:'Note',title:'Local runtime note',body:'Disposable fixture',request_id:randomUUID()};
 async function post(){const result=await fetch(url+'/functions/v1/moderate-post',{method:'POST',headers:{Authorization:'Bearer '+student.token,apikey:status.ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify(intent)});assert.equal(result.status,200);return result.json();}
 const submitted=await post();assert.equal(submitted.status,'pending');assert.equal((await post()).id,submitted.id);
 assert.deepEqual(ok(await other.client.from('study_room_posts').select('id').eq('id',submitted.id)),[]);
 console.log('PASS: real Edge authorization/runtime, queued study content and idempotent retry');
 const notificationResponse=await fetch(url+'/functions/v1/dispatch-notifications',{method:'POST',headers:{Authorization:'Bearer '+student.token,apikey:status.ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({event_ids:cancelled.notification_ids})});
 assert.equal(notificationResponse.status,200);const queued=await notificationResponse.json();assert.equal(queued.failed,2);assert.equal(queued.delivered,false);
 assert.equal(ok(await admin.from('action_notifications').select('email_status').eq('id',cancelled.notification_ids[0]).single()).email_status,'failed');
 console.log('PASS: real notification Edge retains failed email for retry without claiming delivery');
 const staff=await account('student');
 const assigned=ok(await moderator.client.rpc('assign_counselor',{counselor_email:staff.email,learner_email:student.email,school_name:'Disposable School'}));
 assert.equal(ok(await staff.client.rpc('get_counselor_dashboard')).students.length,0);
 assert.ok((await other.client.rpc('assign_counselor',{counselor_email:staff.email,learner_email:other.email,school_name:'Forged School'})).error);
 const legacyCounselor=ok(await admin.from('school_counselors').insert({counselor_email:staff.email,counselor_id:staff.id,school_name:'Disposable legacy profile',student_emails:[student.email,other.email],schools:[{name:'Disposable school',student_emails:[student.email,other.email]}]}).select('id').single());
 for(const learner of [student,other]) assert.deepEqual(ok(await learner.client.from('school_counselors').select('student_emails,schools').eq('id',legacyCounselor.id)),[],'No learner can read peer roster even if listed on the legacy profile');
 assert.equal(ok(await staff.client.from('school_counselors').select('id').eq('id',legacyCounselor.id)).length,1);
 assert.equal(ok(await operator.client.from('school_counselors').select('id').eq('id',legacyCounselor.id)).length,1);
 console.log('PASS: legacy roster denied to listed learners; authorized counselor and administrator remain permitted');
 ok(await student.client.rpc('respond_counselor_link',{link_id:assigned,decision:'approved'}));
 const application=ok(await student.client.from('university_applications').insert({student_id:student.id,student_email:student.email,university_name:'Disposable University',stage:'Saved',created_by:student.id}).select('id').single());
 const staffReport=ok(await staff.client.rpc('get_counselor_dashboard'));
 assert.equal(staffReport.students.length,1);assert.equal(staffReport.students[0].id,student.id);assert.equal(staffReport.applications.length,1);
 assert.ok(!('metadata' in staffReport.students[0]));assert.ok((await other.client.rpc('get_counselor_dashboard')).error);
 const reminder=ok(await staff.client.rpc('queue_counselor_reminder',{learner_id:student.id}));
 assert.equal(ok(await staff.client.rpc('queue_counselor_reminder',{learner_id:student.id})),reminder);
 assert.ok((await staff.client.rpc('queue_counselor_reminder',{learner_id:other.id})).error);
 await staff.client.realtime.setAuth(staff.token);
 const beforeRevision=ok(await staff.client.from('counselor_dashboard_signals').select('revision').eq('counselor_id',staff.id).single()).revision;
 let signalResolve;const signal=new Promise(resolve=>{signalResolve=resolve;});
 // WebSocket join acknowledgement can precede the actual replication listener.
 let readyResolve,readyReject;const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
 const readyTimer=setTimeout(()=>readyReject(new Error('Staff Realtime replication readiness unavailable')),20000);
 const staffChannel=staff.client.channel('staff-signal-acceptance')
  .on('system',{},payload=>{if(payload.extension==='postgres_changes' && payload.status==='ok'){clearTimeout(readyTimer);readyResolve();}})
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'counselor_dashboard_signals',filter:'counselor_id=eq.'+staff.id,select:['counselor_id']},payload=>signalResolve(payload));
 staffChannel.subscribe(status=>{if(status==='CHANNEL_ERROR'){clearTimeout(readyTimer);readyReject(new Error('Staff Realtime subscription failed'));}});
 await ready;
 ok(await student.client.from('university_applications').update({stage:'Started'}).eq('id',application.id));
 const afterRevision=ok(await staff.client.from('counselor_dashboard_signals').select('revision').eq('counselor_id',staff.id).single()).revision;assert.ok(afterRevision>beforeRevision,'Staff signal trigger must advance');
 let eventTimer;const signalEvent=await Promise.race([signal,new Promise((_,reject)=>{eventTimer=setTimeout(()=>reject(new Error('Staff Realtime signal missing')),20000);})]);clearTimeout(eventTimer);
 assert.equal(signalEvent.new.counselor_id,staff.id);assert.deepEqual(Object.keys(signalEvent.new),['counselor_id'],'Realtime service must honor selected-column projection');await staff.client.removeChannel(staffChannel);
 ok(await student.client.rpc('respond_counselor_link',{link_id:assigned,decision:'revoked'}));
 assert.equal(ok(await staff.client.rpc('get_counselor_dashboard')).students.length,0);
 assert.ok((await staff.client.rpc('queue_counselor_reminder',{learner_id:student.id})).error);
 console.log('PASS: real staff assignment, learner consent/revocation, scoped roster, daily reminder deduplication and Realtime delivery');


 // Fictional local service only: same-role profile verification loss and scoped Realtime.
 // Use the established disposable Auth workflow, localhost guard and SDK listener.
 // Earlier tests intentionally deactivate the original tutor; preserve that denial.
 const controlTutor=await account('student_tutor');
 ok(await moderator.client.rpc('approve_account',{target_id:controlTutor.id,approved_role:'student_tutor'}));
 const signalOk=(label,result)=>{if(result.error)throw new Error('Tutor signal fixture '+label+': '+result.error.message);return result.data;};
 const controlBefore=signalOk('control baseline',await controlTutor.client.from('tutor_profiles').select('id,is_verified').eq('user_id',controlTutor.id).single());
 assert.equal(controlBefore.is_verified,true);
 assert.equal(signalOk('control active role',await controlTutor.client.from('users').select('role,is_active').eq('id',controlTutor.id).single()).is_active,true);
 assert.equal(signalOk('control role',await controlTutor.client.from('users').select('role').eq('id',controlTutor.id).single()).role,'student_tutor');
 // This proves signal delivery/readback, not browser unmounting or reconnect catch-up.
 const ownVerifiedBefore=signalOk('own baseline',await newTutor.client.from('tutor_profiles').select('id,is_verified').eq('user_id',newTutor.id).single());
 assert.equal(ownVerifiedBefore.is_verified,true);
 const roleBefore=signalOk('own role readback',await newTutor.client.from('users').select('role').eq('id',newTutor.id).single()).role;
 assert.equal(roleBefore,'student_tutor');
 await newTutor.client.realtime.setAuth(newTutor.token);
 const tutorEvents=[];
 let tutorReadyResolve,tutorReadyReject;
 const tutorReady=new Promise((resolve,reject)=>{tutorReadyResolve=resolve;tutorReadyReject=reject;});
 const tutorReadyTimer=setTimeout(()=>tutorReadyReject(new Error('Tutor Realtime verification readiness unavailable')),20000);
 const tutorChannel=newTutor.client.channel('tutor-profile-revocation-local-fixture')
  .on('system',{},payload=>{if(payload.extension==='postgres_changes'&&payload.status==='ok'){clearTimeout(tutorReadyTimer);tutorReadyResolve();}})
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'tutor_profiles',filter:'user_id=eq.'+newTutor.id,select:['id']},payload=>tutorEvents.push(payload.new));
 tutorChannel.subscribe(state=>{if(state==='CHANNEL_ERROR'){clearTimeout(tutorReadyTimer);tutorReadyReject(new Error('Tutor Realtime subscription failed'));}});
 async function waitTutorEvents(count){
  const deadline=Date.now()+20000;
  while(tutorEvents.length<count&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
  assert.equal(tutorEvents.length,count,'Expected exact count of scoped tutor signals');
  for(const event of tutorEvents){assert.equal(event.id,ownVerifiedBefore.id);assert.deepEqual(Object.keys(event),['id'],'Only scoped identifier should be delivered');}
 }
 try{
  await tutorReady;
  // Other fictional tutor is outside the listener scope; benign own change is the positive control.
  assert.equal(signalOk('control benign update',await admin.from('tutor_profiles').update({updated_at:new Date().toISOString()}).eq('user_id',controlTutor.id).select('id').single()).id,controlBefore.id);
  await new Promise(resolve=>setTimeout(resolve,300));assert.deepEqual(tutorEvents,[],'No other-tutor event in the bounded observation window');
  ok(await admin.from('tutor_profiles').update({updated_at:new Date().toISOString()}).eq('user_id',newTutor.id));
  await waitTutorEvents(1);
  ok(await admin.from('tutor_profiles').update({is_verified:false,updated_at:new Date().toISOString()}).eq('user_id',newTutor.id));
  await waitTutorEvents(2);
  const denied=signalOk('own revocation readback',await newTutor.client.from('tutor_profiles').select('id,is_verified').eq('user_id',newTutor.id).maybeSingle());
  assert.ok(denied===null||denied.is_verified===false,'Own verification must not read as verified after loss');
  assert.equal(signalOk('own role readback',await newTutor.client.from('users').select('role').eq('id',newTutor.id).single()).role,roleBefore);
  ok(await admin.from('tutor_profiles').update({is_verified:true,updated_at:new Date().toISOString()}).eq('user_id',newTutor.id));
  await waitTutorEvents(3);
  await new Promise(resolve=>setTimeout(resolve,300));assert.equal(tutorEvents.length,3,'No further event in the bounded observation window');
  assert.equal(signalOk('own restoration readback',await newTutor.client.from('tutor_profiles').select('is_verified').eq('user_id',newTutor.id).single()).is_verified,true);
  assert.equal(signalOk('own role readback',await newTutor.client.from('users').select('role').eq('id',newTutor.id).single()).role,roleBefore);
  assert.deepEqual(signalOk('control final readback',await controlTutor.client.from('tutor_profiles').select('id,is_verified').eq('user_id',controlTutor.id).single()),controlBefore);
  assert.equal(ok(await tutor.client.rpc('is_tutor',{user_id:tutor.id})),false,'Earlier inactive tutor denial remains in force');
  assert.deepEqual(signalOk('inactive own profile denial',await tutor.client.from('tutor_profiles').select('id').eq('user_id',tutor.id)),[]);
  console.log('PASS: disposable same-role tutor profile verification loss/recovery, owner-scoped projected Realtime signal and authoritative readback');
 }finally{clearTimeout(tutorReadyTimer);await newTutor.client.removeChannel(tutorChannel);}

}finally{worker?.kill('SIGTERM');try{await command(['stop']);}catch{}fs.rmSync(root,{recursive:true,force:true});}})().catch(error=>{console.error(clean(error.message));process.exitCode=1;});
