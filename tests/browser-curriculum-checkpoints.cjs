const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5253','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5253/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'student',email:'learner-current@example.invalid',full_name:'Fixture Learner',onboarding_complete:true,is_active:true};
 const authUser={...user,user_metadata:{learner_study_profile:{grade:'Grade 10',subjects:['math','phsc']},full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);
 const errors=[],providerCalls=[],writes=[];page.on('pageerror',e=>errors.push(e.message));

 const legacy={id:randomUUID(),student_id:user.id,subject:'Mathematics',topic_id:'math_algebra',completed:true};
 const otherGrade={id:randomUUID(),student_id:user.id,subject:'Mathematics',topic_id:'atp1-g11-math-t1-simplify-exponents-and-surds',completed:true};
 let rows=[legacy,otherGrade],outage=true,loseSave=true,loseDelete=true,requestCount=0;const activity=[];
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname==='/rest/v1/syllabus_progress'){
  const subject=url.searchParams.get('subject')?.slice(3);
  if(req.method()==='GET'){requestCount++;assert.equal(url.searchParams.get('student_id'),'eq.'+user.id);if(outage){status=503;data={message:'Fixture outage'};}else data=rows.filter(r=>r.subject===subject);}
  if(req.method()==='POST'){assert.equal(args.student_id,user.id);assert.equal(args.student_email,user.email);assert.match(args.topic_id,/^atp1-g10-math-t1-/);writes.push(args);const row={...args,id:randomUUID()};rows.push(row);data=[row];if(loseSave){loseSave=false;status=503;data={message:'committed then lost receipt'};}}
  if(req.method()==='DELETE'){const topic=url.searchParams.get('topic_id')?.slice(3);assert.equal(subject,'Mathematics');assert.match(topic,/^atp1-g10-math-t1-/);rows=rows.filter(r=>r.topic_id!==topic);data=[];if(loseDelete){loseDelete=false;status=503;data={message:'committed then lost receipt'};}}
 }
 if(url.pathname==='/rest/v1/activity_log'&&req.method()==='POST')activity.push(args);
 if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5253/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');await page.goto('http://127.0.0.1:5253/student-dashboard?section=progress');
 const tracker=page.getByRole('region',{name:'Personal curriculum study checkpoints'});
 await tracker.getByText('Study checklist could not be verified.',{exact:false}).waitFor();
 const check=tracker.getByRole('checkbox',{name:'Simplify and factorise algebraic expressions',exact:true});assert.equal(await check.isDisabled(),true);
 assert.equal(await tracker.getByRole('option',{name:'Accounting',exact:true}).count(),0);assert.equal(await tracker.getByText(/calculus/i).count(),0);
 outage=false;await tracker.getByRole('button',{name:'Retry checklist'}).click();await tracker.getByText('1 earlier unscoped checklist record is preserved',{exact:false}).waitFor();
 assert.equal(await check.getAttribute('aria-checked'),'false');
 await check.click();await tracker.getByText('Study checkpoint saved.',{exact:true}).waitFor();assert.equal(await check.getAttribute('aria-checked'),'true');assert.equal(writes.length,1);
 await tracker.getByLabel('Checklist term').selectOption('2');await tracker.getByRole('checkbox',{name:'Work through Euclidean geometry arguments'}).waitFor();assert.equal(await tracker.getByRole('checkbox',{name:'Work through Euclidean geometry arguments'}).getAttribute('aria-checked'),'false');
 await tracker.getByLabel('Checklist term').selectOption('1');assert.equal(await check.getAttribute('aria-checked'),'true');
 await page.reload();await tracker.getByRole('checkbox',{name:'Simplify and factorise algebraic expressions',exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Simplify and factorise algebraic expressions"]')?.getAttribute('aria-checked')==='true');
 await tracker.getByRole('checkbox',{name:'Simplify and factorise algebraic expressions',exact:true}).press('Space');await tracker.getByText('Study checkpoint reopened.',{exact:true}).waitFor();
 assert.equal(rows.length,2);assert.equal(await tracker.getByRole('checkbox',{name:'Simplify and factorise algebraic expressions',exact:true}).getAttribute('aria-checked'),'false');
 assert.match(await tracker.getByRole('link',{name:/official DBE annual/i}).getAttribute('href'),/#page=2$/);
 await tracker.getByLabel('Checklist subject').selectOption('phsc');await tracker.getByRole('checkbox',{name:'Explain pulses and transverse and longitudinal waves'}).waitFor();
 assert.equal(await tracker.getByRole('checkbox',{name:'Explain pulses and transverse and longitudinal waves'}).getAttribute('aria-checked'),'false');
 assert.deepEqual(activity,[]);assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await context.close();console.log('PASS',width,'selected subjects, Grade10 ATP/source page, term isolation, old marks preserved, exact lost save/delete, no private study activity log');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
