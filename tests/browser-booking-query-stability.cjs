const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5259','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5259/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'student',email:'learner-current@example.invalid',full_name:'Fixture Learner',onboarding_complete:true,is_active:true};
 const authUser={...user,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);
 const errors=[],providerCalls=[],writes=[];page.on('pageerror',e=>errors.push(e.message));

 const booking={id:randomUUID(),student_id:user.id,student_name:'Synthetic Learner',tutor_id:randomUUID(),tutor_name:'Synthetic Tutor',tutor_profile_id:randomUUID(),subject:'Mathematics',date:'2027-03-24',time:'12:00',duration_hours:1,status:'confirmed',amount:0,payment_status:'pending',session_link:null,start_time:'2027-03-24T10:00:00Z',end_time:'2027-03-24T11:00:00Z'};
 let reads=0,directories=0,wrongScope=false;const channels=[];
 await context.addInitScript(()=>{let visible=true;Object.defineProperty(document,'visibilityState',{get:()=>visible?'visible':'hidden',configurable:true});window.__bookingVisibility=v=>{visible=v;};const native=window.setInterval.bind(window);window.__bookingTicks=[];window.setInterval=(fn,delay,...args)=>{if(delay===15000){window.__bookingTicks.push(()=>fn(...args));return native(()=>{},86400000);}return native(fn,delay,...args);};});
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname==='/rest/v1/tutor_bookings'&&url.searchParams.get('student_id')==='eq.'+user.id){const fields=url.searchParams.get('select');if(fields?.includes('session_link')){reads++;assert.doesNotMatch(fields,/\*|student_email|tutor_email|payment_reference|meeting_password|metadata|tutor_net/);await new Promise(r=>setTimeout(r,120));data=[wrongScope?{...booking,student_id:randomUUID()}:booking];}}
 if(url.pathname==='/rest/v1/tutor_directory'){if(url.searchParams.get('select')?.includes('subject_rates'))directories++;data=[];}
 if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5259/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');await page.goto('http://127.0.0.1:5259/bookings');await page.getByText('Synthetic Tutor',{exact:true}).waitFor();
 const initialReads=reads,initialDirectories=directories;assert.ok(initialReads>=1&&initialDirectories>=1);
 await page.evaluate(()=>{window.__bookingVisibility(false);for(let i=0;i<5;i++)window.__bookingTicks.forEach(fn=>fn());});
 await page.waitForTimeout(400);assert.equal(reads,initialReads);assert.equal(directories,initialDirectories);
 await page.evaluate(()=>{window.__bookingVisibility(true);for(let i=0;i<5;i++)window.__bookingTicks.forEach(fn=>fn());});
 await page.waitForTimeout(500);assert.equal(reads,initialReads+1);assert.equal(directories,initialDirectories);
 wrongScope=true;await page.evaluate(()=>window.__bookingTicks.forEach(fn=>fn()));await page.getByRole('button',{name:'Retry bookings',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Cancel',exact:true}).isDisabled(),true);
 wrongScope=false;await page.getByRole('button',{name:'Retry bookings',exact:true}).click();await page.getByRole('button',{name:'Retry bookings',exact:true}).waitFor({state:'hidden'});assert.equal(directories,initialDirectories+1);
 assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await context.close();console.log('PASS',width,'hidden booking route no poll, visible ticks single flight, directory not refetched, unexpected identity rejected, stale actions disabled, no provider');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
