const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5253';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5253','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const profile={id:randomUUID(),email:'learner-fixture@example.invalid',full_name:'Test Learner',role:'student',onboarding_complete:true,is_active:true,trial_started_at:new Date().toISOString()};
 const authUser={id:profile.id,email:profile.email,user_metadata:{learner_study_profile:{grade:'Grade 12',subjects:['math']},full_name:profile.full_name},role:'authenticated',aud:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:profile.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),session);
 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 const oldDate={id:randomUUID(),test_date:day(-30),venue:'Synthetic past test',city:'Fixture',registration_deadline:day(-40),tests_available:['AQL','MAT'],is_active:true,metadata:{}};
 const newDate={id:randomUUID(),test_date:day(30),venue:'Synthetic future test',city:'Fixture',registration_deadline:day(15),tests_available:['MAT'],is_active:true,registration_link:'https://nbt.ac.za.example.invalid/'};
 const past={id:randomUUID(),student_id:profile.id,nbt_test_date_id:oldDate.id,test_date:oldDate.test_date,tests_registered:['AQL','MAT'],status:'registered',aql_score:71,overall_band:'Intermediate',ql_score:45,metadata:{tracking_only:true,official_booking_confirmed:false},updated_at:'2026-11-01T00:00:00Z'};
 let regs=[past],outage=true,loseInsert=true,losePatch=true,rejectPatch=false;
 await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route('https://smartbridge-test.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let status=200,data=[];const one=req.headers().accept?.includes('vnd.pgrst.object');
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=one?profile:[profile];
 if(url.pathname.endsWith('/rpc/my_feature_access'))data=[{feature_key:'opportunities',is_enabled:true}];
 if(url.pathname==='/rest/v1/nbt_test_dates'){assert.ok(!url.searchParams.get('select').includes('*'));data=[oldDate,newDate];}
 if(url.pathname==='/rest/v1/nbt_registrations'){
   assert.equal(url.searchParams.get('student_id'),req.method()==='POST'?null:'eq.'+profile.id);assert.ok(!url.searchParams.get('select')?.includes('*'));
   const id=url.searchParams.get('id')?.slice(3);
   if(req.method()==='GET'){if(outage){status=503;data={message:'Synthetic temporary planner failure'};}else{const matches=id?regs.filter(r=>r.id===id):regs;data=one?(matches[0]||null):matches;}}
   if(req.method()==='POST'){const b=req.postDataJSON();assert.equal(b.student_id,profile.id);assert.deepEqual(b.tests_registered,['MAT']);assert.equal(b.metadata.official_booking_confirmed,false);writes.push(b);regs.push(b);data=b;if(loseInsert){loseInsert=false;status=503;data={message:'Synthetic saved response lost'};}}
   if(req.method()==='PATCH'){const b=req.postDataJSON();assert.equal(id,past.id);assert.ok(url.searchParams.has('updated_at'));assert.equal('aql_score' in b,false);assert.equal('overall_band' in b,false);writes.push(b);if(rejectPatch){data=null;}else{regs=regs.map(r=>r.id===id?{...r,...b,updated_at:'2026-11-02T00:00:00Z'}:r);data=regs.find(r=>r.id===id);if(losePatch){losePatch=false;status=503;data={message:'Synthetic score receipt lost'};}}}
 }
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto(base+'/opportunities');await page.getByRole('tab',{name:'NBT Schedule'}).click();await page.getByText(/Your personal planner could not be verified/).waitFor();assert.equal(await page.getByRole('button',{name:'Save to my planner'}).count(),0);
 outage=false;await page.getByRole('button',{name:'Retry planner'}).click();await page.getByRole('button',{name:/Details for/}).click();assert.equal(await page.getByRole('link',{name:'Book on NBT site'}).count(),0);assert.equal(await page.getByRole('button',{name:'AQL',exact:true}).count(),0);await page.getByRole('button',{name:'Save to my planner'}).click();await page.getByText('In your planner',{exact:true}).waitFor();
 assert.equal(writes.length,1);await page.getByRole('button',{name:'past',exact:true}).click();await page.getByRole('button',{name:/Details for/}).click();await page.getByText(/earlier combined AQL entry is preserved/).waitFor();assert.equal(await page.getByLabel('AL %',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('QL %',{exact:true}).inputValue(),'45');
 await page.getByLabel('AL %',{exact:true}).fill('101');await page.getByRole('button',{name:'Save Scores'}).click();await page.getByText(/Enter a percentage from 0 to 100/).waitFor();assert.equal(writes.length,1);
 await page.getByLabel('AL %',{exact:true}).fill('65');await page.getByLabel('AL benchmark band').selectOption('Intermediate Upper');await page.getByLabel('MAT %',{exact:true}).fill('0');await page.getByRole('button',{name:'Save Scores'}).click();await page.getByText('Self-recorded results saved.',{exact:true}).waitFor();
 assert.equal(writes.length,2);assert.equal(writes[1].metadata.self_recorded_domain_results_v1.al.score,65);assert.equal(writes[1].metadata.self_recorded_domain_results_v1.mat.score,0);assert.equal(regs[0].aql_score,71);
 await page.getByRole('button',{name:/Details for/}).click();await page.getByLabel('AL %',{exact:true}).fill('67');rejectPatch=true;await page.getByRole('button',{name:'Save Scores'}).click();await page.getByText(/The change could not be verified/).waitFor();assert.equal(await page.getByLabel('AL %',{exact:true}).inputValue(),'67');assert.equal(regs[0].metadata.self_recorded_domain_results_v1.al.score,65);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close();console.log('PASS',width,'NBT outage pauses saves, exact lost receipts, official domains, legacy preservation, no false score success');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
