// Browser fixtures isolate the UI from live accounts. SQL fixtures exercise actual database rules.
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
  const errors=[];const context=await browser.newContext();const page=await context.newPage();
  page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE ERROR',e.message);});
  page.on('console',msg=>{if(msg.type()==='error')console.error('BROWSER ERROR',msg.text());});
  let profile={id:'00000000-0000-4000-8000-000000000101',email:'tutor@example.test',full_name:'Test Tutor',role:'tutor',onboarding_complete:true,is_active:true};
 const authUser={id:profile.id,email:profile.email,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name:profile.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEiLCJleHAiOjQxMDI0NDQ4MDAsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};

 let tutorProfile={id:'tutor-1',user_id:profile.id,user_email:profile.email,full_name:profile.full_name,session_price_per_hour:100,hourly_rate:100,subjects:['Mathematics'],grades:['Grade 12'],is_verified:true,is_active:true,subject_rates:{},offers_free_intro:false,metadata:{}};
 const learnerId='00000000-0000-4000-8000-000000000102';
 const savedProfiles=[],bookingCalls=[];let failProfileSave=true;let opportunitiesEnabled=true;let bookingRows=[];const checkoutCalls=[];let quizPlanPaid=false,quizCalls=0,quizWrites=0;
 await context.route('**/*',route=>{const host=new URL(route.request().url()).hostname;return host==='127.0.0.1'||host==='smartbridge-test.supabase.co'?route.continue():route.abort();});
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url());let data=[],status=200;
  if(url.pathname==='/auth/v1/user') data=authUser;
  if(url.pathname==='/auth/v1/token') data=session;
  if(url.pathname==='/rest/v1/users') data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];
  if(url.pathname==='/rest/v1/tutor_profiles') {
    data=tutorProfile;
    if(req.method()==='PATCH') {
      savedProfiles.push(req.postDataJSON());
      assert.equal(url.searchParams.get('user_id'),'eq.'+profile.id);
      if(failProfileSave) {failProfileSave=false;status=503;data={message:'Profile save temporarily unavailable'};}
      else {tutorProfile={...tutorProfile,...req.postDataJSON()};data=tutorProfile;}
    }
  }
  if(url.pathname==='/rest/v1/rpc/my_feature_access') {
    data=[{feature_key:'opportunities',is_enabled:opportunitiesEnabled,locked_message:'Opportunities access is disabled for this account.'}];
  }
  if(url.pathname==='/rest/v1/rpc/messaging_contacts') {
    data=[{user_id:learnerId,full_name:'Demo Learner',role:'student',can_send:true}];
  }
  if(url.pathname==='/rest/v1/tutor_directory') data=[tutorProfile];
  if(url.pathname==='/rest/v1/tutor_bookings') data=bookingRows;
  if(url.pathname==='/rest/v1/subscriptions'&&quizPlanPaid)data=[{id:'fixture-plan',status:'active',end_date:'2099-12-31'}];
  if(url.pathname==='/rest/v1/quizzes'&&req.method()==='POST')quizWrites++;

  if(url.pathname==='/rest/v1/rpc/create_booking') {
    const body=req.postDataJSON();bookingCalls.push(body);assert.equal('amount' in body,false);
    data={id:'booking-'+bookingCalls.length,tutor_name:tutorProfile.full_name,subject:body.chosen_subject,date:body.chosen_date,time:body.chosen_time,duration_hours:body.hours,is_intro:!!body.free_intro,amount:body.free_intro?0:20*body.hours,status:'pending',student_id:profile.id,payment_status:'pending',hold_expires_at:'2099-01-20T00:00:00Z'};bookingRows.push(data);
  }
  if(url.pathname.startsWith('/functions/')) {
   status=404;data={error:'Not available'};
   if(url.pathname.endsWith('/generate-quiz')){
    const body=req.postDataJSON();quizCalls++;
    assert.deepEqual(body,{subject:'Mathematics',grade:'Grade 10',topic:'Factorisation',question_count:3});
    if(quizCalls===1){status=422;data={error:'No matching indexed CAPS curriculum excerpt was found.'};}
    else {status=200;data={review_required:true,resources_used:[{title:'DBE Mathematics CAPS',page:21,source_type:'caps_documents'}],questions:Array.from({length:3},(_,i)=>({
     question:'Factorise example '+(i+1),options:['A','B','C','D'],correct_index:0,explanation:'Fixture explanation',source_indices:[1]
    }))};}
   }
   if(url.pathname.endsWith('/payment-gateways')){status=200;data={checkout_active:true,gateways:[{provider:'yoco',ready:true,enabled:true,mode:'test'}]};}
   if(url.pathname.endsWith('/create-checkout')){status=200;const body=req.postDataJSON();checkoutCalls.push(body);const booking=bookingRows.find(b=>b.id===body.booking_id);assert.equal(body.product,'booking');assert.equal('amount' in body,false);data={amount_cents:booking.amount*100,mode:'test',redirect_url:'https://c.yoco.com/checkout/test-booking'};}
  }
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await context.route('https://c.yoco.com/**',route=>route.fulfill({contentType:'text/html',body:'<h1>Hosted checkout fixture</h1>'}));
 await page.goto('http://127.0.0.1:5173/login');
 await page.getByPlaceholder('Email address').fill(profile.email);
 await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');
 await page.getByRole('button',{name:'Sign In',exact:true}).click();
 await page.waitForURL('**/tutor-dashboard');
 for (const [role, width] of [['student_tutor',375],['sace_tutor',1280],['tutor',1024]]) {
  profile.role=role;
  await page.setViewportSize({width,height:900});
  await page.goto('http://127.0.0.1:5173/tutor-dashboard');
  const workspace=page.getByRole('navigation',{name:'Tutor workspace sections'});
  await workspace.getByRole('heading',{name:'Schedule & sessions'}).waitFor();
  await workspace.getByRole('heading',{name:'Lesson preparation'}).waitFor();
  await workspace.getByRole('heading',{name:'Learners & practice'}).waitFor();
  await page.getByText('Still to add: profile photo, bio.').waitFor();
  await page.getByRole('link',{name:'Edit my profile',exact:true}).click();
  await page.getByText('Edit My Profile',{exact:true}).waitFor();
  await page.getByRole('link',{name:'← Tutor Hub'}).click();
  await page.getByRole('heading',{name:'Complete your tutor listing'}).waitFor();
  assert.equal(await workspace.getByRole('link',{name:'View Earnings'}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'));
 bookingRows = [
   {id:'confirmed-classroom', date:today, time:'12:00', end_time:'2099-01-01T13:00:00Z', status:'confirmed'},
   {id:'pending-classroom', date:today, time:'13:00', end_time:'2099-01-01T14:00:00Z', status:'pending', session_link:'https://example.test/pending'},
 ];
 for(const width of [375,1280]) {
  await page.setViewportSize({width,height:900});
  await page.goto('http://127.0.0.1:5173/tutor-dashboard?section=sessions');
  const liveSessions=page.getByRole('region',{name:'Live sessions workspace'});
  const joinLink = liveSessions.getByRole('link', {name:'Join', exact:true});
  await joinLink.waitFor();
  assert.equal(await joinLink.getAttribute('href'), '/live-classroom/confirmed-classroom');
  assert.equal(await liveSessions.getByText(/Lesson Planner|Quiz Builder/).count(),0);
  await page.waitForURL('**/tutor-dashboard/sessions');
  assert.equal(await page.getByRole('navigation',{name:'Tutor workspace sections'}).count(),0);
  await page.getByRole('link',{name:'← Tutor Hub'}).click();
  const menu=page.getByRole('navigation',{name:'Tutor workspace sections'});
  await menu.waitFor();
  const destinations=await menu.getByRole('link').evaluateAll(links=>links.map(link=>[link.textContent.trim(),link.pathname]));
  assert.equal(destinations.length,8);
  for(const [label,path] of destinations){
   await menu.getByRole('link',{name:label,exact:true}).click();
   await page.waitForURL(url=>url.pathname===path);
   await page.getByRole('heading',{name:label,level:1,exact:true}).first().waitFor();
   assert.equal(await menu.count(),0);
   await page.goBack();
   await menu.waitFor();
  }
  await menu.getByRole('link',{name:'Teaching Toolkit',exact:true}).click();
  await page.waitForURL('**/tutor-dashboard/teaching-toolkit');
  for(const [label,path] of [['Lesson Planner','lesson-planner'],['STEM simulations','stem-simulations'],['Quiz Builder','quiz-builder']]){
   await page.getByRole('navigation',{name:'Teaching tools'}).getByRole('link',{name:label,exact:true}).press('Enter');
   await page.waitForURL('**/tutor-dashboard/'+path);
   await page.reload();
   await page.getByRole('heading',{name:label,level:1,exact:true}).first().waitFor();
   if(path!=='stem-simulations')await page.getByText(label+' — Premium',{exact:true}).waitFor();
   await page.goBack();
  }
  await page.getByRole('link',{name:'← Tutor Hub'}).click();
  await page.getByRole('main').getByRole('link',{name:/Student Opportunities/}).waitFor();
  await menu.getByRole('link',{name:'My Profile & Reviews',exact:true}).click();
  await page.getByText('Edit My Profile',{exact:true}).waitFor();
  await page.getByLabel('One-on-One Rate (ZAR / Hour)').fill('1200.50');
  await page.getByLabel('Mathematics (R/hour)').fill('20');
  await page.getByRole('checkbox',{name:/Offer a free 30-minute/}).check();
  await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  if(width===375) {
    await page.getByText('Failed to save profile: Profile save temporarily unavailable',{exact:true}).first().waitFor();
    assert.equal(await page.getByLabel('One-on-One Rate (ZAR / Hour)').inputValue(),'1200.50');
    await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  }
  await page.getByText('Profile updated successfully!',{exact:true}).waitFor();
  assert.equal(savedProfiles.at(-1).hourly_rate,1200.5);
  assert.equal(savedProfiles.at(-1).study_year,null,'Blank optional study year saves as null');
  assert.equal(savedProfiles.at(-1).subject_rates.Mathematics,20);
  assert.equal(savedProfiles.at(-1).offers_free_intro,true);
  await page.getByLabel('One-on-One Rate (ZAR / Hour)').fill('30');
  await page.getByRole('button',{name:'Discard Changes',exact:true}).click();
  assert.equal(await page.getByLabel('One-on-One Rate (ZAR / Hour)').inputValue(),'1200.5');
  await page.getByLabel('One-on-One Rate (ZAR / Hour)').fill('');
  await page.getByRole('button',{name:'Preview',exact:true}).click();
  await page.getByText('Rate not set',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Back to Editing',exact:true}).click();
  await page.getByLabel('One-on-One Rate (ZAR / Hour)').fill('0');
  await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  await page.waitForFunction(()=>document.body.innerText.includes('Profile updated successfully!'));
  assert.equal(savedProfiles.at(-1).hourly_rate,0);
  await page.getByLabel('One-on-One Rate (ZAR / Hour)').fill('1200.50');
  await page.getByRole('button',{name:'Save Changes',exact:true}).click();
  await page.getByRole('button',{name:'Save Changes',exact:true}).filter({disabled:false}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Tutor profile fits width '+width);
  await page.screenshot({path:'/tmp/smartbridge-tutor-'+width+'.png',fullPage:true});
 }

 opportunitiesEnabled=false;
 await page.reload();
 await page.getByText('Edit My Profile',{exact:true}).waitFor();
 await page.getByRole('main').getByRole('link',{name:/Student Opportunities/}).waitFor({state:'hidden'});
 await page.goto('http://127.0.0.1:5173/opportunities');
 await page.getByRole('alert').filter({hasText:'Opportunities access is disabled for this account.'}).waitFor();
 opportunitiesEnabled=true;
 await page.reload();
 await page.getByRole('heading',{name:'Student Opportunities',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Premium Feature',exact:true}).waitFor();
 assert.equal(await page.getByRole('tab',{name:'My Applications',exact:true}).count(),0);
 await page.getByRole('link',{name:'Message a learner',exact:true}).click();
 await page.waitForURL('**/tutor-dashboard/messages');
 await page.getByLabel('Conversation',{exact:true}).selectOption(learnerId);
 await page.getByLabel('Your message',{exact:true}).waitFor();

 console.log('PASS: allowed tutor sees Opportunities on mobile and desktop, revoked tutor is blocked from the route, and a refreshed grant restores route access');

 quizPlanPaid=true;
 profile={...profile,role:'sace_tutor'};
 await page.setViewportSize({width:390,height:900});
 await page.goto('http://127.0.0.1:5173/tutor-dashboard/quiz-builder');
 await page.getByRole('button',{name:'AI Generate',exact:true}).click();
 await page.getByLabel('Subject *',{exact:true}).click();
 await page.getByRole('option',{name:'Mathematics',exact:true}).click();
 await page.getByLabel('Grade *',{exact:true}).click();
 await page.getByRole('option',{name:'Grade 10',exact:true}).click();
 await page.getByLabel('Questions',{exact:true}).click();
 await page.getByRole('option',{name:'3 questions',exact:true}).click();
 await page.getByLabel('Topic / CAPS Unit *',{exact:true}).fill('Factorisation');
 await page.getByRole('button',{name:'Generate Quiz with AI',exact:true}).click();
 await page.getByRole('alert').filter({hasText:'No matching indexed CAPS'}).waitFor();
 await page.getByRole('button',{name:'Generate Quiz with AI',exact:true}).click();
 await page.getByText('3 draft questions',{exact:true}).waitFor();
 await page.getByText('DBE Mathematics CAPS, p. 21 (CAPS curriculum)',{exact:true}).waitFor();
 await page.getByText('Sources: 1',{exact:true}).first().waitFor();
 const draftDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download review draft',exact:true}).click();
 const downloaded=await draftDownload;
 assert.equal(downloaded.suggestedFilename(),'smartbridge-ai-quiz-draft.txt');
 const draftText=require('node:fs').readFileSync(await downloaded.path(),'utf8');
 assert.ok(draftText.includes('Not published')&&draftText.includes('DBE Mathematics CAPS, p. 21')&&draftText.includes('Grade 10'));
 assert.equal(await page.getByRole('button',{name:'Save & Publish',exact:true}).count(),0);
 assert.equal(quizWrites,0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS: AI quiz shows missing CAPS evidence, previews a review draft, exports sources and never publishes');
 quizPlanPaid=false;
 bookingRows = [];
 profile={...profile,role:'student'};
 await page.goto('http://127.0.0.1:5173/student-dashboard');
 const activities = page.getByRole('navigation', {name:'Learning activities'});
 await activities.waitFor();
 for (const width of [375, 1280]) {
   await page.setViewportSize({width, height:900});
   for (const [name, path, heading] of [
     ['My assessments', '/assessments', 'Assessment Centre'],
     ['Practise a quiz', '/quiz', 'Practice Quiz'],
     ['My bookings', '/bookings', 'My Lesson Registrations'],
   ]) {
     await activities.getByRole('link', {name, exact:true}).click();
     await page.waitForURL('**' + path);
     await page.getByRole('heading', {level:1, name:heading, exact:true}).waitFor();
     await page.goBack();
     await activities.waitFor();
   }
 }
 console.log('PASS: learner opens assessments, quiz practice and bookings and returns to the dashboard on phone and desktop');
 await page.goto('http://127.0.0.1:5173/tutors');
 await page.getByRole('button',{name:'Book',exact:true}).click();
 const modal=page.getByRole('dialog');
 await modal.getByText('R20.00',{exact:true}).waitFor();
 await modal.getByRole('checkbox',{name:/[Ff]ree 30-minute/}).check();
 await modal.getByText('Free',{exact:true}).waitFor();
 assert.equal(await modal.getByRole('combobox').nth(1).isDisabled(),true);
 await modal.locator('input[type=date]').fill('2099-01-20');
 await modal.getByRole('button',{name:'Request Free Introduction',exact:true}).click();
 await modal.getByText('Request Sent!',{exact:true}).waitFor();
 assert.equal(bookingCalls.at(-1).free_intro,true);assert.equal(bookingCalls.at(-1).hours,0.5);
 await modal.getByRole('button',{name:'Close',exact:true}).click();
 await page.goto('http://127.0.0.1:5173/bookings');
 await page.getByRole('button',{name:'Schedule New Session'}).click();
 await page.getByRole('combobox').nth(0).click();await page.getByRole('option',{name:/Test Tutor/}).click();
 await page.getByText('R20.00',{exact:true}).waitFor();
 await page.getByRole('checkbox',{name:/[Ff]ree 30-minute/}).check();
 await page.getByText('Free',{exact:true}).waitFor();
 await page.locator('input[type=date]').fill('2099-01-21');
 await page.getByRole('button',{name:'Request Booking',exact:true}).click();
 await page.getByText('Booking request sent. Your tutor will confirm shortly.',{exact:true}).waitFor();
 assert.equal(bookingCalls.at(-1).free_intro,true);assert.equal(bookingCalls.at(-1).hours,0.5);
 await page.goto('http://127.0.0.1:5173/tutors');
 await page.getByRole('button',{name:'Book',exact:true}).click();
 await page.getByRole('dialog').locator('input[type=date]').fill('2099-01-22');
 await page.getByRole('button',{name:'Continue to secure payment',exact:true}).click();
 await page.waitForURL('https://c.yoco.com/**');
 assert.equal(checkoutCalls.length,1);
 await page.goto('http://127.0.0.1:5173/bookings?payment=cancelled');
 await page.getByText('Awaiting payment',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Pay R20.00 securely',exact:true}).click();
 await page.waitForURL('https://c.yoco.com/**');
 assert.equal(checkoutCalls.length,2);assert.equal(checkoutCalls[0].booking_id,checkoutCalls[1].booking_id);
 console.log('PASS: paid booking opens hosted checkout and cancelled checkout retries the same reservation');
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS: mobile and desktop tutor editing, failed-save retry, unrestricted and subject rates, intro opt-in, discard, unset preview and zero persistence');
 console.log('PASS: both learner booking entry points show subject cost, offer a 30-minute intro and submit no client price');
 } catch(error) {
  const debugPage=browser?.contexts()[0]?.pages()[0];
  if(debugPage){console.error('PAGE URL:',debugPage.url());console.error('PAGE TEXT:',(await debugPage.locator('body').innerText()).slice(0,5000));await debugPage.screenshot({path:'/tmp/fet-browser-failure.png'});}
  throw error;
 } finally { if(browser) await browser.close(); server.kill(); }
})().catch(e=>{console.error(e);process.exit(1)});
