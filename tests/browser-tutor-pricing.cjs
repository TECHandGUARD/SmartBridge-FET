const {openTutorMenu}=require('./tutor-menu-helper.cjs');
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
 const savedProfiles=[],bookingCalls=[];let failProfileSave=true;let opportunitiesEnabled=true;let bookingRows=[];const checkoutCalls=[];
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
      assert.ok(!('sace_number' in req.postDataJSON()),'Approved registration cannot be overwritten by profile editor');
      assert.ok(!url.searchParams.get('select').includes('*'));
      assert.equal(url.searchParams.get('user_id'),'eq.'+profile.id);
      if(failProfileSave) {failProfileSave=false;status=503;data={message:'Profile save temporarily unavailable'};}
      else {tutorProfile={...tutorProfile,...req.postDataJSON()};data=tutorProfile;}
    }
  }
  if(url.pathname==='/rest/v1/rpc/my_feature_access') {
    data=[{feature_key:'opportunities',is_enabled:opportunitiesEnabled,locked_message:'Opportunities access is disabled for this account.'}];
  }
  if(url.pathname==='/rest/v1/rpc/messaging_contacts') {
    data=[{user_id:learnerId,full_name:'Demo Learner',role:'student',can_send:true,unread_count:0}];
  }
  if(url.pathname==='/rest/v1/tutor_directory') data=[tutorProfile];
  if(url.pathname==='/rest/v1/tutor_bookings') {data=bookingRows;if(url.searchParams.get('select')?.startsWith('id,tutor_id,student_name,subject,date,time,duration_hours,status')){const dates=url.searchParams.getAll('date'),lower=dates.find(x=>x.startsWith('gte.'))?.slice(4),upper=dates.find(x=>x.startsWith('lt.'))?.slice(3);data=bookingRows.filter(b=>b.tutor_id===profile.id&&(!lower||b.date>=lower)&&(!upper||b.date<upper));}}
  if(url.pathname==='/rest/v1/rpc/create_booking') {
    const body=req.postDataJSON();bookingCalls.push(body);assert.equal('amount' in body,false);
    data={id:'booking-'+bookingCalls.length,tutor_name:tutorProfile.full_name,subject:body.chosen_subject,date:body.chosen_date,time:body.chosen_time,duration_hours:body.hours,is_intro:!!body.free_intro,amount:body.free_intro?0:20*body.hours,status:'pending',student_id:profile.id,payment_status:'pending',hold_expires_at:'2099-01-20T00:00:00Z'};bookingRows.push(data);
  }
  if(url.pathname.startsWith('/functions/')) {
   status=404;data={error:'Not available'};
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
  const workspace=await openTutorMenu(page);
  await workspace.getByRole('heading',{name:'Schedule & sessions'}).waitFor();
  await workspace.getByRole('heading',{name:'Lesson preparation'}).waitFor();
  await workspace.getByRole('heading',{name:'Learners & practice'}).waitFor();
  await page.getByText('Still to add: profile photo, bio.').waitFor();
  await page.getByRole('link',{name:'Edit my profile',exact:true}).click();
  await page.getByText('Edit My Profile',{exact:true}).waitFor();
  await page.getByRole('link',{name:'← Tutor Hub'}).click();
  await page.getByRole('heading',{name:'Complete your tutor listing'}).waitFor();
  await openTutorMenu(page);await workspace.getByRole('link',{name:'View Earnings'}).waitFor();await workspace.getByRole('link',{name:'My Students'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 const today = await page.evaluate(() => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));
 const start=new Date(Date.now()-5*60000).toISOString(), end=new Date(Date.now()+30*60000).toISOString();
 bookingRows = [
   {id:'confirmed-classroom', tutor_id:profile.id,date:today,time:'12:00',start_time:start,end_time:end,duration_hours:.5,amount:0,status:'confirmed',subject:'Mathematics'},
   {id:'pending-classroom', tutor_id:profile.id,date:today,time:'13:00',end_time:end,duration_hours:.5,amount:0,status:'pending',session_link:'https://example.test/pending',subject:'Mathematics'},
 ];
 for(const width of [375,1280]) {
  await page.setViewportSize({width,height:900});
  await page.goto('http://127.0.0.1:5173/tutor-dashboard?section=sessions');
  const liveSessions=page.getByRole('region',{name:'Live sessions workspace'});
  const joinLink = liveSessions.getByRole('link', {name:'Join', exact:true});
  await joinLink.waitFor();
  assert.equal(await joinLink.getAttribute('href'), '/live-classroom/confirmed-classroom');
  // A private routine may link to a separate gated tool, but never embed or unlock it.
  assert.equal(await liveSessions.getByRole('region',{name:'Lesson Planner',exact:true}).count(),0);
  assert.equal(await liveSessions.getByRole('region',{name:'Quiz Builder',exact:true}).count(),0);
  assert.equal(await liveSessions.getByText(/Quiz Builder/).count(),0);
  const practice=liveSessions.getByRole('region',{name:'Session practice workflow'});
  const plannerShortcut=practice.getByRole('link',{name:'Open Lesson Planner (Premium access required)',exact:true});
  await plannerShortcut.waitFor();
  assert.equal(await plannerShortcut.getAttribute('href'),'/tutor-dashboard/lesson-planner');
  const beforeBooking=bookingCalls.length,beforeCheckout=checkoutCalls.length;
  await plannerShortcut.click();
  await page.waitForURL('**/tutor-dashboard/lesson-planner');
  await page.getByRole('heading',{name:'Lesson Planner',level:1,exact:true}).waitFor();
  await page.getByText('Lesson Planner — Premium',{exact:true}).waitFor();
  assert.equal(await liveSessions.count(),0);
  assert.equal(await page.getByRole('button',{name:'New Plan',exact:true}).count(),0);
  assert.equal(bookingCalls.length,beforeBooking);assert.equal(checkoutCalls.length,beforeCheckout);
  await page.goBack();await liveSessions.waitFor();await joinLink.waitFor();
  await page.waitForURL('**/tutor-dashboard/sessions');
  assert.equal(await page.getByRole('navigation',{name:'Tutor workspace sections'}).count(),0);
  await page.getByRole('link',{name:'← Tutor Hub'}).click();
  const menu=await openTutorMenu(page);
  await menu.waitFor();
  const destinations=await menu.getByRole('link').evaluateAll(links=>links.map(link=>[link.textContent.trim(),link.pathname]));
  const expectedDestinations=[
   ['Booking Requests','/tutor-dashboard/bookings'],['Set Availability','/tutor-dashboard/availability'],['Live Sessions','/tutor-dashboard/sessions'],['Virtual Meetings','/meetings'],
   ['Lesson Studio','/tutor-dashboard/lesson-studio'],['Teaching Toolkit','/tutor-dashboard/teaching-toolkit'],['Upload Resource','/tutor-dashboard/upload'],
   ['Lesson Planner','/tutor-dashboard/lesson-planner'],['STEM simulations','/tutor-dashboard/stem-simulations'],['Quiz Builder','/tutor-dashboard/quiz-builder'],
   ['Assessment Centre','/assessments'],['Practice & Assessments','/practice-hub'],['Presentation Studio','/presentations'],['Learning Hub','/learning-hub'],
   ['EdTech Skills Lab','/tutor-dashboard/edtech-skills'],['Career Studio','/tutor-dashboard/career-studio'],['Business Studio','/tutor-dashboard/business-studio'],
   ['Messages','/tutor-dashboard/messages'],['My Students','/tutor-dashboard/students'],['My Profile & Reviews','/tutor-dashboard/reviews'],['View Earnings','/tutor-dashboard/earnings'],['Communication','/communication']
  ];
  assert.deepEqual(destinations,expectedDestinations,'All intended workspace links appear once on this surface');
  assert.equal(new Set(destinations.map(([,path])=>path)).size,destinations.length,'No duplicate workspace routes');
  const headings={'/meetings':'A space to connect.','/communication':'Communication Hub'};
  for(const [label,path] of destinations){
   await menu.getByRole('link',{name:label,exact:true}).click();
   await page.waitForURL(url=>url.pathname===path);
   await page.getByRole('heading',{name:headings[path]||label,level:1,exact:true}).first().waitFor();
   assert.equal(await menu.count(),0);
   await page.goBack();
   await openTutorMenu(page);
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
  await openTutorMenu(page);await menu.getByRole('link',{name:'My Profile & Reviews',exact:true}).click();
  await page.getByText('Edit My Profile',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('SACE Registration Number',{exact:true}).getAttribute('readonly'),'');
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
