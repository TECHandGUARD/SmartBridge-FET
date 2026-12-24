const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5268';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5268','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const p={id:randomUUID(),email:'tutor-fixture@example.invalid',full_name:'Test Tutor',role:'sace_tutor',onboarding_complete:true,is_active:true,is_verified:true,is_super_admin:false,trial_started_at:new Date().toISOString()};const au={id:p.id,email:p.email,user_metadata:{full_name:p.full_name},role:'authenticated',aud:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:p.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:au};
 const ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[],writes=[],provider=[];page.on('pageerror',e=>errors.push(e.message));
 let pref='email',outage=true,lose=true,zero=false;
 await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route('https://smartbridge-test.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let status=200,data=[];const one=req.headers().accept?.includes('vnd.pgrst.object');
 if(url.pathname==='/auth/v1/user')data=au;if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=one?p:[p];
 if(url.pathname==='/rest/v1/tutor_profiles'){const tutorProfile={id:'00000000-0000-4000-8000-000000000990',user_id:p.id,full_name:p.full_name,is_verified:true,is_active:true,subjects:['Mathematics'],bio:'Synthetic bio',hourly_rate:100};data=one?tutorProfile:[tutorProfile];}
 if(url.pathname==='/functions/v1/generate-lesson-plan'){provider.push(req.postDataJSON());data={objectives:['Explain a synthetic factorisation objective'],resources:['Teacher-reviewed example'],homework:'Review one teacher-selected example.',notes:'Review draft independently.',sources:[{title:'Synthetic indexed source',page:2,source_type:'test'}]};}
 else if(url.pathname.startsWith('/functions/'))provider.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(p.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/tutor-dashboard');await page.goto(base+'/tutor-dashboard?section=lesson-planner');page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'New Plan',exact:true}).click();
 await page.getByRole('combobox',{name:'Lesson subject'}).click();await page.getByRole('option',{name:'Mathematics',exact:true}).click();
 await page.getByRole('combobox',{name:'Lesson grade'}).click();await page.getByRole('option',{name:'Grade 10',exact:true}).click();
 await page.getByRole('combobox',{name:'Curriculum checkpoint template'}).click();
 await page.getByRole('option',{name:'Simplify and factorise algebraic expressions'}).waitFor();assert.equal(await page.getByRole('option',{name:/calculus/i}).count(),0);
 await page.getByRole('option',{name:'Simplify and factorise algebraic expressions'}).click();await page.getByRole('button',{name:'Apply',exact:true}).click();
 await page.getByPlaceholder('e.g. Intro to Trigonometry').waitFor();assert.match(await page.getByPlaceholder('e.g. Intro to Trigonometry').inputValue(),/factorise/);
 const notes=page.getByPlaceholder('Teaching observations, preparation reminders and private notes…');await notes.fill('Private fixture teaching note');
 const area=page.getByRole('region',{name:'Reviewable AI lesson draft'}),topic=area.getByLabel('Educational topic only'),allow=area.getByRole('checkbox'),send=area.getByRole('button',{name:'Generate reviewable draft'});
 await topic.fill('Contact example@example.invalid');assert.ok(await send.isDisabled());await allow.check();await send.click();await page.waitForTimeout(100);assert.deepEqual(provider,[]);
 await topic.fill('Factorisation of monic quadratic trinomials');await send.click();await area.getByText('Synthetic indexed source · Page 2 · test').waitFor();assert.deepEqual(provider,[{subject:'Mathematics',grade:'Grade 10',topic:'Factorisation of monic quadratic trinomials',curriculum:'CAPS'}]);
 assert.equal(await notes.inputValue(),'Private fixture teaching note');assert.equal(await page.getByText('Explain a synthetic factorisation objective',{exact:true}).count(),1);
 await area.getByRole('button',{name:'Apply reviewed draft'}).click();assert.equal(await notes.inputValue(),'Private fixture teaching note');await page.getByText('Explain a synthetic factorisation objective',{exact:true}).waitFor();assert.equal(await area.getByRole('button',{name:'Apply reviewed draft'}).count(),0);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close();console.log('PASS',width,'correct grade subject scaffold, private input rejected, minimal explicit provider body, review before apply, private notes preserved');

 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
