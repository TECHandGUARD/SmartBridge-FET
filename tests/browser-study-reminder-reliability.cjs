const {chromium}=require('playwright');const {spawn}=require('node:child_process');const assert=require('node:assert/strict');
(async()=>{const app='http://127.0.0.1:5216',api='https://smartbridge-test.supabase.co';const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5216','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(app+'/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const ctx=await browser.newContext({viewport:{width,height:900}}),person={id:'00000000-0000-4000-8000-000000000101',email:'learner@example.invalid',full_name:'Learner Fixture',role:'student',is_active:true,onboarding_complete:true},user={id:person.id,email:person.email,user_metadata:{learner_study_profile:{grade:'Grade 12',subjects:['math']}},aud:'authenticated',role:'authenticated'},session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};let readFail=true, lostCreate=true, staleToggle=true, lostDelete=true;let rows=[];const writes=[],errors=[];
 await ctx.routeWebSocket('**/realtime/**',ws=>ws.close());await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route(api+'/**',async route=>{const req=route.request(),url=new URL(req.url());let status=200,data=[];
 if(url.pathname==='/auth/v1/user')data=user;if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
 if(url.pathname==='/rest/v1/study_reminders'){
   if(req.method()==='GET'){
     assert.equal(url.searchParams.get('student_id'),'eq.'+person.id);
     assert.equal(url.searchParams.get('select'),'id,subject,day_of_week,time,is_active');
     assert.equal(url.searchParams.get('limit'),'101');
     if(readFail){status=503;data={message:'Fixture schedule outage'};}else data=rows;
   }else if(req.method()==='POST'){
     const row=req.postDataJSON()[0];writes.push('POST');assert.equal(row.student_id,person.id);assert.equal(row.student_email,person.email);assert.equal(url.searchParams.get('select'),'id,subject,day_of_week,time,is_active');
     rows=[{id:'reminder-fixture',subject:row.subject,day_of_week:row.day_of_week,time:row.time,is_active:row.is_active}];
     if(lostCreate){lostCreate=false;status=503;data={message:'Lost reply after save'};}else data=rows[0];
   }else if(req.method()==='PATCH'){
     writes.push('PATCH');assert.equal(url.searchParams.get('student_id'),'eq.'+person.id);assert.equal(url.searchParams.get('id'),'eq.reminder-fixture');assert.equal(url.searchParams.get('is_active'),'eq.true');assert.deepEqual(req.postDataJSON(),{is_active:false});
     if(staleToggle){staleToggle=false;data=[];}else{rows=[{...rows[0],is_active:false}];data=[{id:rows[0].id,is_active:false}];}
   }else if(req.method()==='DELETE'){
     writes.push('DELETE');assert.equal(url.searchParams.get('student_id'),'eq.'+person.id);assert.equal(url.searchParams.get('id'),'eq.reminder-fixture');rows=[];
     if(lostDelete){lostDelete=false;status=503;data={message:'Lost delete reply'};}else data=[{id:'reminder-fixture'}];
   }
 }
 if(url.pathname==='/rest/v1/activity_log'&&req.method()==='POST'&&['reminder_toggled','reminder_deleted'].includes(req.postDataJSON()?.event_type))throw Error('Unexpected reminder telemetry');
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');
 await page.goto(app+'/student-dashboard?section=progress');await page.getByRole('alert').filter({hasText:'Your reminders could not be loaded'}).waitFor();assert.equal(await page.getByText(/No reminders set/).count(),0);assert.equal(await page.getByRole('button',{name:'Add',exact:true}).isDisabled(),true);
 readFail=false;await page.getByRole('button',{name:'Refresh reminders'}).click();await page.getByText(/No reminders set/).waitFor();
 await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByRole('button',{name:'Save Reminder'}).click();await page.getByRole('alert').filter({hasText:'We could not confirm this change'}).waitFor();assert.equal(rows.length,1);
 await page.getByRole('button',{name:'Refresh reminders'}).click();await page.getByRole('button',{name:'Disable reminder for Mathematics'}).waitFor();
 await page.getByRole('button',{name:'Save Reminder'}).click();await page.getByRole('alert').filter({hasText:'That weekly reminder already exists'}).waitFor();assert.equal(writes.filter(x=>x==='POST').length,1);
 await page.getByRole('button',{name:'Disable reminder for Mathematics'}).click();await page.getByRole('alert').filter({hasText:'We could not confirm this change'}).waitFor();assert.equal(await page.getByRole('button',{name:'Disable reminder for Mathematics'}).isDisabled(),true);
 await page.getByRole('button',{name:'Refresh reminders'}).click();await page.getByRole('button',{name:'Disable reminder for Mathematics'}).click();await page.getByRole('button',{name:'Enable reminder for Mathematics'}).waitFor();
 await page.getByRole('button',{name:'Delete reminder for Mathematics'}).click();await page.getByRole('alert').filter({hasText:'We could not confirm this change'}).waitFor();assert.equal(await page.getByText(/No reminders set/).count(),0);
 await page.getByRole('button',{name:'Refresh reminders'}).click();await page.getByText(/No reminders set/).waitFor();assert.deepEqual(writes,['POST','PATCH','PATCH','DELETE']);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',width,'UUID ownership, bounded projection, unavailable read, lost save and delete, duplicate prevention, stale mutation, no reminder telemetry');

 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
