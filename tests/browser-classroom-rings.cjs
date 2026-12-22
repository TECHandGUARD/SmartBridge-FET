const { chromium }=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const api='https://smartbridge-test.supabase.co', app='http://127.0.0.1:5189';
const start=Date.parse('2027-01-15T10:00:00Z');
const people=['student','tutor'].map((role,i)=>({id:'00000000-0000-4000-8000-00000000007'+i,role,email:'test-'+role+'@example.test',
  full_name:'Fixture '+role,is_active:true,onboarding_complete:true}));
const id='00000000-0000-4000-8000-000000000079';
const booking={id,student_id:people[0].id,tutor_id:people[1].id,status:'confirmed',amount:0,
  subject:'Mathematics',date:'2027-01-15',time:'12:00:00',duration_hours:0.5,session_link:app+'/live-classroom/'+id};
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5189','--strictPort'],
   {env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let n=0;n<100;n++){try{await fetch(app+'/login');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  for(const person of people){
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles'});
   let gateCalls=0, expectedFilter=0, allowRing=person.role==='student';
   const errors=[];
   await context.addInitScript(()=>{
    window.fixtureTones=[];window.fixtureCapture=0;window.fixturePageHidden=false;
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.fixturePageHidden?'hidden':'visible'});
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.fixtureCapture++;throw Error('Ringing must not open devices');};
    window.AudioContext=class {
     constructor(){this.state='suspended';this.currentTime=0;this.destination={};}
     async resume(){this.state='running';}
     async close(){this.state='closed';}
     createGain(){return {connect(){},disconnect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}};}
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
   await page.clock.install({time:new Date(start-30000)});
   const ring=page.getByRole('button',{name:'Classroom ring · off',exact:true});
   await ring.click();
   assert.equal(await page.getByLabel('Ring tone').locator('option').count(),3);
   await page.getByLabel('Ring tone').selectOption('study-chime');
   await page.getByRole('button',{name:'Enable classroom ring',exact:true}).click();
   await page.waitForFunction(()=>window.fixtureTones.length===3);
   await page.waitForRequest(req=>req.url().includes('/rest/v1/tutor_bookings')&&req.url().includes('status=eq.confirmed'),{timeout:1500}).catch(()=>{});
   assert.ok(expectedFilter>0);
   assert.equal(gateCalls,0,'do not ring or check the room early');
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
   await page.waitForFunction(()=>window.fixtureTones.length===6);
   assert.ok(!page.url().includes('/live-classroom/'));
   assert.equal(await page.evaluate(()=>window.fixtureCapture),0);
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   await page.clock.runFor(1000);
   assert.equal(gateCalls,person.role==='student'?1:2,'already delivered slot should not ring again');
   await page.getByRole('button',{name:'Join classroom',exact:true}).click();
   await page.waitForURL('**/live-classroom/'+id);
   assert.equal(await page.evaluate(()=>window.fixtureCapture),0,'the reminder opens the lobby only');
   await page.getByRole('link',{name:'Back to bookings'}).click();
   const afterDelivery=gateCalls;
   await page.reload();await page.getByRole('button',{name:'Classroom ring · on'}).waitFor();
   await page.clock.runFor(1000);
   assert.equal(gateCalls,afterDelivery,'reload does not request a second ring for the same booking start');
   assert.equal(await page.getByText('Your lesson is starting',{exact:true}).count(),0);
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('PASS: both roles ring once, with hidden-tab and server-time guards, no reload duplicate and no media permission calls.');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
