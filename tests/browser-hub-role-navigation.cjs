const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5274';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5274','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 let outage=true,enabled=false;
 for(const role of ['school_counselor','student','parent']){
 const user={id:randomUUID(),role,email:role+'-fixture@example.invalid',full_name:'Synthetic '+role,onboarding_complete:true,is_active:true},authUser={...user,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']}},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],provider=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/my_feature_access')){if(outage){status=503;data={message:'Synthetic access outage'};}else data=[{feature_key:'opportunities',is_enabled:enabled,locked_message:'Temporarily restricted'}];}
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname.startsWith('/functions/'))provider.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/'+(role==='school_counselor'?'counselor':role==='parent'?'parent-dashboard':'student-dashboard'));
 await page.goto(base+'/learning-hub');await page.getByRole('heading',{name:'Learning Hub',exact:true}).waitFor();
 const main=page.getByRole('main');await main.getByRole('link',{name:/Study guides/}).waitFor();
 if(role==='school_counselor'){
 assert.equal(await main.getByRole('link',{name:/Back to your dashboard/}).getAttribute('href'),'/counselor');assert.equal(await main.getByRole('link',{name:/CAPS documents|Video lessons|^Resources/}).count(),0);
 await page.goto(base+'/career-hub');await main.getByText('No tools in this hub are available for your account role right now.').waitFor();assert.equal(await main.getByRole('link',{name:/Bursaries|Student opportunities/}).count(),0);
 }else if(role==='student'){
 await page.goto(base+'/communication?tab=calls');await main.getByRole('button',{name:'Messages',exact:true}).waitFor();assert.equal(await main.getByRole('button',{name:'Calls',exact:true}).count(),0);assert.equal(await main.getByRole('button',{name:'Meetings',exact:true}).count(),0);
 await page.goto(base+'/career-hub');await main.getByRole('alert').getByText(/could not be verified/).waitFor();assert.equal(await main.getByRole('link',{name:/Student opportunities/}).count(),0);outage=false;await main.getByRole('button',{name:'Retry opportunities access'}).click();await main.getByText('Temporarily restricted',{exact:true}).waitFor();enabled=true;await page.reload();await main.getByRole('link',{name:/Student opportunities/}).waitFor();
 }else{
 await page.goto(base+'/communication?tab=calls');const call=main.getByRole('link',{name:/Calls/});await call.waitFor();assert.equal(await call.getAttribute('href'),'/meetings#instant-calls');
 await main.getByRole('button',{name:'Meetings',exact:true}).click();const meeting=main.getByRole('link',{name:/Meetings/});await meeting.waitFor();assert.equal(await meeting.getAttribute('href'),'/meetings#scheduled-meetings');
 await meeting.click();await page.waitForURL('**/meetings#scheduled-meetings');await page.locator('#scheduled-meetings').waitFor();
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(provider,[]);assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS',width,'counselor safe public study links and correct dashboard, learner adult call hidden and permission outage/retry, parent distinct meeting/call deep links, no provider');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
