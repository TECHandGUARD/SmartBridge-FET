const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5247','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5247/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'student',email:'learner-current@example.invalid',full_name:'Fixture Learner',onboarding_complete:true,is_active:true};
 const authUser={...user,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);
 const errors=[],providerCalls=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const resource={id:randomUUID(),title:'Synthetic maths resource',subject:'Mathematics',grade:'Grade 11',type:'Worksheet',description:'Fixture description',file_url:'storage://tutor-resources/fixture-file.pdf',is_premium:true,is_featured:false,download_count:0,view_count:0,tags:['fixture'],is_approved:true,is_archived:false,tutor_email:'UNSAFE_TUTOR_EMAIL@example.invalid'};

 let entitlement='paid';
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users'){const current={...user,trial_started_at:entitlement==='trial'?new Date().toISOString():null};data=req.headers().accept?.includes('vnd.pgrst.object')?current:[current];}
 if(url.pathname==='/rest/v1/subscriptions'){if(entitlement==='paid')data=[{id:randomUUID(),status:'active',start_date:'2026-12-24',end_date:'2027-12-24'}];if(entitlement==='error'){status=503;data={message:'Synthetic entitlement outage'};}}
 if(url.pathname==='/rest/v1/resources')data=[resource];
 if(url.pathname.startsWith('/functions/')||url.pathname.startsWith('/storage/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5247/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');
 const visit=()=>page.goto('http://127.0.0.1:5247/subjects/math');
 await visit();await page.getByText(resource.title,{exact:true}).waitFor();await page.getByRole('button',{name:'Open file',exact:true}).filter({hasText:'Download'}).waitFor();assert.equal(await page.getByRole('link',{name:'Unlock',exact:true}).count(),0);
 entitlement='trial';await visit();await page.getByRole('link',{name:'Unlock',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Open file',exact:true}).filter({hasText:'Download'}).count(),0);
 entitlement='error';await visit();await page.getByRole('button',{name:'Retry access check',exact:true}).waitFor();assert.equal(await page.getByRole('link',{name:'Unlock',exact:true}).count(),0);
 entitlement='paid';await page.getByRole('button',{name:'Retry access check',exact:true}).click();await page.getByRole('button',{name:'Open file',exact:true}).filter({hasText:'Download'}).waitFor();
 await page.goto('http://127.0.0.1:5247/resources-library');
 const reference=page.getByRole('region',{name:/CAPS & annual teaching plans/});
 await reference.getByText(/source links/i).first().waitFor();
 assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await context.close();console.log('PASS',width,'verified paid resource link, trial denied by existing storage contract, error not upsell, official source links, no file/provider action');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
