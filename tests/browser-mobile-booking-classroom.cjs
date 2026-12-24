const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const port=5188;
const app='http://127.0.0.1:'+port;
const api='https://smartbridge-test.supabase.co';
const minute=60_000;
const bookingId='00000000-0000-4000-8000-000000000018';
const learner={id:'00000000-0000-4000-8000-000000000019',email:'test-learner@example.test',role:'student',
  full_name:'Fixture learner',is_active:true,onboarding_complete:true};
const tutor={id:'00000000-0000-4000-8000-000000000020',user_id:'00000000-0000-4000-8000-000000000021',
  user_email:'test-tutor@example.test',full_name:'Fixture tutor',hourly_rate:120,subjects:['Life Sciences'],
  is_verified:true,is_active:true,offers_free_intro:true};
const auth={...learner,user_metadata:{learner_study_profile:{grade:'Grade 10',subjects:['lisc']}},aud:'authenticated',role:'authenticated'};
const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:learner.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:auth};
const initial=Date.parse('2027-01-15T09:20:00Z');
let simulatedNow=initial, booking=null, bookingsFail=true, directoryFail=false, attempts=[], payments=0, classroomChecks=0, accepted=0;
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(port),'--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;
  for(let i=0;i<100;i++){try{await fetch(app+'/login');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
  assert.ok(ready,'local app starts');
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles'});
  await context.routeWebSocket('**/realtime/**',ws=>ws.close());
  await context.route('**/*',route=>route.request().url().startsWith(app+'/')?route.continue():route.abort());
  await context.route(api+'/**',async route=>{
   const req=route.request(), url=new URL(req.url()); let status=200, data=[];
   if(url.pathname==='/auth/v1/user')data=auth;
   if(url.pathname==='/auth/v1/token')data=session;
   if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?learner:[learner];
   if(url.pathname==='/rest/v1/tutor_directory'){if(directoryFail){status=503;data={message:'Directory unavailable'};}else data=[tutor];}
   if(url.pathname==='/rest/v1/tutor_bookings'){
     if(bookingsFail){status=503;data={message:'Bookings unavailable'};}
     else data=req.headers().accept?.includes('vnd.pgrst.object')?booking:booking?[booking]:[];
   }
   if(url.pathname==='/rest/v1/rpc/create_booking'){
    const form=req.postDataJSON();attempts.push(form);assert.ok(form.free_intro);assert.equal(form.hours,0.5);assert.equal(form.chosen_subject,'Life Sciences');
    if(attempts.length===1){status=503;data={message:'Temporary booking failure'};}
    else {assert.equal(attempts[0].request_id,form.request_id);
      booking={id:bookingId,status:'pending',amount:0,is_intro:true,date:form.chosen_date,time:form.chosen_time,duration_hours:.5,
        student_id:learner.id,tutor_id:tutor.user_id,tutor_name:tutor.full_name,subject:form.chosen_subject};data=booking;}
   }
   if(url.pathname==='/rest/v1/rpc/arrange_introduction'){
    const p=req.postDataJSON();assert.equal(p.booking_key,bookingId);assert.equal(p.action,'accept_proposal');accepted++;
    booking={...booking,status:'confirmed',date:'2027-01-15',time:'12:00:00',start_time:'2027-01-15T10:00:00Z',end_time:'2027-01-15T10:30:00Z',session_link:app+'/live-classroom/'+bookingId};data=booking;
   }
   if(url.pathname==='/rest/v1/rpc/can_join_live_classroom'){
    classroomChecks++;assert.equal(req.postDataJSON().booking_key,bookingId);
    data=booking?.status==='confirmed'&&booking.student_id===learner.id&&simulatedNow>=Date.parse(booking.start_time)-20*minute&&simulatedNow<=Date.parse(booking.end_time)+30*minute;
   }
   if(url.pathname.includes('checkout')||url.pathname.includes('payment-gateways')) payments++;
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(initial);
  await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(learner.email);await page.getByPlaceholder('Password',{exact:true}).fill('FixtureOnly123');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');
  await page.goto(app+'/bookings');
  await page.getByRole('alert').filter({hasText:'We couldn’t load your bookings.'}).waitFor();assert.equal(await page.getByText('No active lesson reservations').count(),0);
  bookingsFail=false;
  await page.getByRole('button',{name:'Retry bookings'}).click();
  await page.getByRole('button',{name:'Schedule New Session'}).click();
  await page.getByRole('combobox',{name:'Tutor',exact:true}).click();
  await page.getByRole('option',{name:/Fixture tutor/}).click();
  await page.getByLabel('Session date').fill('2027-01-15');await page.getByLabel('Start time (SAST)').fill('12:30');
  await page.getByRole('checkbox',{name:/Free 30-minute introduction/}).check();
  const request=page.getByRole('button',{name:'Request Booking',exact:true});
  await request.click();await page.getByText('Temporary booking failure').waitFor();
  await request.click();await page.getByText('Waiting for your tutor to confirm.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).count(),0);
  assert.equal(payments,0);assert.equal(attempts.length,2);
  booking={...booking,proposed_date:'2027-01-15',proposed_time:'12:00:00'};
  await page.reload();
  await page.getByRole('button',{name:'Accept proposed introduction'}).click();
  await page.getByText(/Classroom opens .*11:40 SAST/).waitFor();assert.equal(accepted,1);
  assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).count(),0);
  assert.equal(await page.getByText('Free introduction · tutor approval required',{exact:true}).count(),0);
  const setTime=async value=>{simulatedNow=Date.parse(value);await page.clock.setFixedTime(simulatedNow);await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));};
  await setTime('2027-01-15T09:40:01Z');
  const link=page.getByRole('link',{name:'Join classroom',exact:true});
  await link.waitFor();
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'booking fits '+width);
    assert.ok((await link.boundingBox()).height >= 44, 'Join link has phone-friendly height');
  }
  assert.equal(context.pages().length,1);
  await link.click();await page.waitForURL('**/live-classroom/'+bookingId);
  await page.getByText('Ready to join your private classroom',{exact:true}).waitFor();assert.ok(classroomChecks>0);
  assert.equal(context.pages().length,1,'classroom opens in same tab');
  const safety=page.getByRole('region',{name:'Safety and support'});
  await safety.getByRole('link',{name:'112',exact:true}).waitFor();
  assert.equal(await safety.getByRole('link',{name:'112',exact:true}).getAttribute('href'),'tel:112');
  assert.equal(await safety.getByRole('link',{name:'10111',exact:true}).getAttribute('href'),'tel:10111');
  assert.equal(await safety.getByRole('link',{name:'116',exact:true}).getAttribute('href'),'tel:116');
  assert.equal(await safety.getByRole('link',{name:'Contact SmartBridge support',exact:true}).getAttribute('href'),'mailto:info@techandguard.co.za');
  assert.equal(await safety.getByRole('button',{name:'Leave the classroom now'}).count(),0);
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'classroom safety fits '+width);}

  await page.getByRole('link',{name:'Back to bookings'}).click();
  directoryFail=true;await page.reload();
  await page.getByRole('link',{name:'Join classroom',exact:true}).waitFor();
  assert.equal(await page.getByText('No active lesson reservations').count(),0);
  await setTime('2027-01-15T11:01:00Z');await page.getByText('The classroom has closed.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).count(),0);
  await page.getByText('Tutoring safety or safeguarding concern?',{exact:true}).click();await page.getByRole('region',{name:'Safety and support'}).getByRole('link',{name:'116',exact:true}).waitFor();
  for(const width of [320,390,1440]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'booking safety fits '+width);}
  assert.deepEqual(errors,[]);assert.equal(payments,0);
  console.log('PASS: phone booking read failure, free booking retry with same request ID, tutor proposal confirmation, timed same-tab classroom link, directory outage independence and closed state. No payments.');
 }catch(e){for(const ctx of browser?.contexts()??[])for(const p of ctx.pages())console.error((await p.locator('body').innerText()).slice(-2400));throw e;}
 finally{if(browser)await browser.close();server.kill();}
})().catch(error=>{console.error(error);process.exit(1);});
