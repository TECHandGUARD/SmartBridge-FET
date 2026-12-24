const {chromium}=require('playwright');const {spawn}=require('node:child_process');const assert=require('node:assert/strict');
(async()=>{const app='http://127.0.0.1:5211',api='https://smartbridge-test.supabase.co';const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5211','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(app+'/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [390,1440]){
 const ctx=await browser.newContext({viewport:{width,height:900}});const people=['FirstPrivate','SecondPrivate'].map((name,i)=>({id:'00000000-0000-4000-8000-00000000010'+(i+1),email:name+'@example.invalid',full_name:name+' Learner',role:'student',is_active:true,onboarding_complete:true}));
 const auth=people.map(p=>({id:p.id,email:p.email,user_metadata:{learner_study_profile:{grade:'Grade 12',subjects:['math']}},aud:'authenticated',role:'authenticated'}));
 const sessions=auth.map(u=>({access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:u.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh-'+u.id,expires_at:4102444800,expires_in:3600,token_type:'bearer',user:u}));
 let release,secondRead=false;const block=new Promise(r=>{release=r});const errors=[],reads=[];
 await ctx.routeWebSocket('**/realtime/**',ws=>ws.close());await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route(api+'/**',async route=>{const req=route.request(),url=new URL(req.url());let status=200,data=[];const index=req.headers().authorization==='Bearer '+sessions[1].access_token?1:0;
 if(url.pathname==='/auth/v1/user')data=auth[index];if(url.pathname==='/auth/v1/token')data=sessions[0];
 if(url.pathname==='/rest/v1/users'){assert.equal(url.searchParams.get('select'),'id,role,is_super_admin,onboarding_complete,is_active,is_verified,is_premium,trial_started_at,full_name,created_at');const target=url.searchParams.get('id');if(target==='eq.'+people[1].id){secondRead=true;await block;data=people[1];}else data=people[0];if(!req.headers().accept?.includes('vnd.pgrst.object'))data=[data];}
 if(url.pathname==='/rest/v1/study_progress'){const target=url.searchParams.get('student_id');reads.push(target);data=[{id:'row-'+index,subject:index?'Second account activity':'First private activity',grade:'Grade 12',study_sessions:1,last_access:'2026-12-24'}];}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)}).catch(()=>{});});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(people[0].email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');await page.goto(app+'/student-dashboard?section=progress');await page.getByText(/First private activity/).waitFor();
 // Model Supabase auth-js cross-tab session change: write the new session and publish its SDK event.
 const storageKey=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')));assert.ok(storageKey);
 await page.evaluate(({key,session})=>{localStorage.setItem(key,JSON.stringify(session));const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_IN',session});setTimeout(()=>channel.close(),100);},{key:storageKey,session:sessions[1]});
 for(let i=0;i<100&&!secondRead;i++)await new Promise(r=>setTimeout(r,50));assert.equal(secondRead,true);
 // The second profile request is still deliberately blocked. Old personal content must already be gone.
 await page.getByText(/First private activity/).waitFor({state:'hidden'});assert.equal(await page.getByText(/Welcome back, FirstPrivate/).count(),0);
 release();await page.getByText(/Welcome back, SecondPrivate/).waitFor();await page.getByText(/Second account activity/).waitFor();assert.equal(await page.getByText(/First private activity/).count(),0);assert.ok(reads.includes('eq.'+people[1].id));
 await page.goto(app+'/not-a-real-page');await page.getByRole('heading',{name:'Page Not Found'}).waitFor();assert.equal(await page.getByRole('link',{name:'Return to dashboard'}).getAttribute('href'),'/student-dashboard');assert.equal(await page.getByText('System Administrator Advisory').count(),0);
 await page.evaluate(key=>{localStorage.removeItem(key);const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_OUT',session:null});setTimeout(()=>channel.close(),100);},storageKey);
 await page.getByRole('link',{name:'Return home'}).waitFor();assert.equal(await page.getByRole('link',{name:'Return to dashboard'}).count(),0);
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',width,'cross-tab account switch hides private previous state before new profile loads; correct scoped 404 and signed-out navigation');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
