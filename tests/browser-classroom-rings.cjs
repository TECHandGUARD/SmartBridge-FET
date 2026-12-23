const { chromium }=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const api='https://smartbridge-test.supabase.co', app='http://127.0.0.1:5189';
const start=Date.parse('2027-01-15T10:00:00Z');
const people=['student','tutor'].map((role,i)=>({id:'00000000-0000-4000-8000-00000000007'+i,role,email:'test-'+role+'@example.test',
  full_name:'Fixture '+role,is_active:true,onboarding_complete:true}));
const id='00000000-0000-4000-8000-000000000079';
const booking={id,student_id:people[0].id,tutor_id:people[1].id,status:'confirmed',amount:0,
  student_email:people[0].email,tutor_email:people[1].email,tutor_name:'Fixture tutor',subject:'Mathematics',date:'2027-01-15',time:'12:00:00',duration_hours:0.5,session_link:app+'/live-classroom/'+id};
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5189','--strictPort'],
   {env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let n=0;n<100;n++){try{await fetch(app+'/login');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  // Render the exact production synthesizer through a real browser Web Audio
  // engine, not the fixture stub. No speakers, mic, or network are required.
  const audioContext=await browser.newContext();
  await audioContext.route('**/*',route=>route.request().url().startsWith(app+'/')?route.continue():route.abort());
  const audioPage=await audioContext.newPage();
  await audioPage.goto(app+'/login');
  const sounds=await audioPage.evaluate(async()=>{
    const {CLASSROOM_TONES,CLASSROOM_VOLUME_LEVELS,playClassroomTone}=await import('/src/lib/classroom-rings.js');
    const Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Ctx)throw Error('Offline Web Audio unavailable');
    const output=[];
    for(const tone of CLASSROOM_TONES)for(const level of CLASSROOM_VOLUME_LEVELS){
      const ctx=new Ctx(1,96000,48000);
      const adapter={state:'running',get currentTime(){return ctx.currentTime;},destination:ctx.destination,
        createOscillator:()=>ctx.createOscillator(),createGain:()=>ctx.createGain()};
      if(!playClassroomTone(adapter,tone.id,level.id))throw Error('Tone not generated');
      const buffer=await ctx.startRendering(),samples=buffer.getChannelData(0);
      let peak=0,energy=0,lastAudible=0,signature=0;
      for(let i=0;i<samples.length;i++){const v=samples[i];peak=Math.max(peak,Math.abs(v));energy+=v*v;if(Math.abs(v)>0.001)lastAudible=i;signature+=Math.abs(v)*(i+1);}
      output.push({id:tone.id,level:level.id,gain:level.gain,peak,rms:Math.sqrt(energy/samples.length),audibleUntil:lastAudible/48000,signature});
    }
    return output;
  });
  assert.equal(sounds.length,9);
  for(const s of sounds){assert.ok(s.peak>s.gain*.8&&s.peak<s.gain+.02&&s.peak<.6&&s.rms>0.005&&s.audibleUntil>0.5&&s.audibleUntil<1.5,JSON.stringify(s));}
  assert.equal(new Set(sounds.filter(s=>s.level==='high').map(s=>Math.round(s.signature))).size,3,'three distinct actual waveforms');
  for(const id of new Set(sounds.map(s=>s.id))){const levels=sounds.filter(s=>s.id===id);assert.ok(levels[0].rms<levels[1].rms&&levels[1].rms<levels[2].rms,'increasing volume');}
  console.log('PASS: real Web Audio renders all three short, non-silent, distinct tones',sounds);
  await audioContext.close();
  for(const person of people) for(const missedReminder of [false,true]){
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles'});
   let gateCalls=0, expectedFilter=0, allowRing=person.role==='student';
   const errors=[];
   await context.addInitScript(()=>{
    window.fixtureTones=[];window.fixtureGain=[];window.fixtureCapture=0;window.fixturePageHidden=false;
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.fixturePageHidden?'hidden':'visible'});
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.fixtureCapture++;throw Error('Ringing must not open devices');};
    window.AudioContext=class {
     constructor(){this.state='suspended';this.currentTime=0;this.destination={};window.fixtureLastAudio=this;}
     async resume(){this.state='running';}
     async close(){this.state='closed';}
     createGain(){return {connect(){},disconnect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(value){window.fixtureGain.push(value);}}};}
     createOscillator(){return {frequency:{},connect(){},disconnect(){},start(){window.fixtureTones.push(this.frequency.value);},stop(){}};}
    };
   });
   const auth={...person,user_metadata:{learner_study_profile:{grade:'Grade 10',subjects:['math']}},aud:'authenticated',role:'authenticated'};
   const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',
    refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:auth};
   await context.routeWebSocket('**/realtime/**',ws=>ws.close());
   await context.route('**/*',route=>route.request().url().startsWith(app+'/')?route.continue():route.abort());
   await context.route(api+'/**',async route=>{
    const req=route.request(),url=new URL(req.url());let data=[];
    if(url.pathname==='/auth/v1/user')data=auth;
    if(url.pathname==='/auth/v1/token')data=session;
    if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
    if(url.pathname==='/rest/v1/tutor_profiles')data={is_verified:true};
    if(url.pathname==='/rest/v1/tutor_bookings'){
     if(url.searchParams.get('status')==='eq.confirmed'){
      assert.equal(url.searchParams.get(person.role==='student'?'student_id':'tutor_id'),'eq.'+person.id);expectedFilter++;
     }
     data=req.headers().accept?.includes('vnd.pgrst.object')?booking:[booking];
    }
    if(url.pathname==='/rest/v1/rpc/can_ring_scheduled_classroom'){gateCalls++;assert.equal(req.postDataJSON().booking_key,id);data=allowRing;}
    if(url.pathname==='/rest/v1/rpc/can_join_live_classroom'){assert.equal(req.postDataJSON().booking_key,id);data=true;}
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
   await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(person.email);
   await page.getByPlaceholder('Password',{exact:true}).fill('FixtureOnly123');await page.getByRole('button',{name:'Sign In',exact:true}).click();
   await page.waitForURL('**/'+person.role+'-dashboard');
   const bookingPath=person.role==='student'?'/bookings':'/tutor-dashboard/bookings';
   await page.clock.install({time:new Date(start-(missedReminder?21*60000:30000))});
   if(missedReminder){
    await page.goto(app+bookingPath);
    const earlyMessage=page.getByText('Classroom opens 15 Jan, 11:40 SAST.',{exact:true});
    try{await earlyMessage.waitFor();}catch(error){
     console.error('Early guide layout',await earlyMessage.evaluate(el=>{const ancestors=[];for(let n=el;n&&ancestors.length<10;n=n.parentElement){const r=n.getBoundingClientRect(),s=getComputedStyle(n);ancestors.push({tag:n.tagName,className:n.className,width:r.width,height:r.height,display:s.display,visibility:s.visibility,flex:s.flex});}return ancestors;}).catch(()=>null));
     throw error;
    }
    assert.ok((await earlyMessage.boundingBox()).width>=100,'timing guidance remains readable on a narrow screen');
    assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).count(),0);
    await page.clock.fastForward(20*60000+30000);
    await page.getByRole('link',{name:'Join classroom',exact:true}).waitFor();
   }
   const ring=page.getByRole('button',{name:'Classroom ring · off',exact:true});
   await ring.click();
   assert.equal(await page.getByLabel('Ring tone').locator('option').count(),3);
   await page.getByLabel('Ring tone').selectOption('study-chime');
   assert.equal(await page.getByLabel('Ringtone volume').locator('option').count(),3);
   assert.equal(await page.getByLabel('Ringtone volume').inputValue(),'high');
   await page.getByLabel('Ringtone volume').selectOption('extra-clear');
   await page.getByRole('button',{name:'Enable classroom ring',exact:true}).click();
   await page.waitForFunction(()=>window.fixtureTones.length===3);
   assert.equal(await page.evaluate(()=>Math.max(...window.fixtureGain)),.55,'chosen volume used by opt-in preview');
   await page.waitForRequest(req=>req.url().includes('/rest/v1/tutor_bookings')&&req.url().includes('status=eq.confirmed'),{timeout:1500}).catch(()=>{});
   assert.ok(expectedFilter>0);
   assert.equal(gateCalls,0,'do not ring or check the room early');
   if(missedReminder)await page.evaluate(()=>{window.fixtureLastAudio.state='suspended';});
   if(person.role==='student'){
    await page.evaluate(()=>{window.fixturePageHidden=true;document.dispatchEvent(new Event('visibilitychange'));});
    await page.clock.fastForward(34000);
    assert.equal(await page.getByText('Your lesson is starting',{exact:true}).count(),0);
    assert.equal(gateCalls,0,'no ring checks while the tab is hidden');
    await page.evaluate(()=>{window.fixturePageHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
   }else{
    const refused=page.waitForResponse(response=>response.url().includes('can_ring_scheduled_classroom'));
    await page.clock.fastForward(34000);
    assert.equal(await (await refused).json(),false);
    assert.equal(await page.getByText('Your lesson is starting',{exact:true}).count(),0);
    await page.waitForTimeout(100);
    allowRing=true;
    await page.clock.fastForward(31000);
   }
   await page.getByText('Your lesson is starting',{exact:true}).waitFor();
   if(missedReminder){
    await page.getByText('Sound may be blocked in this tab. You can still join.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.fixtureTones.length),3,'no audio when browser sound is suspended');
   }else {await page.waitForFunction(()=>window.fixtureTones.length===6);assert.equal(await page.evaluate(()=>window.fixtureGain.filter(v=>v===.55).length),6,'scheduled ring uses selected volume');}
   assert.ok(!page.url().includes('/live-classroom/'));
   assert.equal(await page.evaluate(()=>window.fixtureCapture),0);
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   await page.clock.runFor(1000);
   assert.equal(gateCalls,person.role==='student'?1:2,'already delivered slot should not ring again');
   if(missedReminder){
    await page.getByRole('button',{name:'Join classroom',exact:true}).waitFor();
    await page.clock.runFor(17000);
    await page.getByText('Your lesson is starting',{exact:true}).waitFor({state:'hidden'});
    const persistent=page.getByRole('link',{name:'Join classroom',exact:true});
    assert.equal(await persistent.getAttribute('href'),'/live-classroom/'+id);
    assert.notEqual(await persistent.getAttribute('target'),'_blank');
    await persistent.focus();await page.keyboard.press('Enter');
   }else await page.getByRole('button',{name:'Join classroom',exact:true}).click();
   await page.waitForURL('**/live-classroom/'+id);
   assert.equal(await page.evaluate(()=>window.fixtureCapture),0,'the reminder opens the lobby only');
   await page.getByRole('link',{name:'Back to bookings'}).click();
   await page.waitForURL('**'+bookingPath);
   const afterDelivery=gateCalls;
   await page.reload();await page.getByRole('button',{name:'Classroom ring · on'}).waitFor();
   await page.getByText('Visual reminders on. Tap to re-enable sound in this tab.',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Classroom ring · on'}).click();
   assert.equal(await page.getByLabel('Ringtone volume').inputValue(),'extra-clear','volume survives reload');
   await page.getByText('Sound armed for this visible tab.',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.fixtureTones.length),0,'silent re-arm must not ring');
   await page.clock.runFor(1000);
   assert.equal(gateCalls,afterDelivery,'reload does not request a second ring for the same booking start');
   assert.equal(await page.getByText('Your lesson is starting',{exact:true}).count(),0);
   if(missedReminder){
    await page.getByRole('link',{name:'Join classroom',exact:true}).waitFor();
    await page.clock.fastForward(65*60000);
    await page.getByText('The classroom has closed.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>window.fixtureCapture),0);
    console.log('PASS: missed silent reminder, persistent keyboard join, role-specific return and closed window for '+person.role);
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('PASS: both roles ring once, with hidden-tab and server-time guards, no reload duplicate and no media permission calls.');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
