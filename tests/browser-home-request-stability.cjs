const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5249','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5249/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const [role,width,subjects] of [['student',320,['math']],['parent',390,undefined],['admin',1440,undefined]]){
 const user={id:randomUUID(),role,email:role+'-fixture@example.invalid',full_name:'Fixture User',onboarding_complete:true,is_active:true,is_super_admin:role==='admin',...(subjects?{subjects}:{})};
 const authUser={...user,user_metadata:{full_name:user.full_name,...(role==='student'?{learner_study_profile:{grade:'Grade 11',subjects:['math']}}:{})},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],homeReads=[],providerCalls=[];page.on('pageerror',e=>errors.push(e.message));let fail=true;
 const resource={id:randomUUID(),title:'Synthetic recent home resource',subject:'Mathematics',grade:'Grade 11',type:'Worksheet',is_premium:false,file_url:null,is_approved:true,is_archived:false,tutor_email:'UNSAFE@example.invalid'};
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname==='/rest/v1/resources'&&url.searchParams.get('limit')==='6'){
  if(req.method()==='GET')homeReads.push(url.searchParams.get('select'));assert.ok(!url.searchParams.get('select').includes('*'));assert.ok(!url.searchParams.get('select').includes('tutor_email'));assert.equal(url.searchParams.get('is_approved'),'eq.true');if(role==='student'){assert.equal(url.searchParams.get('subject'),'in.(Mathematics)');assert.equal(url.searchParams.get('grade'),'eq.Grade 11');}
  data=[resource];if(fail){status=503;data={message:'Synthetic resource outage'};}
 }
 if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5249/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL(role==='admin'?'**/admin':'**/'+role+'-dashboard');await page.goto('http://127.0.0.1:5249/');
 await page.getByRole('button',{name:'Retry recent resources'}).waitFor();const initial=homeReads.length;await page.waitForTimeout(1200);assert.equal(homeReads.length,initial,'No runaway retry during outage');assert.ok(initial<=3,'Bounded initial verification: '+initial);
 fail=false;const before=homeReads.length;await page.getByRole('button',{name:'Retry recent resources'}).click();await page.getByText(resource.title,{exact:true}).waitFor();await page.waitForTimeout(1000);assert.equal(homeReads.length,before+1,'Exactly one explicit retry; no render storm');assert.equal(await page.getByText(/UNSAFE/).count(),0);
 await page.setViewportSize({width:Math.max(320,width-10),height:880});await page.waitForTimeout(300);assert.equal(homeReads.length,before+1,'Layout change does not refetch');assert.deepEqual(errors,[]);assert.deepEqual(providerCalls,[]);await context.close();console.log('PASS',role,width,'one bounded fetch/retry, subject filter and no runaway loop across renders');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
