const { chromium }=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try {
  let ready=false;
  for(let attempt=0;attempt<100;attempt++) {try {await fetch('http://127.0.0.1:5173/login');ready=true;break;}catch {await new Promise(resolve=>setTimeout(resolve,100));}}
  if(!ready) throw new Error('Test server did not start');
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH} : {})});
 const errors=[]; const writes=[];
 const context=await browser.newContext();
 const page=await context.newPage(); page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR',e.message)});
 const bookmarkResource='00000000-0000-4000-8000-000000009901',bookmarkId='00000000-0000-4000-8000-000000009902';let bookmarkFixture=false,bookmarkPresent=true;
 let resourceFixture=false, resourceFailure=false;const resourceRequests=[];
 let privateRating=null;const feedbackWrites=[];const rawRatingRequests=[];
 let wrongAccountProfile=false,homeFixture=false;const accountProjection='id,role,is_super_admin,onboarding_complete,is_active,is_verified,is_premium,trial_started_at,full_name,created_at';let profile={id:'00000000-0000-4000-8000-000000000101',email:'learner@example.test',full_name:'Test Learner',role:'user',onboarding_complete:false,is_active:true,is_super_admin:false};
 const authUser={id:profile.id,email:profile.email,user_metadata:{full_name:profile.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEiLCJleHAiOjQxMDI0NDQ4MDAsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 let failResult=true, failBooking=true, failOnboarding=false;
 let opportunitiesEnabled=true;
 let hasPremium=false;let examRows=[];const examWrites=[];
 let topicRows=[];let nbtProgress=null;let failNbtSave=true;
 let priceRows=[{product:'student',amount_cents:2000,revision:1},{product:'parent',amount_cents:5000,revision:1},{product:'tutor_pro',amount_cents:15000,revision:1}];
 let counselorRosterApproved=true; let counselorLinkState='';
 let legalRows=[];
 const deferredRequests=[];
 let dashboardResourcesFail=false,dashboardAnnouncementsFail=false,parentDirectoryFail=false;
 const deferredTables=['school_counselors','simulations','sim_quizzes','flashcards','weak_concepts','student_analytics','forum_answers','chat_rooms','chat_typing_status','tutor_applications','student_requests','tutor_verification_requests','school_subject_averages','booking_reschedule_requests'];
 const tutor={id:'tutor-1',user_id:'tutor-user',user_email:'tutor@example.test',full_name:'Test Tutor',hourly_rate:100,subjects:['Mathematics'],grades:['Grade 12'],is_verified:true,is_active:true,rating:5};
 const tutorReviewCalls=[],rawTutorReviewCalls=[];
 const bookingCalls=[];let links=[];let bookingRows=[];let paymentOrderRows=[];let sessionCalls=[];let sessions=0;let progressReadFail=false,studyReplyLost=true;let reminderRows=[];let goalRows=[];const contractWrites=[];let roomPosts=[{id:'00000000-0000-4000-8000-000000000201',room_id:'math',author_id:'00000000-0000-4000-8000-000000000202',author_name:'other_owl',is_mine:false,type:'Note',title:'Approved note',body:'Safe study content',moderation_status:'approved',created_at:'2026-10-13T10:00:00Z'}];const studyCalls=[];let denyStudyQuota=true,failStudyPost=true,imageCapacityDenied=false,roomReplies=[],studyMemberships=[],failRoomList=true,oldStudyBackend=true,failJoin=true,failReplies=true,studyControlFixture=false,studyRestrictionActive=false,communityUsername=null;const joinStudyCalls=[],studyModerationCalls=[],studyImageControlCalls=[],identityCalls=[];let studyImageMode={uploads_enabled:true,peer_reads_enabled:true,reserved_bytes:1000,linked_bytes:1000};

 // Keep browser fixtures isolated from live providers and third-party embeds.
 await context.route('**/*',route=>{const host=new URL(route.request().url()).hostname;return host==='127.0.0.1'||host==='smartbridge-test.supabase.co'?route.continue():route.abort();});
 await context.route('https://smartbridge-test.supabase.co/**', async route=>{
  const req=route.request(),url=new URL(req.url()); let data=[];let status=200;
  if(deferredTables.includes(url.pathname.split('/').at(-1))) deferredRequests.push(url.pathname);
  if(url.pathname==='/rest/v1/resources'&&url.searchParams.get('select')==='id,title,subject,grade,type,is_premium'&&dashboardResourcesFail){status=503;data={message:'Fixture resource outage'};}
  if(url.pathname==='/rest/v1/platform_announcements'&&dashboardAnnouncementsFail){status=503;data={message:'Fixture announcement outage'};}
  if(url.pathname==='/rest/v1/resources'&&homeFixture&&url.searchParams.get('select')==='id,title,subject,grade,type,is_premium,file_url,is_approved,is_archived'){
    assert.equal(url.searchParams.get('grade'),'eq.Grade 12');assert.match(url.searchParams.get('subject'),/Mathematics/);assert.match(url.searchParams.get('subject'),/Physical Sciences/);
    data=[{id:'home-math',title:'Scoped maths worksheet',subject:'Mathematics',grade:'Grade 12',type:'Worksheet',is_approved:true,is_archived:false,is_premium:false}];
  }
  if(url.pathname==='/rest/v1/resource_ratings') {rawRatingRequests.push(url.pathname);status=403;data={message:'Raw rating table denied'};}
  if(url.pathname==='/rest/v1/rpc/resource_rating_summary') {
   assert.deepEqual(Object.keys(req.postDataJSON()),['p_resource_id']);
   data={count:privateRating?3:2,average:privateRating?4.33:4,mine:privateRating};
  }
  if(url.pathname==='/rest/v1/rpc/save_resource_feedback') {
   const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['p_comment','p_rating','p_resource_id','p_update_comment']);
   feedbackWrites.push(body);privateRating={rating:body.p_rating,comment:body.p_comment};data=true;
  }
  if(url.pathname==='/rest/v1/caps_documents'&&resourceFixture){
   assert.equal(req.method(),'GET','Learners must not write document download counters');
   resourceRequests.push(url.searchParams.toString());
   if(resourceFailure){status=503;data={message:'Fixture library temporarily unavailable'};}
   else data=[{id:'caps-shared',title:'Shared FET policy fixture',subject:'Mathematics',grade:'All Grades',document_type:'CAPS',file_url:'https://www.education.gov.za/example.pdf',download_count:0}];
  }
  if(url.pathname==='/rest/v1/tutor_reviews') {rawTutorReviewCalls.push(url.pathname);status=403;data={message:'Raw tutor reviews denied'};}
  if(url.pathname==='/rest/v1/rpc/submit_verified_tutor_review') {
   const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['p_booking_id','p_comment','p_rating']);
   tutorReviewCalls.push(body);data=tutorReviewCalls.length===1;
  }
  if(url.pathname==='/rest/v1/rpc/public_tutor_review_summary') data=[];
  if(url.pathname==='/rest/v1/rpc/private_tutor_feedback') data=[];
  if(url.pathname==='/rest/v1/syllabus_progress') {
    if(req.method()==='POST') {const value=req.postDataJSON();const row=Array.isArray(value)?value[0]:value;assert.equal(row.student_id,profile.id);topicRows=[row];data=topicRows;}
    else if(req.method()==='DELETE') {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);topicRows=[];data=[];}
    else {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);data=topicRows;}
  }
  if(url.pathname==='/rest/v1/nbt_planner_progress') {
    if(req.method()==='POST') {const body=req.postDataJSON();assert.equal(body.student_id,profile.id);assert.equal(body.student_email,profile.email);if(failNbtSave){failNbtSave=false;status=503;data={message:'Test save unavailable'};}else{nbtProgress=body;data=body;}}
    else {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);data=nbtProgress;}
  }
  if(url.pathname==='/rest/v1/legal_documents') {
    if(req.method()==='POST') {assert.equal(profile.role,'admin');const body=req.postDataJSON();legalRows=[{...body,id:'legal-fixture',revision:1,document_sha256:'a'.repeat(64)}];data=[{id:'legal-fixture'}];}
    else if(req.method()==='PATCH') {assert.equal(profile.role,'admin');assert.equal(url.searchParams.get('revision'),'eq.1');legalRows=legalRows.map(row=>({...row,...req.postDataJSON(),revision:2}));data=[{id:'legal-fixture'}];}
    else if(req.method()==='DELETE') {assert.equal(profile.role,'admin');assert.equal(url.searchParams.get('revision'),'eq.2');legalRows=[];data=[{id:'legal-fixture'}];}
    else data=url.searchParams.get('is_published')==='eq.true'?legalRows.filter(row=>row.is_published):legalRows;
  }
  if(url.pathname==='/rest/v1/subscription_prices') data=priceRows;
  if(url.pathname==='/rest/v1/rpc/set_subscription_price') {const body=req.postDataJSON();assert.equal(profile.role,'admin');priceRows=priceRows.map(row=>row.product===body.product_key?{...row,amount_cents:body.new_amount_cents,revision:row.revision+1}:row);data=priceRows.find(row=>row.product===body.product_key);}
  if(url.pathname==='/rest/v1/application_deadlines') data=[{id:'nbt-date',event_name:'Test NBT',category:'NBT',date:'2099-12-01',is_active:true,is_approved:true}];
  if(url.pathname==='/rest/v1/rpc/get_counselor_dashboard') data={students:counselorRosterApproved?[{id:'00000000-0000-4000-8000-000000004013',email:'roster@example.test',full_name:'Roster Learner'}]:[],applications:[],documents:[]};
  if(url.pathname==='/rest/v1/rpc/queue_counselor_reminder') {assert.equal(req.postDataJSON().learner_id,'00000000-0000-4000-8000-000000004013');data='00000000-0000-4000-8000-000000004020';}
  if(url.pathname==='/rest/v1/rpc/get_counselor_sharing_requests') data=counselorLinkState?[{id:'00000000-0000-4000-8000-000000004021',school_name:'Fixture School',status:counselorLinkState}]:[];
  if(url.pathname==='/rest/v1/rpc/respond_counselor_link') {counselorLinkState=req.postDataJSON().decision;data=true;}
  if(url.pathname==='/auth/v1/user') data=authUser;
  if(url.pathname==='/rest/v1/rpc/my_feature_access') data=[{feature_key:'opportunities',is_enabled:opportunitiesEnabled,locked_message:'Opportunities are currently locked.'}];
  if(url.pathname==='/auth/v1/token') data=session;
  if(url.pathname==='/rest/v1/rpc/admin_assurance_status')data={required:false,verified:false};
  if(url.pathname==='/rest/v1/users') {
    const accountRead=req.method()==='GET'&&url.searchParams.get('select')===accountProjection;
    if(accountRead)assert.equal(url.searchParams.get('id'),'eq.'+authUser.id);
    if(req.method()==='PATCH'&&Object.hasOwn(req.postDataJSON(),'communication_preferences')){
      const pref=req.postDataJSON().communication_preferences;
      assert.ok(pref===null||['email','sms','whatsapp','all'].includes(pref),'Live nullable communication preference constraint');
      assert.equal(url.searchParams.get('id'),'eq.'+profile.id);
      profile={...profile,communication_preferences:pref};
    }
    const object=accountRead&&wrongAccountProfile?{...profile,id:'foreign-profile',role:'admin',is_super_admin:true}:{...profile,communication_preferences:profile.communication_preferences??null};
    data=req.headers().accept?.includes('vnd.pgrst.object')?object:[object];
  }
  if(url.pathname==='/rest/v1/rpc/complete_onboarding') {if(failOnboarding){failOnboarding=false;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Setup temporarily unavailable. Please retry.'})});return;}writes.push(req.postDataJSON());const chosen=req.postDataJSON().requested_role;profile={...profile,role:chosen.includes('tutor')?'tutor_pending':chosen,onboarding_complete:true};data=profile;}
  if(url.pathname==='/rest/v1/quizzes') data=[{id:'quiz-1',title:'Test Quiz',subject:'Mathematics',grade:'Grade 12',questions:[{question:'Test question?',options:['A','B','C','D'],correct_index:0,explanation:'Test explanation'}]}];
  if(url.pathname==='/rest/v1/quiz_results' && req.method()==='POST') { const body=req.postDataJSON();writes.push(body); if(failResult){failResult=false;status=403;data={message:'Test save failure',code:'42501'};}else data={...body,id:'result-1'}; }
  if(url.pathname==='/rest/v1/tutor_profiles') data=['sace_tutor','tutor'].includes(profile.role) ? (url.searchParams.get('select')==='is_verified'?{is_verified:true}:{id:'synthetic-tutor-profile',user_id:profile.id,is_verified:true,subjects:['Mathematics'],bio:'Fixture tutor',hourly_rate:100}) : null;
  if(url.pathname==='/rest/v1/subscriptions' && hasPremium) data=[{id:'subscription-test',status:'active',end_date:'2099-12-31'}];
  if(url.pathname==='/rest/v1/exam_schedule') {
    if(req.method()==='POST') {const body=req.postDataJSON();assert.equal(body.student_id,profile.id);assert.equal(body.student_email,profile.email);assert.match(body.id,/^[0-9a-f-]{36}$/);examWrites.push(body);data={...body,is_published:false,is_completed:false,updated_at:'2026-12-24T00:00:00Z'};examRows=[data];}
    else if(req.method()==='DELETE') {assert.equal(url.searchParams.get('id'),'eq.'+examRows[0].id);assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);assert.equal(url.searchParams.get('is_published'),'eq.false');examRows=[];data=[];}
    else {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);const exact=url.searchParams.get('id');data=exact?examRows.find(r=>'eq.'+r.id===exact)||null:examRows;}
  }
  if(url.pathname==='/rest/v1/study_reminders') {
    if(req.method()==='POST') { const body=req.postDataJSON();const row=Array.isArray(body)?body[0]:body;assert.ok(row.time);assert.equal('reminder_time' in row,false);assert.equal(row.student_id,profile.id);contractWrites.push(row);reminderRows=[{...row,id:'reminder-1'}];data=reminderRows[0]; }
    else {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);assert.equal(url.searchParams.get('select')?.includes('reminder_time'),false);data=reminderRows;}
  }
  if(url.pathname==='/rest/v1/weekly_goals') {
    if(req.method()==='POST') { const body=req.postDataJSON();const row=Array.isArray(body)?body[0]:body;assert.ok(row.week_start);assert.ok(row.target);assert.equal('target_value' in row,false);assert.equal(row.student_id,profile.id);contractWrites.push(row);goalRows=[{...row,id:'goal-1'}];data=goalRows[0]; }
    else {assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);assert.equal(url.searchParams.has('week_start_date'),false);data=goalRows;}
  }
  if(url.pathname==='/rest/v1/tutor_directory') {if(parentDirectoryFail&&profile.role==='parent'){status=503;data={message:'Fixture outage'};}else data=[tutor];}
  if(url.pathname==='/rest/v1/tutor_bookings') data=bookingRows;
  if(url.pathname==='/rest/v1/payment_orders') data=paymentOrderRows;
  if(url.pathname==='/rest/v1/study_sessions'&&profile.role==='student'&&url.searchParams.get('select')==='subject,date,hour') {const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));const today=parts.year+'-'+parts.month+'-'+parts.day;assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);data=sessions?[{subject:'Mathematics',date:today,hour:23}]:[];}
  if(url.pathname==='/rest/v1/resource_bookmarks'&&bookmarkFixture){
   assert.equal(url.searchParams.get('user_id'),'eq.'+profile.id);
   if(req.method()==='DELETE'){assert.equal(url.searchParams.get('id'),'eq.'+bookmarkId);bookmarkPresent=false;data=[{id:bookmarkId}];}
   else data=bookmarkPresent?[{id:bookmarkId,resource_uuid:bookmarkResource,resource_id:bookmarkResource,resource_title:'Saved worksheet fixture',subject:'Mathematics',grade:'Grade 12',created_at:'2026-12-21T12:00:00Z'}]:[];
  }
  if(url.pathname==='/rest/v1/resources'&&bookmarkFixture&&url.searchParams.get('id')==='eq.'+bookmarkResource){assert.equal(url.searchParams.get('is_approved'),'eq.true');data=[{id:bookmarkResource,title:'Saved worksheet fixture',subject:'Mathematics',grade:'Grade 12',type:'Worksheet',is_approved:true,is_premium:false}];}
  if(url.pathname==='/rest/v1/study_progress') {const trackedSubjectRead=profile.role==='student'&&url.searchParams.get('select')==='id,subject,grade,study_sessions,last_access';if(trackedSubjectRead)assert.equal(url.searchParams.get('student_id'),'eq.'+profile.id);if(trackedSubjectRead&&progressReadFail){status=503;data={message:'Fixture tracked-subject outage'};}else data=sessions ? [{id:'progress-1',subject:'Mathematics',grade:'Grade 12',study_sessions:sessions,last_access:'2026-10-11'}] : [];}
  if(url.pathname==='/rest/v1/rpc/create_booking') {
    const body=req.postDataJSON();bookingCalls.push(body);
    if(failBooking){failBooking=false;status=503;data={message:'Temporary booking failure'};}
    else {data={id:'booking-1',student_id:profile.id,tutor_email:tutor.user_email,tutor_name:tutor.full_name,subject:body.chosen_subject,date:body.chosen_date,time:body.chosen_time,duration_hours:body.hours,amount:100*body.hours,status:'pending'};bookingRows=[data];}
  }
  if(url.pathname==='/rest/v1/rpc/get_parent_links') data=links;
  if(url.pathname==='/rest/v1/rpc/request_parent_link') {links=[{id:'link-1',parent_id:profile.id,student_id:profile.id,parent_email:'parent@example.test',student_email:'learner@example.test',status:'pending'}];data=true;}
  if(url.pathname==='/rest/v1/rpc/respond_parent_link') {links=links.map(link=>({...link,status:req.postDataJSON().decision}));data=true;}
  if(url.pathname==='/rest/v1/rpc/log_study_session') {const request=req.postDataJSON();sessionCalls.push(request);sessions=new Set(sessionCalls.map(call=>call.request_id)).size;if(studyReplyLost){studyReplyLost=false;status=503;data={message:'Simulated lost acknowledgement after commit'};}else data=request.request_id;}
  if(url.pathname.startsWith('/functions/')) {status=404;data={error:'Not available'};}
  // This flow tests deliberately paused checkout, with the actual catalogue shape.
  if(url.pathname==='/functions/v1/payment-gateways') {status=200;data={checkout_active:false,gateways:[]};}
  if(url.pathname==='/rest/v1/study_rooms') {if(failRoomList){status=503;data={message:'Temporary catalogue failure'};}else data=[{id:'acc',name:'Accounting'},{id:'math',name:'Mathematics'}];}
  if(url.pathname==='/rest/v1/study_room_memberships') {assert.equal(url.searchParams.get('user_id'),'eq.'+profile.id);data=studyMemberships.map(room_id=>({room_id}));}
  if(url.pathname==='/rest/v1/rpc/study_participation_status'){if(oldStudyBackend){status=404;data={code:'PGRST202',message:'Missing backend version'};}else data={restricted:false};}
  if(url.pathname==='/rest/v1/rpc/my_community_username_v1')data={username:communityUsername,can_change_after:'2027-01-24T00:00:00Z'};
  if(url.pathname==='/rest/v1/rpc/claim_community_username_v1'){const args=req.postDataJSON();assert.equal(args.p_expected_current,null);communityUsername=args.p_username;data={ok:true,username:communityUsername};}
  if(url.pathname==='/rest/v1/rpc/study_post_page_v1'){const args=req.postDataJSON();assert.ok(studyMemberships.includes(args.p_room),'Board must not read non-member room');data=roomPosts.filter(p=>p.room_id===args.p_room).slice(args.p_offset,args.p_offset+20).map(({author_id,...post})=>post);}
  if(url.pathname==='/rest/v1/rpc/study_reply_page_v1'){if(failReplies){status=503;data={message:'Temporary reply outage'};}else{const args=req.postDataJSON();data=roomReplies.filter(r=>r.post_id===args.p_post).slice(args.p_offset,args.p_offset+50);}}
  if(url.pathname==='/rest/v1/study_room_posts'||url.pathname==='/rest/v1/study_room_replies')throw Error('Raw study content endpoint');
  if(url.pathname==='/rest/v1/rpc/study_image_mode')data=studyImageMode;
  if(url.pathname==='/rest/v1/rpc/study_image_paths')data=[];
  if(url.pathname==='/rest/v1/rpc/set_study_image_controls'){const args=req.postDataJSON();assert.equal(profile.role,'admin');studyImageControlCalls.push(args);studyImageMode={...studyImageMode,uploads_enabled:args.allow_uploads,peer_reads_enabled:args.allow_peer_reads};data=true;}
  if(url.pathname==='/rest/v1/rpc/study_control_centre')data={rooms:[{id:'math',name:'Mathematics'}],recent:[],posts:[],replies:[],reports:studyControlFixture?[{id:'report-fixture',post_id:'post-fixture',reply_id:'reply-fixture',room_id:'math',reason:'privacy',priority:true,body:'Synthetic reported reply',target_username:'study_peer',target_account_ref:'member-fixture',created_at:'2026-10-13T10:00:00Z'}]:[],restrictions:studyRestrictionActive?[{account_ref:'member-fixture',username:'study_peer',reason:'Fixture safety review'}]:[],report_total:studyControlFixture?53:0,can_restrict:profile.role==='admin'};
  if(url.pathname==='/rest/v1/rpc/review_study_content'){studyModerationCalls.push(req.postDataJSON());data=true;}
  if(url.pathname==='/rest/v1/rpc/set_study_member_restriction'){const args=req.postDataJSON();studyModerationCalls.push(args);studyRestrictionActive=args.restricted;data=true;}
  if(url.pathname==='/rest/v1/rpc/reveal_study_report_identity_v1'){assert.equal(profile.role,'admin');identityCalls.push(req.postDataJSON());data={account_id:'synthetic-real-id',full_name:'Restricted Synthetic Name',email:'restricted@example.invalid'};}
  if(url.pathname==='/rest/v1/rpc/join_study_room'){const id=req.postDataJSON().chosen_room;joinStudyCalls.push(id);if(failJoin){status=503;data={message:'Temporary membership failure'};}else{await new Promise(resolve=>setTimeout(resolve,350));studyMemberships=[...new Set([...studyMemberships,id])];data=true;}}
  if(url.pathname==='/functions/v1/invoke-llm') {status=200;data={response:`## Female reproductive system

The **ovaries** produce ova.

- The uterus supports development.
- The vagina is the birth canal.

| Organ | Function |
| --- | --- |
| Ovary | Produces ova |

Maths example: $x^2 = 4$.`,sources:[{title:'Life Sciences textbook',page:12}],source_mode:'documents_and_general',web_search:'unavailable'};}
  if(url.pathname==='/functions/v1/check-rate-limit') {if(denyStudyQuota){denyStudyQuota=false;status=503;data={error:'Unavailable'};}else{status=200;data={allowed:true};}}
  if(url.pathname==='/functions/v1/moderate-post') {studyCalls.push(req.postDataJSON());if(imageCapacityDenied&&req.postDataJSON().images?.length){status=429;data={error:'Study image capacity reached'};}else if(failStudyPost){failStudyPost=false;status=503;data={error:'Unavailable'};}else{status=200;data={id:'00000000-0000-4000-8000-000000000203',status:'approved',approved:true};roomPosts=[...roomPosts,{...req.postDataJSON(),...data,author_id:profile.id,author_name:'learner_owl',is_mine:true,moderation_status:'approved',created_at:'2026-10-13T10:01:00Z'}];}}
  if(url.pathname==='/functions/v1/moderate-reply') {status=200;data={id:'00000000-0000-4000-8000-000000000204',status:'approved',approved:true};roomReplies=[{...req.postDataJSON(),...data,author_name:'learner_owl',is_mine:true,moderation_status:'approved'}];}
  if(url.pathname==='/functions/v1/report-content') {status=200;data={id:'report-1',status:'received',approved:true};}
  if(url.pathname==='/rest/v1/rpc/archive_study_post') {roomPosts=roomPosts.filter(post=>post.id!==req.postDataJSON().target);data=true;}
  if(url.pathname==='/rest/v1/rpc/study_moderation_queue') data={posts:[],replies:[],reports:[]};

  if(url.pathname==='/auth/v1/user' && req.method()==='PUT') {
    Object.assign(authUser.user_metadata, req.postDataJSON().data || {});
    data=authUser;
  }
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:5173/login');
 await page.getByRole('button',{name:'Sign In',exact:true}).waitFor();
 console.log('PASS: signed-out login loads');
 await page.getByPlaceholder('Email address').fill(profile.email);
 await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');
 await page.getByRole('button',{name:'Sign In',exact:true}).click();
 await page.getByText('Tell us who you are').waitFor();
 await page.getByRole('radio',{name:'Student',exact:true}).check();
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 const nextStep = page.getByRole('button',{name:'Continue',exact:true});
 assert.equal(await nextStep.isDisabled(),true);
 await page.getByLabel('School grade').selectOption('postschool');
 assert.equal(await nextStep.isEnabled(),true);
 await nextStep.click();
 await page.getByText('College or university',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await page.getByLabel('School grade').selectOption('Grade 11');
 assert.equal(await nextStep.isDisabled(),true);
 await page.getByLabel('Mathematics',{exact:true}).check();
 await nextStep.click();
 await page.getByRole('checkbox').check();
 await page.getByRole('button',{name:'Complete Setup',exact:true}).click();
 await page.waitForURL('http://127.0.0.1:5173/student-dashboard');
 assert.equal(writes[0].requested_role,'student');
 // Simulate an account registered before study profiles existed.
 delete authUser.user_metadata.learner_study_profile;
 await page.evaluate(() => {
   for (const key of Object.keys(localStorage).filter(k => k.endsWith('-auth-token'))) {
     const saved = JSON.parse(localStorage.getItem(key));
     if (saved.user?.user_metadata) {
       delete saved.user.user_metadata.learner_study_profile;
       localStorage.setItem(key, JSON.stringify(saved));
     }
   }
 });
 await page.goto('http://127.0.0.1:5173/quiz');
 await page.getByRole('heading',{name:'Complete your study profile'}).waitFor();
 await page.getByLabel('School grade').selectOption('Grade 11');
 const saveProfile = page.getByRole('button',{name:'Save study profile'});
 assert.equal(await saveProfile.isDisabled(),true);
 await page.getByLabel('Mathematics',{exact:true}).check();
 await saveProfile.click();
 await page.getByRole('button',{name:'Start Quiz'}).waitFor();
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 await page.getByRole('button',{name:'My Subjects',exact:true}).click();
 await page.getByRole('link',{name:/Mathematics/}).filter({has:page.locator('p')}).first().waitFor();
 assert.equal(await page.locator('main a[href^="/subjects/phsc"]').count(),0);
 await page.getByRole('button',{name:'Edit study profile'}).click();
 await page.getByLabel('School grade').selectOption('Grade 12');
 await page.getByLabel('Physical Sciences',{exact:true}).check();
 await page.getByRole('button',{name:'Save study profile'}).click();
 await page.locator('a[href^="/subjects/phsc"]').first().waitFor();
 await page.reload();
 await page.getByRole('region',{name:'Study profile'}).getByText(/Grade 12.*Physical Sciences/).waitFor();
 await page.locator('a[href^="/subjects/phsc"]').first().click();
 await page.waitForURL(url => url.pathname === '/subjects/phsc' && url.searchParams.get('grade') === 'Grade 12');
 await page.getByRole('combobox').filter({hasText:'Grade 12'}).first().waitFor();
 assert.deepEqual(authUser.user_metadata.learner_study_profile,{grade:'Grade 12',subjects:['math','phsc']});
 console.log('PASS: login -> guided onboarding -> learner dashboard');
 homeFixture=true;await page.goto('http://127.0.0.1:5173/');await page.getByText('Scoped maths worksheet',{exact:true}).waitFor();await page.getByText('Resources for Your Subjects',{exact:true}).waitFor();homeFixture=false;
 console.log('PASS: learner home uses saved grade and subject profile');
 dashboardResourcesFail=true;dashboardAnnouncementsFail=true;
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 await page.getByText('Recent resources could not be loaded.',{exact:false}).waitFor();
 await page.getByText('Announcements could not be loaded.',{exact:false}).waitFor();
 await page.getByRole('button',{name:'My Progress',exact:true}).click();
 await page.getByRole('button',{name:'Track',exact:true}).waitFor();
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 await page.getByRole('button',{name:'Retry recent resources',exact:true}).waitFor();
 dashboardResourcesFail=false;dashboardAnnouncementsFail=false;
 await page.getByRole('button',{name:'Retry recent resources',exact:true}).click();
 await page.getByText(/No approved resources match your grade and subjects yet/).waitFor();
 await page.getByRole('button',{name:'Retry announcements',exact:true}).click();
 await page.getByRole('button',{name:'Retry announcements',exact:true}).waitFor({state:'hidden'});
 assert.ok(!deferredRequests.some(p=>p.includes('school_counselors')),'Legacy roster must never be queried from learner dashboard');
 console.log('PASS: dashboard navigation remains usable during independent resource/announcement outages, retries recover, legacy roster not fetched');

 // The official reference library works independently of the managed backend.
 const resourceViewport=page.viewportSize();resourceFixture=true;resourceFailure=true;
 await page.goto('http://127.0.0.1:5173/resources-library');
 const dbe=page.getByRole('region',{name:'CAPS & annual teaching plans',exact:true});
 await dbe.getByRole('heading',{name:'Mathematics',exact:true}).waitFor();
 assert.equal(await dbe.getByLabel('Curriculum subject').inputValue(),'mine');
 assert.equal(await dbe.getByLabel('Curriculum grade').inputValue(),'12');
 assert.equal(await dbe.locator('article').count(),2);
 assert.equal(await dbe.locator('article a[href^="https://www.education.gov.za/"]').count(),4);
 await page.getByText('Failed to load documents. Please try again.',{exact:true}).first().waitFor();
 await dbe.getByRole('button',{name:'Show all curriculum references',exact:true}).click();
 await dbe.getByText('60 references across 15 subjects',{exact:true}).waitFor();
 await dbe.getByLabel('Curriculum subject').selectOption('xhhl');
 await dbe.getByLabel('Curriculum grade').selectOption('10');
 await dbe.getByText('2 references across 1 subjects',{exact:true}).waitFor();
 assert.equal(await dbe.locator('article a[href^="https://www.education.gov.za/"]').count(),2);
 await dbe.getByRole('button',{name:'My grade and subjects',exact:true}).click();
 await dbe.getByText('4 references across 2 subjects',{exact:true}).waitFor();
 resourceFailure=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByText('Shared FET policy fixture',{exact:true}).waitFor();
 await page.getByRole('combobox',{name:'Additional document grade'}).click();
 await page.getByRole('option',{name:'Grade 12',exact:true}).click();
 await page.getByText('Shared FET policy fixture',{exact:true}).waitFor();
 assert.ok(resourceRequests.some(q=>{const grade=new URLSearchParams(q).get('grade');return grade?.startsWith('in.(')&&grade.includes('All Grades')&&grade.includes('Grade 12');}),'Grade filter includes shared curriculum');
 assert.ok(resourceRequests.every(q=>q.includes('is_active=eq.true')));
 await page.getByRole('button',{name:/Rate & review/}).first().click();
 await page.getByText('Other learners see only combined star ratings, never your name, email or written feedback.').waitFor();
 const ratingInput=page.getByPlaceholder(/Optional private comment/);
 await page.getByRole('button',{name:'Rate 5 stars',exact:true}).click();
 await ratingInput.fill('Private fixture feedback');
 await page.getByRole('button',{name:'Submit Rating',exact:true}).click();
 await page.getByText('Update your rating',{exact:true}).waitFor();
 assert.equal(await ratingInput.inputValue(),'Private fixture feedback');
 assert.deepEqual(feedbackWrites,[{p_resource_id:'caps-shared',p_rating:5,p_comment:'Private fixture feedback',p_update_comment:true}]);
 assert.deepEqual(rawRatingRequests,[]);
 console.log('PASS: private document feedback UI uses only protected RPCs, not raw table or client identity');
 await page.setViewportSize({width:320,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Resource library must fit 320px');
 await page.setViewportSize(resourceViewport);resourceFixture=false;
 console.log('PASS: learner personalized official DBE references, 15-subject breadth, backend outage recovery and 320px library');


 await page.goto('http://127.0.0.1:5173/quiz');
 const selectors=page.getByRole('combobox');
 await selectors.nth(0).click();await page.getByRole('option',{name:'Mathematics',exact:true}).click();
 await selectors.nth(1).click();await page.getByRole('option',{name:'Grade 12',exact:true}).click();
 await page.getByRole('button',{name:'Start Quiz'}).click();
 await page.getByRole('button',{name:'A',exact:true}).click();
 await page.getByRole('button',{name:'See Results'}).click();
 await page.getByText('Your result could not be saved. Please retry.').waitFor();
 await page.getByRole('button',{name:'See Results'}).click();
 await page.getByText('1 out of 1 correct').waitFor();
 assert.equal(writes[1].student_id,profile.id);assert.equal(writes[2].score,1);
 console.log('PASS: correct grade quiz saves with ownership ID; failed save retries without duplicate answers');
 await page.goto('http://127.0.0.1:5173/premium');
 await page.getByText('After payment',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Activate',exact:true}).count(),0);
 await page.getByText('Online payment is currently unavailable. Please contact support.',{exact:true}).waitFor();
 await page.getByText('EFT is currently unavailable. Please contact support.',{exact:true}).waitFor();
 assert.equal(await page.locator('a[href^="https://pay.yoco.com"]').count(),0);
 console.log('PASS: no self-activation of premium; unset checkout/EFT settings show unavailable');
 await page.goto('http://127.0.0.1:5173/admin');
 await page.waitForURL('http://127.0.0.1:5173/');console.log('PASS: learner blocked from admin route');
 await page.goto('http://127.0.0.1:5173/reset-password');
 await page.getByLabel('New password',{exact:true}).fill('ChangedPassword123');
 await page.getByLabel('Confirm password',{exact:true}).fill('ChangedPassword123');
 await page.getByRole('button',{name:'Save password'}).click();
 await page.waitForURL('http://127.0.0.1:5173/student-dashboard');console.log('PASS: reset-password route updates password');
 await page.goto('http://127.0.0.1:5173/bookings');
 await page.getByRole('button',{name:'Schedule New Session'}).click();
 await page.getByRole('combobox').nth(0).click();await page.getByRole('option',{name:/Test Tutor/}).click();
 await page.locator('input[type=date]').fill('2027-01-20');
 const submitBooking=page.getByRole('button',{name:/Submit|Reserve|Confirm|Dispatch|Request Booking|Continue to secure payment/});
 await submitBooking.click();await page.getByText('Temporary booking failure').waitFor();
 await submitBooking.click();await page.getByText('Test Tutor',{exact:true}).waitFor();
 assert.equal(bookingCalls.length,2);assert.equal(bookingCalls[0].request_id,bookingCalls[1].request_id);assert.equal('amount' in bookingCalls[0],false);
 console.log('PASS: shared booking RPC retries with the same ID and supplies no browser price');
 const previousBookingRows=bookingRows;
 bookingRows=bookingRows.map(row=>({...row,status:'completed'}));
 await page.goto('http://127.0.0.1:5173/bookings');
 await page.getByRole('button',{name:'Review',exact:true}).click();
 await page.getByRole('button',{name:'Rate 5 stars',exact:true}).click();
 await page.getByPlaceholder('Share your experience. Do not include names or contact details.').fill('Private session fixture');
 await page.getByRole('button',{name:'Submit Review',exact:true}).click();
 await page.getByText('Verified session review saved.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Review',exact:true}).click();
 await page.getByRole('button',{name:'Rate 5 stars',exact:true}).click();
 await page.getByRole('button',{name:'Submit Review',exact:true}).click();
 await page.getByText('You have already reviewed this session.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.deepEqual(tutorReviewCalls[0],{p_booking_id:'booking-1',p_rating:5,p_comment:'Private session fixture'});
 assert.equal(tutorReviewCalls.length,2);assert.deepEqual(rawTutorReviewCalls,[]);
 bookingRows=previousBookingRows;
 console.log('PASS: completed session review UI saves one verified private review; duplicate denied without raw data access');
 profile={...profile,role:'parent'};
 await page.goto('http://127.0.0.1:5173/parent-dashboard');
 await page.getByLabel("Learner's email").fill('learner@example.test');
 await page.getByRole('button',{name:'Request report access'}).click();
 await page.getByText('pending',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Approve report access'}).count(),0);
 console.log('PASS: parent requests access without a self-approval control');
 parentDirectoryFail=true;
 await page.goto('http://127.0.0.1:5173/parent-dashboard?section=tutors');
 await page.getByRole('alert').filter({hasText:'The tutor directory is temporarily unavailable.'}).waitFor();
 assert.equal(await page.getByText('No verified tutors are currently listed').count(),0);
 parentDirectoryFail=false;
 assert.equal(await page.getByRole('link',{name:'Bookings & refunds'}).getAttribute('href'),'/bookings');
 await page.getByRole('button',{name:'Retry loading tutors'}).click();
 await page.getByText('Test Tutor',{exact:true}).waitFor();
 assert.equal(await page.getByText('Admin verified',{exact:true}).count(),1);
 assert.equal(await page.getByText('✅ SACE',{exact:true}).count(),0);
 console.log('PASS: parent tutor directory distinguishes outage from empty results and uses honest verification labels');
 profile={...profile,role:'student'};
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 await page.getByRole('button',{name:'Approve report access'}).click();
 await page.getByText('approved',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Remove report access'}).click();
 await page.getByText('revoked',{exact:true}).waitFor();
 console.log('PASS: learner approves and revokes parent report access');
 progressReadFail=true;
 await page.getByRole('button',{name:'My Progress',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'Tracked subjects could not be loaded.'}).waitFor();
 assert.equal(await page.getByText('No progress tracked yet.',{exact:true}).count(),0);
 progressReadFail=false;await page.getByRole('button',{name:'Refresh activity'}).click();
 await page.getByText('No progress tracked yet.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Track',exact:true}).click();
 await page.getByRole('combobox',{name:'Study session subject'}).filter({hasText:/Mathematics/}).waitFor();
 await page.getByRole('combobox',{name:'Study session grade'}).filter({hasText:'Grade 12'}).waitFor();
 await page.getByRole('button',{name:'Log Study Session',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'We could not confirm that your log was saved.'}).waitFor();
 assert.equal(sessionCalls.length,1);assert.equal(sessions,1);
 await page.reload();
 await page.getByRole('status').filter({hasText:'A previous study log needs confirmation.'}).waitFor();
 assert.equal(await page.getByRole('combobox',{name:'Study session subject'}).isDisabled(),true);
 await page.getByRole('button',{name:'Retry same log',exact:true}).click();
 await page.getByText(/^Study session logged!/).waitFor();
 assert.equal(sessionCalls.length,2);assert.deepEqual(sessionCalls[0],sessionCalls[1]);assert.equal(sessions,1);assert.ok(sessionCalls[0].request_id);assert.equal(sessionCalls[0].chosen_grade,'Grade 12');assert.equal(sessionCalls[0].chosen_subject,'Mathematics');
 await page.getByText('1 session',{exact:true}).waitFor();
 await page.getByRole('region',{name:'My Progress Dashboard',exact:true}).getByText('Study activity by subject',{exact:true}).waitFor();
 await page.getByRole('region',{name:'Study time heatmap by hour',exact:true}).locator('[title="1 session(s) on '+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(new Date().toLocaleString('en-US',{timeZone:'Africa/Johannesburg'})).getDay()]+' at 23:00"]').waitFor();
 console.log('PASS: progress tracker uses existing study-session records through one RPC');
 await page.getByRole('checkbox',{name:'Work with sequences and series',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label="Work with sequences and series"]')?.getAttribute('aria-checked')==='true');
 assert.equal(topicRows.length,1);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label="Work with sequences and series"]')?.getAttribute('aria-checked')==='true');
 await page.getByRole('checkbox',{name:'Work with sequences and series',exact:true}).press('Space');
 await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label="Work with sequences and series"]')?.getAttribute('aria-checked')==='false');
 assert.equal(topicRows.length,0);
 console.log('PASS: topic completion persists across reload and can be undone with account ownership');
 await page.getByRole('button',{name:'Add',exact:true}).click();
 await page.getByRole('button',{name:'Save Reminder',exact:true}).click();
 await page.getByText('Study reminder saved',{exact:true}).waitFor();
 assert.ok(contractWrites.some(row=>row.time),'Reminder saves with the canonical field');
 await page.getByRole('button',{name:'Goals & Badges',exact:true}).click();
 await page.getByRole('button',{name:'Add Goal',exact:true}).click();
 await page.getByRole('button',{name:'Save Goal',exact:true}).click();
 await page.getByText('Weekly goal saved',{exact:true}).waitFor();
 assert.ok(contractWrites.some(row=>row.week_start),'Goal saves with canonical fields');
 console.log('PASS: reminders and weekly goals use real schema fields and ownership IDs');
 bookmarkFixture=true;
 await page.goto('http://127.0.0.1:5173/student-dashboard?section=bookmarks');
 await page.getByRole('link',{name:'Open saved resource',exact:true}).click();
 await page.waitForURL('**/search?resource='+bookmarkResource);
 await page.getByText('Saved worksheet fixture',{exact:true}).waitFor();
 assert.equal(await page.getByText('Saved worksheet fixture',{exact:true}).count(),1,'One resource must render exactly once');
 await page.goto('http://127.0.0.1:5173/student-dashboard?section=bookmarks');
 await page.getByRole('button',{name:'Remove bookmark Saved worksheet fixture',exact:true}).click();
 await page.getByText('No saved resources yet.',{exact:true}).waitFor();
 assert.equal(bookmarkPresent,false);bookmarkFixture=false;
 console.log('PASS: owned bookmarked resource opens through approved search and removes with verified ownership');
 hasPremium=true;
 await page.goto('http://127.0.0.1:5173/student-dashboard?section=ai');
 const chatInput=page.getByPlaceholder('Ask about a CAPS concept, request a summary, or get practice questions…');
 await page.getByLabel('I understand and will enter only a general educational question.',{exact:true}).check();
 await chatInput.fill('Explain the female reproductive system');
 await chatInput.press('Enter');
 await page.getByRole('heading',{name:'Female reproductive system',exact:true}).waitFor();
 const learningAnswer=page.getByTestId('learning-answer').filter({hasText:'The ovaries produce ova.'});
 assert.equal(await learningAnswer.locator('strong').innerText(),'ovaries');
 assert.equal(await learningAnswer.locator('li').count(),2);
 assert.equal(await learningAnswer.getByRole('table').count(),1);
 assert.equal(await learningAnswer.locator('.katex').count(),1);
 assert.doesNotMatch(await learningAnswer.innerText(),/\*\*ovaries\*\*|## Female|\| ---/);
 await page.getByText('Sources and answer basis',{exact:true}).click();
 await page.getByText('Life Sciences textbook, page 12',{exact:true}).waitFor();
 console.log('PASS: learner chat renders headings, emphasis, lists, tables, maths and separate source details');

 await page.getByText('Upcoming Exams / Tests',{exact:true}).waitFor();
 await page.getByText('Upcoming Exams / Tests',{exact:true}).locator('..').getByRole('button',{name:'Add',exact:true}).click();
 await page.getByRole('combobox').filter({hasText:'Select subject'}).click();
 await page.getByRole('option',{name:'Mathematics',exact:true}).click();
 await page.locator('input[type="date"]').fill('2099-12-01');
 await page.getByRole('button',{name:'Add Exam',exact:true}).click();
 await page.getByRole('button',{name:'Delete Mathematics exam'}).waitFor();
 assert.equal(examWrites.length,1);
 await page.reload();
 await page.getByRole('button',{name:'Delete Mathematics exam'}).click();
 await page.waitForFunction(()=>!document.querySelector('[aria-label="Delete Mathematics exam"]'));
 assert.equal(examRows.length,0);
 hasPremium=false;
 console.log('PASS: personal exam save, UUID-scoped reload and deletion use the ownership contract');
 hasPremium=true;
 await page.goto('http://127.0.0.1:5173/opportunities');
 await page.getByRole('tab',{name:'NBT Planner',exact:true}).click();
 const nbtButton=page.getByRole('button',{name:'Complete AL: Reading Comprehension Basics',exact:true});
 await nbtButton.click();
 await page.getByText('Failed to save progress',{exact:true}).waitFor();
 assert.equal(nbtProgress,null);
 await nbtButton.click();
 await page.getByRole('button',{name:'Undo AL: Reading Comprehension Basics',exact:true}).waitFor();
 assert.equal(nbtProgress.completed_sessions['4_Monday'],true);
 await page.reload();
 await page.getByRole('tab',{name:'NBT Planner',exact:true}).click();
 await page.getByRole('button',{name:'Undo AL: Reading Comprehension Basics',exact:true}).click();
 await page.getByRole('button',{name:'Complete AL: Reading Comprehension Basics',exact:true}).waitFor();
 assert.deepEqual(nbtProgress.completed_sessions,{});
 hasPremium=false;
 console.log('PASS: failed NBT saves preserve the previous state; retries, reload and undo persist');
 await page.goto('http://127.0.0.1:5173/student-dashboard?section=goals');
 await page.getByRole('button',{name:'My Progress',exact:true}).click();


 // URL-backed sections preserve refresh and browser history.
 assert.ok(page.url().endsWith('?section=progress'));
 await page.reload();
 await page.getByRole('button',{name:'My Progress',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'My Progress',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByRole('button',{name:'My Subjects',exact:true}).click();
 await page.goBack();
 await page.waitForURL('**/student-dashboard?section=progress');
 console.log('PASS: dashboard section persists on reload and Back');
 await page.goto('http://127.0.0.1:5173/onboarding');
 await page.waitForURL('**/student-dashboard');
 console.log('PASS: completed accounts skip setup');

 for (const role of ['parent','sace_tutor','student_tutor']) {
  profile={...profile,role:'user',onboarding_complete:false,communication_preferences:role==='sace_tutor'?'email':null};
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5173/onboarding');
  await page.getByRole('radio',{name:role==='parent'?'Parent / Guardian':role==='sace_tutor'?'SACE Registered Tutor':'Student Tutor',exact:true}).check();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  if(role!=='parent') {
   if(role==='sace_tutor') await page.getByLabel('SACE registration number').fill('SACE-TEST');
   else {
    await page.getByLabel('University',{exact:true}).selectOption('other');
    await page.getByLabel('University name').fill('Test University');
    await page.getByLabel('Student number',{exact:true}).fill('TEST123');
   }
   await page.getByRole('button',{name:'Continue',exact:true}).click();
   const before=writes.length;
   await page.getByRole('button',{name:'Read tutor agreement',exact:true}).click();
   await page.getByRole('region',{name:'Tutor agreement text'}).focus();
   await page.keyboard.press('Control+End');
   await page.getByRole('button',{name:'Accept agreement',exact:true}).click();
   assert.equal(writes.length,before,'Accepting an agreement must not submit');
  }
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  await page.locator('#policy-consent').check();
  if(role==='student_tutor')await page.getByRole('checkbox',{name:/Email me profile setup reminders/}).check();
  await page.screenshot({path:'/tmp/smartbridge-'+role+'-review.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Setup must fit phone width');
  if(role==='parent') {
   failOnboarding=true;
   await page.getByRole('button',{name:'Complete Setup',exact:true}).click();
   await page.getByRole('alert').filter({hasText:'Setup temporarily unavailable'}).waitFor();
   assert.equal(await page.getByRole('checkbox').isChecked(),true);
  }
  await page.getByRole('button',{name:role==='parent'?'Complete Setup':'Submit application',exact:true}).click();
  await page.waitForURL('**/'+(role==='parent'?'parent-dashboard':'tutor-dashboard'));
  if(role==='parent') {
   await page.getByLabel("Learner's email").waitFor();
   await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
   await page.getByRole('link',{name:'Link a learner',exact:true}).click();
   await page.waitForURL('**/parent-dashboard?section=child');
   await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
   await page.getByRole('button',{name:'Sign out',exact:true}).waitFor();
   await page.keyboard.press('Escape');
  } else {
   assert.equal(profile.communication_preferences,role==='sace_tutor'?null:'email');
   await page.getByRole('heading',{name:'Tutor verification pending',exact:true}).waitFor();
   await page.getByRole('navigation',{name:'Legal information'}).getByRole('link',{name:'Legal documents'}).waitFor();
  }
  console.log('PASS: '+role+' mobile setup, review and role destination');
 }
 profile={...profile,role:'sace_tutor',onboarding_complete:true};
 await page.goto('http://127.0.0.1:5173/tutor-dashboard?section=bookings');
 await page.getByRole('heading',{level:1,name:'Booking Requests',exact:true}).waitFor();
 await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
 await page.getByRole('link',{name:'My bookings',exact:true}).waitFor();
 await page.keyboard.press('Escape');
 await page.getByRole('navigation',{name:'Mobile legal and company information'}).getByRole('link',{name:'Legal documents'}).waitFor();
 console.log('PASS: verified tutor sees relevant mobile and legal navigation');
 await page.getByRole('link',{name:'← Tutor Hub'}).click();
 await page.getByRole('link',{name:/Student Opportunities.*Explore/}).waitFor();
 await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
 await page.getByRole('navigation',{name:'All SmartBridge pages'}).getByRole('link',{name:'Student Opportunities',exact:true}).click();
 await page.getByRole('heading',{name:'Premium Feature',exact:true}).waitFor();
 assert.equal(await page.getByRole('tab',{name:'Universities',exact:true}).count(),0);
 hasPremium=true;
 await page.reload();
 await page.getByRole('tab',{name:'Universities',exact:true}).waitFor();
 assert.equal(await page.getByRole('tab',{name:'My Applications',exact:true}).count(),0);
 assert.equal(await page.getByRole('tab',{name:'NBT Planner',exact:true}).count(),0);
 opportunitiesEnabled=false;
 await page.reload();
 await page.getByRole('alert').filter({hasText:'Opportunities are currently locked.'}).waitFor();
 await page.goto('http://127.0.0.1:5173/tutor-dashboard');
 await page.getByRole('link',{name:'Booking Requests',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:/Student Opportunities.*Explore/}).count(),0);
 opportunitiesEnabled=true;
 hasPremium=false;
 console.log('PASS: tutor Opportunities grant, mobile menu and dashboard, Premium boundary, learner-only tools and revocation');
 profile={...profile,role:'tutor'};
 await page.goto('http://127.0.0.1:5173/tutor-dashboard');
 await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
 assert.equal(new URL(page.url()).pathname,'/tutor-dashboard');
 assert.equal(await page.getByRole('heading',{name:'Tutor verification pending',exact:true}).count(),0);
 console.log('PASS: verified legacy tutor role reaches its dashboard');
 profile={...profile,role:'student'};
 for(const width of [320,768,1024,1440]) {
  await page.setViewportSize({width,height:900});
  await page.goto('http://127.0.0.1:5173/subjects');
  await page.getByRole('navigation',{name:'Main navigation',exact:true}).filter({visible:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Page must fit width '+width);
  await page.evaluate(()=>{for(const animation of document.getAnimations()){if(animation.effect?.getTiming().iterations!==Infinity){try{animation.finish()}catch{}}}});
  await page.screenshot({path:'/tmp/smartbridge-subjects-'+width+'.png',fullPage:true});
 }
 console.log('PASS: navigation and subjects layout fit 320, 768, 1024 and 1440px');

 // Membership, failures and queued-content UI use the real endpoint contracts.
 await page.goto('http://127.0.0.1:5173/study-rooms');
 await page.setViewportSize({width:320,height:900});
 await page.getByText('Study Rooms are temporarily unavailable while safety controls are being updated. Please retry shortly.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Join study room',exact:true}).count(),0,'Legacy backend must fail closed; no unsafe join');
 oldStudyBackend=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByText('Study rooms or your memberships could not be loaded. Please retry.',{exact:true}).waitFor();
 failRoomList=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await page.getByRole('heading',{name:'Your subjects',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Mathematics',exact:true}).waitFor();
 await page.getByRole('button',{name:'Join study room',exact:true}).click();
 await page.getByText('Unable to join this room. Check your connection and account eligibility, then retry.',{exact:true}).waitFor();
 failJoin=false;
 await page.getByRole('button',{name:'Join study room',exact:true}).click();
 await page.getByRole('button',{name:'Joining…',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Accounting',exact:true}).isDisabled(),true,'Room switching must wait for the join result');
 await page.getByRole('heading',{name:'Approved note',exact:true}).waitFor();
 assert.deepEqual(joinStudyCalls,['math','math']);
 await page.getByRole('button',{name:'Accounting',exact:true}).click();
 await page.getByRole('heading',{name:'Accounting',exact:true}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Approved note',exact:true}).count(),0);
 await page.getByRole('button',{name:'Mathematics Joined',exact:true}).click();
 await page.getByRole('heading',{name:'Approved note',exact:true}).waitFor();
 await page.reload();
 await page.getByRole('heading',{name:'Approved note',exact:true}).waitFor();
 assert.equal(joinStudyCalls.length,2,'Existing membership must survive page reload without another join');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Study rooms fit a 320px phone');
 await page.getByText('@other_owl').waitFor();await page.getByLabel('Choose a username').waitFor();
 assert.equal(await page.getByRole('button',{name:'New post',exact:true}).isDisabled(),true);
 await page.getByLabel('Choose a username').fill('learner_owl');await page.getByRole('button',{name:'Save username'}).click();
 await page.getByRole('region',{name:'Community username'}).getByText('@learner_owl',{exact:true}).waitFor();
 await page.getByRole('button',{name:'New post',exact:true}).click();
 const studyTestImage=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6pooooA//2Q==','base64');
 const pick=page.getByLabel('Post images (optional)',{exact:true});
 await pick.setInputFiles([0,1,2,3].map(i=>({name:'study-'+i+'.jpg',mimeType:'image/jpeg',buffer:studyTestImage})));
 await page.getByText('A maximum of three images is allowed.',{exact:true}).waitFor();
 await pick.setInputFiles({name:'too-large.jpg',mimeType:'image/jpeg',buffer:Buffer.alloc(1000000)});
 await page.getByText('Choose a JPEG, PNG or WebP image smaller than 1 MB.',{exact:true}).waitFor();
 await pick.setInputFiles([0,1,2].map(i=>({name:'study-'+i+'.jpg',mimeType:'image/jpeg',buffer:studyTestImage})));
 await page.getByAltText('Selected study image 3',{exact:true}).waitFor();
 assert.equal(await pick.isDisabled(),true,'Maximum three attachments disables further selection');
 await page.getByLabel('Title',{exact:true}).fill('My live note');
 await page.getByLabel('Your post',{exact:true}).fill('A useful explanation');
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByText('Could not check posting limits. Please retry.',{exact:true}).waitFor();
 assert.equal(studyCalls.length,0,'Quota failure must prevent mutation');
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByText('Post could not be submitted.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByRole('heading',{name:'My live note',exact:true}).waitFor();
 assert.equal(studyCalls.length,2);assert.equal(studyCalls[0].request_id,studyCalls[1].request_id);assert.equal(studyCalls[1].images.length,3);assert.deepEqual(studyCalls[0].images,studyCalls[1].images);
 await page.getByText('Post published.',{exact:true}).waitFor();
 const approvedCard=page.getByRole('heading',{name:'Approved note',exact:true}).locator('..');
 await approvedCard.getByRole('button',{name:'Replies (0)',exact:true}).click();
 await page.getByText('Could not load replies. Please retry.',{exact:true}).waitFor();
 failReplies=false;
 await page.getByRole('button',{name:'Retry replies',exact:true}).click();
 await page.getByText('No replies yet.',{exact:true}).waitFor();
 await page.getByLabel('Your reply',{exact:true}).fill('Helpful reply');
 await page.getByRole('button',{name:'Publish reply',exact:true}).click();
 await page.getByText('Helpful reply',{exact:true}).waitFor();
 await approvedCard.getByRole('button',{name:'Report',exact:true}).click();
 await page.getByRole('button',{name:'Submit report',exact:true}).click();
 await page.getByText('Report received for administrator review.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByRole('button',{name:'Remove post',exact:true}).click();
 await page.getByRole('heading',{name:'My live note',exact:true}).waitFor({state:'hidden'});
 // Capacity reached must not silently publish text or discard a selected image.
 imageCapacityDenied=true;
 await page.getByRole('button',{name:'New post',exact:true}).click();
 await page.getByLabel('Title',{exact:true}).fill('Capacity fallback fixture');
 await page.getByLabel('Your post',{exact:true}).fill('Preserve this study draft');
 await page.getByLabel('Post images (optional)',{exact:true}).setInputFiles({name:'work.jpg',mimeType:'image/jpeg',buffer:studyTestImage});
 await page.getByAltText('Selected study image 1',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByText('Your draft and images are kept. Retry, or remove the images and publish your text instead.',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Your post',{exact:true}).inputValue(),'Preserve this study draft');
 assert.equal(await page.getByAltText('Selected study image 1',{exact:true}).count(),1);
 assert.equal(await page.getByRole('heading',{name:'Capacity fallback fixture',exact:true}).count(),0);
 const refused=studyCalls.at(-1);
 await page.getByRole('button',{name:'Remove image 1',exact:true}).click();
 await page.getByRole('button',{name:'Publish post',exact:true}).click();
 await page.getByRole('heading',{name:'Capacity fallback fixture',exact:true}).waitFor();
 assert.equal(studyCalls.at(-1).images,undefined);assert.notEqual(studyCalls.at(-1).request_id,refused.request_id);
 imageCapacityDenied=false;
 console.log('PASS: image capacity refusal preserves draft; explicit text-only publication succeeds');
 console.log('PASS: study-room personalized discovery, 320px layout, membership recovery and reload, reply retry, fail-closed quotas, idempotent submission, immediately published posts and replies, reports and withdrawal');
 await page.setViewportSize({width:1440,height:900});

 if(process.env.AUDIT_ALL_PAGES==='1' || process.argv.includes('--all-pages')) {
  const publicPages=['/privacy','/TermsOfService','/terms','/about-tech-guard','/forgot-password','/not-a-real-page'];
  const sharedPages=['/','/subjects','/subjects/math','/tutors','/premium','/bookings','/search','/quiz','/study-rooms','/videos','/resources-library','/forum','/bursaries','/opportunities'];
  for(const route of [...publicPages,...sharedPages]) {console.log('AUDIT:',route);
   await page.goto('http://127.0.0.1:5173'+route);
   await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
   await page.evaluate(()=>{for(const animation of document.getAnimations()){if(animation.effect?.getTiming().iterations!==Infinity){try{animation.finish()}catch{}}}});
   await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
  }
  for(const [role,sections] of Object.entries({student:['subjects','progress','ai','goals','simulations','bookmarks','messages','applications'],parent:['child','progress','subjects','tutors','reports','premium'],sace_tutor:['upload','availability','students','earnings','messages','bookings','reviews','sessions']})) {
   profile={...profile,role,is_super_admin:false};
   const base=role==='student'?'student':role==='parent'?'parent':'tutor';
   for(const section of sections) {
    await page.goto('http://127.0.0.1:5173/'+base+'-dashboard?section='+section);
    await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
   await page.evaluate(()=>{for(const animation of document.getAnimations()){if(animation.effect?.getTiming().iterations!==Infinity){try{animation.finish()}catch{}}}});
   }
  }
  console.log('PASS: shared and public routes render');
  profile={...profile,role:'admin',is_super_admin:true};
  for(const route of ['/admin','/caps-admin','/payout-log','/counselor']) {
   await page.goto('http://127.0.0.1:5173'+route);
   await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
   await page.evaluate(()=>{for(const animation of document.getAnimations()){if(animation.effect?.getTiming().iterations!==Infinity){try{animation.finish()}catch{}}}});
   const adminTools=page.getByRole('tablist',{name:'Admin workspace navigation',exact:true});
   if(route==='/admin') {
    await adminTools.waitFor();
    assert.equal(await adminTools.getByRole('group').count(),5);
    assert.equal(await adminTools.getByRole('tab').count(),32);
   }
   const tabs=await (route==='/admin'?adminTools.getByRole('tab'):page.getByRole('tab')).all();
   for(const tab of tabs) {await tab.click();await page.waitForFunction(()=>document.body.innerText.trim().length>20 && !document.body.innerText.includes('Loading SmartBridge FET...'));
   await page.evaluate(()=>{for(const animation of document.getAnimations()){if(animation.effect?.getTiming().iterations!==Infinity){try{animation.finish()}catch{}}}});}
  }
  console.log('PASS: broad route and dashboard-section render audit (mocked services)');
 }
 // Assert content and the resolved route; an HTTP 200 SPA shell can still render a 404.
 await page.goto('http://127.0.0.1:5173/TermsOfService');
 await page.getByRole('heading',{name:'Legal documents'}).waitFor();
 assert.equal(new URL(page.url()).pathname,'/terms');
 await page.getByText('SmartBridge FET · TECH AND GUARD (Pty) Ltd',{exact:false}).waitFor();
 // Verify a published document is readable on iPhone/Android-sized screens.
 legalRows=[{id:'00000000-0000-4000-8000-000000000301',doc_key:'test_policy',title:'Test learner safety policy',content:'# Safety\n\nReport concerns to support.',version:'1.0',updated_at:'2026-10-17T00:00:00Z',category:'policy',audience:'public',is_published:true,contains_personal_information:false,document_sha256:'a'.repeat(64)}];
 for(const width of [320,390,768]) {
  await page.setViewportSize({width,height:844});
  await page.goto('http://127.0.0.1:5173/terms');
  await page.getByRole('heading',{name:'Test learner safety policy'}).waitFor();
  await page.getByText('Report concerns to support.').waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Legal page must fit width '+width);
  await page.getByRole('link',{name:'Privacy policy',exact:true}).waitFor();
 }
 legalRows=[];
 console.log('PASS: public legal document readability, privacy navigation and mobile widths');
 profile={...profile,role:'school_counselor',is_super_admin:false,onboarding_complete:true};
 await page.goto('http://127.0.0.1:5173/counselor');
 await page.getByRole('heading',{name:'Counselor Dashboard',exact:true}).waitFor();
 await page.getByText('Roster Learner',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Assign staff and request sharing'}).count(),0);
 await page.getByRole('textbox',{name:'Search students'}).fill('No match');
 await page.getByText('Roster Learner',{exact:true}).waitFor({state:'hidden'});
 await page.getByRole('textbox',{name:'Search students'}).fill('');
 await page.getByRole('button',{name:'Remind',exact:true}).click();
 await page.getByText('Reminder recorded. Email remains queued for delivery.',{exact:true}).waitFor();
 counselorRosterApproved=false;
 await page.getByRole('button',{name:'Sync',exact:true}).click();
 await page.getByText('Roster Learner',{exact:true}).waitFor({state:'hidden'});
 profile={...profile,role:'student'};counselorLinkState='pending';
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 await page.getByRole('button',{name:'Approve sharing',exact:true}).click();
 await page.getByRole('button',{name:'Approve sharing',exact:true}).waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Revoke sharing',exact:true}).click();
 await page.getByRole('button',{name:'Revoke sharing',exact:true}).waitFor({state:'hidden'});
 console.log('PASS: legacy legal route redirects to actual content; staff roster/search/queued reminder/revocation and learner sharing controls');
 profile={...profile,role:'admin',is_super_admin:true};
 await page.goto('http://127.0.0.1:5173/admin');
 // Verify the actual administrator controls target a reply and restrict study participation only.
 studyControlFixture=true;
 await page.getByLabel('Admin tools',{exact:true}).selectOption('study-moderation');
 await page.getByRole('heading',{name:'Study Room Control Centre',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Open reports (53)',exact:true}).waitFor();
 await page.getByText(/Account reference: member-fixture/).waitFor();
 assert.equal(await page.getByText('Restricted Synthetic Name',{exact:true}).count(),0);
 await page.getByRole('button',{name:'Review restricted identity'}).click();
 await page.getByRole('button',{name:'Admin identity review'}).click();
 await page.getByLabel('Why identity is necessary').fill('Synthetic safeguarding case review');
 await page.getByRole('button',{name:'View identity and record access'}).click();
 await page.getByText('Restricted Synthetic Name',{exact:true}).waitFor();
 assert.deepEqual(identityCalls[0],{p_report:'report-fixture',p_purpose:'safeguarding',p_justification:'Synthetic safeguarding case review'});
 await page.getByRole('button',{name:'Hide identity'}).click();
 assert.equal(await page.getByText('Restricted Synthetic Name',{exact:true}).count(),0);

 await page.getByRole('button',{name:'Remove reported reply',exact:true}).click();
 await page.getByText('Review saved',{exact:true}).waitFor();
 assert.deepEqual(studyModerationCalls[0],{kind:'reply',target:'reply-fixture',decision:'rejected'});
 await page.getByRole('button',{name:'Suspend member',exact:true}).click();
 await page.getByLabel('Reason',{exact:true}).fill('Fixture safety review');
 await page.getByRole('button',{name:'Confirm suspension',exact:true}).click();
 await page.getByText('Study Room participation suspended',{exact:true}).waitFor();
 assert.deepEqual(studyModerationCalls[1],{target_kind:'reply',target:'reply-fixture',restricted:true,reason:'Fixture safety review'});
 await page.getByText('@study_peer',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Restore access',exact:true}).click();
 await page.getByLabel('Reason',{exact:true}).fill('Fixture restoration');
 await page.getByRole('button',{name:'Confirm restoration',exact:true}).click();
 await page.getByText('Study Room participation restored',{exact:true}).waitFor();
 assert.deepEqual(studyModerationCalls[2],{target_kind:'member',target:'member-fixture',restricted:false,reason:'Fixture restoration'});
 await page.getByRole('button',{name:'Edit image controls',exact:true}).click();
 await page.getByLabel('Allow new image uploads',{exact:true}).uncheck();
 await page.getByLabel('Allow learner image viewing',{exact:true}).uncheck();
 await page.getByLabel('Image control reason',{exact:true}).fill('Synthetic capacity pause');
 await page.getByRole('button',{name:'Save image controls',exact:true}).click();
 await page.getByText('Study image controls saved',{exact:true}).waitFor();
 await page.getByText('Uploads: Paused · Learner image viewing: Paused',{exact:true}).waitFor();
 assert.deepEqual(studyImageControlCalls[0],{allow_uploads:false,allow_peer_reads:false,reason:'Synthetic capacity pause'});
 await page.getByRole('button',{name:'Edit image controls',exact:true}).click();
 await page.getByLabel('Allow new image uploads',{exact:true}).check();
 await page.getByLabel('Allow learner image viewing',{exact:true}).check();
 await page.getByLabel('Image control reason',{exact:true}).fill('Synthetic resume');
 await page.getByRole('button',{name:'Save image controls',exact:true}).click();
 await page.getByText('Uploads: Enabled · Learner image viewing: Enabled',{exact:true}).waitFor();
 assert.deepEqual(studyImageControlCalls[1],{allow_uploads:true,allow_peer_reads:true,reason:'Synthetic resume'});
 // Feature Reviewer uses the same server-side mode, not a disconnected display preference.
 await page.getByLabel('Admin tools',{exact:true}).selectOption('feature-flags');
 await page.getByRole('heading',{name:'Study Room Image Sharing',exact:true}).waitFor();
 await page.getByRole('button',{name:'Lock image sharing',exact:true}).click();
 await page.getByLabel('Reason for feature change',{exact:true}).fill('Fixture finances lock');
 await page.getByRole('button',{name:'Confirm lock',exact:true}).click();
 await page.getByText('Uploads: Paused · Learner image viewing: Paused',{exact:true}).waitFor();
 assert.deepEqual(studyImageControlCalls[2],{allow_uploads:false,allow_peer_reads:false,reason:'Fixture finances lock'});
 await page.getByLabel('Admin tools',{exact:true}).selectOption('study-moderation');
 await page.getByText('Uploads: Paused · Learner image viewing: Paused',{exact:true}).waitFor();
 await page.getByLabel('Admin tools',{exact:true}).selectOption('feature-flags');
 await page.getByRole('button',{name:'Unlock image sharing',exact:true}).click();
 await page.getByLabel('Reason for feature change',{exact:true}).fill('Fixture finances restore');
 await page.getByRole('button',{name:'Confirm unlock',exact:true}).click();
 await page.getByText('Uploads: Enabled · Learner image viewing: Enabled',{exact:true}).waitFor();
 assert.deepEqual(studyImageControlCalls[3],{allow_uploads:true,allow_peer_reads:true,reason:'Fixture finances restore'});
 console.log('PASS: Admin Feature Flags locks and unlocks global image sharing with shared moderation status');
 studyControlFixture=false;
 console.log('PASS: admin study control centre true backlog, individual reply removal, restricted-member suspension and restoration controls');
 // A canceled test payment stays visible, without becoming real income or a confirmed refund.
 bookingRows=[{id:'test-booking',tutor_email:profile.email,tutor_id:profile.id,student_email:'learner@example.test',subject:'Tourism',status:'cancelled',amount:150,payment_status:'test_paid',payment_mode:'test',date:'2099-12-01',time:'10:00',duration_hours:1}];
 paymentOrderRows=[{id:'test-order',product:'booking',booking_id:'test-booking',status:'paid',mode:'test',amount_cents:15000,refund_status:'requested'}];
 await page.goto('http://127.0.0.1:5173/admin');
 await page.getByLabel('Admin tools',{exact:true}).selectOption('payouts');
 await page.waitForURL('**/admin?section=payouts');
 await page.reload();
 await page.getByText('Test payments: R150.00 · 1 verified',{exact:true}).waitFor();
 await page.getByText('Test refunds confirmed: R0.00 · 0 awaiting provider confirmation',{exact:true}).waitFor();
 await page.getByText('Yoco refunds require a payment made in live mode.',{exact:false}).waitFor();
 assert.equal(await page.getByRole('button',{name:/Refund full test/}).count(),0);
 for(const section of ['earnings','financial']){
  await page.locator('#admin-mobile-section').selectOption(section);
  await page.getByText('1 bookings · 0 currently confirmed · 0 completed · 1 canceled',{exact:true}).waitFor();
  await page.getByText('0 test refunds confirmed',{exact:true}).waitFor();
 }
 profile={...profile,role:'sace_tutor',is_super_admin:false};
 await page.goto('http://127.0.0.1:5173/tutor-dashboard?section=bookings');
 await page.getByText('Test payments: R150.00 · 1 verified',{exact:true}).waitFor();
 await page.getByText('1 bookings · 0 currently confirmed · 0 completed · 1 canceled',{exact:true}).waitFor();
 profile={...profile,role:'admin',is_super_admin:true};bookingRows=[];paymentOrderRows=[];
 await page.goto('http://127.0.0.1:5173/admin');
 console.log('PASS: canceled test payment activity stays visible in admin financial, earnings and tutor summaries');
 await page.getByLabel('Admin tools',{exact:true}).selectOption('subscription-pricing');
 await page.getByLabel('New monthly price (ZAR)',{exact:true}).first().waitFor();
 await page.locator('#price-student').fill('37.50');
 await page.getByRole('button',{name:'Save Student Premium price',exact:true}).click();
 await page.getByText('Student Premium price saved.',{exact:true}).waitFor();
 assert.equal(priceRows.find(row=>row.product==='student').amount_cents,3750);
 await page.goto('http://127.0.0.1:5173/premium');
 await page.getByRole('button').filter({hasText:'Student Premium'}).getByText('R37.5',{exact:false}).waitFor();
 console.log('PASS: admin price save updates displayed subscription price');
 profile={...profile,role:'admin',is_super_admin:true};
 await page.goto('http://127.0.0.1:5173/admin');
 await page.getByLabel('Admin tools',{exact:true}).selectOption('legal-documents');
 await page.getByLabel('Title',{exact:true}).fill('Tutor payment timetable');
 await page.getByLabel('Document key',{exact:true}).fill('test_tutor_payments');
 await page.getByLabel('Who can view this document?',{exact:true}).selectOption('tutor');
 await page.getByLabel('Document text',{exact:true}).fill('Payments are reviewed monthly.');
 await page.getByLabel('Published to selected audience',{exact:true}).check();
 await page.getByRole('button',{name:'Save document',exact:true}).click();
 await page.getByText('Document saved.',{exact:true}).waitFor();
 assert.equal(legalRows[0].audience,'tutor');
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByLabel('Contains personal information / completed form',{exact:true}).check();
 assert.deepEqual(await page.getByLabel('Who can view this document?',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value)),['owner','admin']);
 await page.getByLabel('Who can view this document?',{exact:true}).selectOption('owner');
 await page.getByLabel('Registered user email',{exact:true}).fill(profile.email);
 await page.getByLabel(/^Version/).fill('1.1');
 await page.getByRole('button',{name:'Save document',exact:true}).click();
 await page.getByLabel('Document key',{exact:true}).waitFor();
 await page.getByLabel('Document key',{exact:true}).fill('');
 assert.equal(legalRows[0].audience,'owner');
 assert.equal(legalRows[0].contains_personal_information,true);
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Delete',exact:true}).click();
 await page.getByText('Document deleted.',{exact:true}).waitFor();
 assert.equal(legalRows.length,0);
 console.log('PASS: administrator document create, private audience guard, versioned edit and delete');

 wrongAccountProfile=true;await page.goto('http://127.0.0.1:5173/admin');await page.getByRole('alert').getByText(/account profile could not be verified/i).waitFor();
 assert.equal(await page.getByLabel('Admin tools',{exact:true}).count(),0);wrongAccountProfile=false;await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByLabel('Admin tools',{exact:true}).waitFor();
 console.log('PASS: mismatched profile cannot hydrate the administrator view; correct identity retries');
 assert.deepEqual(errors,[]);
 assert.deepEqual(deferredRequests,[],'Deferred features must not query unfinished backend tables');
 assert.equal(await page.getByRole('button',{name:/Delete (My|Tutor) Account/}).count(),0,'Unimplemented permanent deletion must not be offered');
 } catch(error) {
  const debugPage=browser?.contexts()[0]?.pages()[0];
  if(debugPage){console.error('PAGE URL:',debugPage.url());console.error('PAGE TEXT:',(await debugPage.locator('body').innerText()).slice(0,5000));await debugPage.screenshot({path:'/tmp/fet-browser-failure.png'});}
  throw error;
 } finally { if(browser) await browser.close(); server.kill(); }
})().catch(e=>{console.error(e);process.exit(1)});
