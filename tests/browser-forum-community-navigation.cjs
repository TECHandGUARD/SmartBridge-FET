const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5291';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5291','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const [role,width] of [['student',320],['sace_tutor',390],['parent',1440]]){
 const user={id:randomUUID(),role,email:role+'-fixture@example.invalid',full_name:'Named '+role,onboarding_complete:true,is_active:true,is_verified:true};const authUser={id:user.id,email:user.email,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']}},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage();page.setDefaultTimeout(20000);const errors=[],writes=[],providers=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route('https://smartbridge-test.supabase.co/**',async r=>{const req=r.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname==='/rest/v1/tutor_profiles')data=url.searchParams.get('select')==='is_verified'?{is_verified:true}:{id:randomUUID(),user_id:user.id,is_verified:true};
 if(url.pathname==='/rest/v1/forum_posts'){
  if(req.method()==='POST'){const body=req.postDataJSON();writes.push(body);assert.equal(body.author_name,user.full_name);assert.equal(body.author_id,user.id);assert.ok(!body.author_name.includes('@'));data={...body,id:randomUUID()};}
  else data=[{id:'fixture-discussion',title:'How do I apply to university?',body:'Which official application page should I read?',category:'University Questions',author_name:'Learner A',created_at:'2026-12-24T08:00:00Z',is_removed:false},{id:'legacy-name',title:'Legacy discussion',body:'Synthetic legacy name fixture',category:'General',author_name:'private-name@example.invalid',created_at:'2026-12-24T08:00:00Z',is_removed:false}];
 }
 if(url.pathname.startsWith('/functions/'))providers.push(url.pathname);await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('FixturePassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/'+(role==='sace_tutor'?'tutor-dashboard':role+'-dashboard'));await page.goto(base+'/communication?tab=community-forum');
 const link=page.getByRole('link',{name:/Community Forum/});await link.waitFor();assert.equal(await link.getAttribute('href'),'/forum');await link.click();await page.getByRole('heading',{name:'Community Forum',exact:true}).waitFor();
 await page.getByText('Learner A',{exact:true}).waitFor();await page.getByText('Community member',{exact:true}).waitFor();assert.equal(await page.getByText('private-name@example.invalid',{exact:true}).count(),0);await page.getByRole('region',{name:'Community rules'}).getByText(/Participation is voluntary/).waitFor();
 await page.getByRole('button',{name:'New Discussion',exact:true}).click();await page.getByText(/Your account name will be shown/).waitFor();assert.deepEqual(writes,[],'Opening discussion is voluntary and does not create a post');
 await page.getByPlaceholder("What's your question or topic?").fill('Synthetic university question');await page.getByPlaceholder('Provide more details about your question...').fill('Synthetic message about official university application guidance.');await page.getByRole('button',{name:'Post Discussion',exact:true}).click();await page.getByText('Synthetic university question',{exact:true}).waitFor();assert.equal(writes.length,1);
 assert.deepEqual(providers,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close();console.log('PASS',role,width,'visible forum navigation, voluntary named posting, rules, no provider calls');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
