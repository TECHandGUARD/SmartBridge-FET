const {chromium}=require('playwright');const {spawn}=require('node:child_process');const assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5219','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5219');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const context=await browser.newContext({viewport:{width,height:900}}),person={id:'00000000-0000-4000-8000-000000000101',email:'parent-test@example.invalid',full_name:'Parent Fixture',role:'parent',is_active:true,is_super_admin:false,onboarding_complete:true},user={id:person.id,email:person.email,user_metadata:{},aud:'authenticated',role:'authenticated'},session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};let readMode='ok',linkStatus='approved',mutationMode='lost',requestCalls=0,respondCalls=0;const learner1='00000000-0000-4000-8000-000000000201';const errors=[];
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=user;if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname==='/rest/v1/subscriptions')data=[{id:'subscription',status:'active',start_date:'2025-01-01',end_date:'2099-01-01'}];
 if(url.pathname.endsWith('/rpc/get_parent_links')){
  if(readMode==='failure'){status=503;data={message:'Fixture link outage'};}
  else data=[{id:'link1',parent_id:readMode==='wrong-scope'?'00000000-0000-4000-8000-000000000777':person.id,parent_email:person.email,student_id:learner1,student_email:'learner-one@example.invalid',status:linkStatus}];
 }
 if(url.pathname.endsWith('/rpc/respond_parent_link')){respondCalls++;const body=req.postDataJSON();assert.deepEqual(body,{link_id:'link1',decision:'revoked'});linkStatus='revoked';readMode='failure';status=503;data={message:'Lost reply after revoke'};}
 if(url.pathname.endsWith('/rpc/request_parent_link')){requestCalls++;assert.equal(req.postDataJSON().learner_email,'new-learner@example.invalid');data=mutationMode==='false'?false:true;}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5219/login');await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/parent-dashboard');
 await page.goto('http://127.0.0.1:5219/parent-dashboard?section=child');await page.getByText('approved',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Approve report access'}).count(),0);
 await page.getByRole('button',{name:'Remove report access'}).click();await page.getByRole('alert').filter({hasText:'Requests could not load'}).waitFor();assert.equal(await page.getByText('approved',{exact:true}).count(),0);assert.equal(await page.getByText('learner-one@example.invalid',{exact:false}).count(),0);assert.equal(await page.getByRole('button',{name:'Remove report access'}).count(),0);assert.equal(await page.getByRole('button',{name:'Request report access'}).isDisabled(),true);assert.equal(respondCalls,1);
 readMode='wrong-scope';await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByRole('alert').filter({hasText:'Requests could not load'}).waitFor();assert.equal(await page.getByText('learner-one@example.invalid',{exact:false}).count(),0);
 readMode='ok';await page.getByRole('button',{name:'Retry',exact:true}).click();await page.getByText('revoked',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Remove report access'}).count(),0);
 mutationMode='false';await page.getByLabel("Learner's email").fill('new-learner@example.invalid');await page.getByRole('button',{name:'Request report access'}).click();await page.getByText('We could not confirm this request. Refresh and check its status before trying again.',{exact:true}).last().waitFor();assert.equal(await page.getByText(/If the learner account is eligible/).count(),0);assert.equal(requestCalls,1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,'revocation lost reply, stale link hidden on outage, mismatched scope denied, no false request acknowledgement, learner-only approval');

 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
