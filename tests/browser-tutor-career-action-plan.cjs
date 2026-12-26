// Fictional-only local browser test. Each request is intercepted; no live services.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:5295',fixtureHost='smartbridge-test.supabase.co';
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5295','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let i=0;i<100;i++){try{await fetch(base);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
  for(const [width,role,suffix] of [[320,'student_tutor','9961'],[390,'sace_tutor','9962'],[1440,'tutor','9963']]){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   const person={id:'00000000-0000-4000-8000-00000000'+suffix,email:role+'@example.invalid',full_name:'Fictional Tutor',role,is_active:true,onboarding_complete:true,is_super_admin:false};
   const user={id:person.id,email:person.email,user_metadata:{},aud:'authenticated',role:'authenticated'};
   const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};
   const writes=[],unexpectedNetwork=[],errors=[];
   await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),session);
   await ctx.route('**/*',r=>{if(['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname))return r.continue();unexpectedNetwork.push(r.request().url());return r.abort();});
   await ctx.route('https://'+fixtureHost+'/**',async route=>{
    const req=route.request(),url=new URL(req.url());let data=[],status=200;
    if(url.pathname==='/auth/v1/user')data=user;
    if(url.pathname==='/auth/v1/token')data=session;
    if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
    if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
    if(url.pathname==='/rest/v1/tutor_profiles')data=url.searchParams.get('select')==='is_verified'?{is_verified:true}:{id:'fixture-'+suffix,user_id:person.id,full_name:'Fictional Tutor',is_verified:true,subjects:['Mathematics'],hourly_rate:100,bio:'Fictional only'};
    if(['PATCH','DELETE','PUT'].includes(req.method())||req.method()==='POST'&&!url.pathname.includes('/rpc/')&&!url.pathname.startsWith('/auth/')){writes.push(url.pathname);status=405;data={message:'Fixture is read-only'};}
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/tutor-dashboard/career-studio');
   const plan=page.getByRole('region',{name:'30-day professional action plan'});await plan.waitFor();
   // Keyboard jump must bring the actual plan into view, not just change the fragment.
   await page.getByRole('link',{name:'Open your 30-day growth plan',exact:true}).press('Enter');
   await page.waitForURL(url=>url.hash==='#professional-action-plan');
   await page.waitForFunction(()=>{const el=document.getElementById('professional-action-plan');if(!el)return false;const y=el.getBoundingClientRect().top;return y>=0&&y<innerHeight-80;});
   const path=plan.getByLabel('Choose your starting point');
   await path.selectOption('student-teacher');await plan.getByText('0 of 12 self-recorded').waitFor();
   assert.ok(await plan.getByRole('button',{name:'Download private plan'}).isDisabled());
   await plan.getByLabel('Weekly development hours (0–40)').fill('4');await plan.getByLabel('Optional monthly learning budget (R)').fill('0');
   const first=plan.getByRole('checkbox',{name:'Choose one grade and subject focus.'});await first.check();
   await plan.getByText('1 of 12 self-recorded').waitFor();
   const downloadEvent=page.waitForEvent('download');await plan.getByRole('button',{name:'Download private plan'}).click();const downloaded=await downloadEvent;
   assert.equal(downloaded.suggestedFilename(),'SmartBridge-30-day-Professional-Action-Plan.txt');
   const text=await readFile(await downloaded.path(),'utf8');
   assert.match(text,/\[x\] Choose one grade and subject focus/);assert.match(text,/R0/);assert.doesNotMatch(text,/Fictional Tutor|example\.invalid|00000000-0000/);
   await plan.getByRole('link',{name:'Open Skills Lab',exact:true}).first().click();await page.getByRole('heading',{name:'EdTech Skills Lab',exact:true,level:1}).waitFor();
   await page.getByRole('link',{name:'Build a career portfolio'}).click();await plan.waitFor();assert.ok(await first.isChecked());
   await path.selectOption('qualified-teacher');await plan.getByText('0 of 12 self-recorded').waitFor();assert.equal(await first.count(),0);assert.equal(await plan.getByLabel('Weekly development hours (0–40)').inputValue(),'4');assert.equal(await plan.getByLabel('Optional monthly learning budget (R)').inputValue(),'0');
   await plan.getByLabel('Weekly development hours (0–40)').fill('-1');assert.ok(await plan.getByRole('button',{name:'Download private plan'}).isDisabled());await plan.getByLabel('Weekly development hours (0–40)').fill('4');
   await plan.getByRole('button',{name:'Reset action plan'}).click();assert.equal(await path.inputValue(),'');assert.equal(await plan.getByLabel('Weekly development hours (0–40)').inputValue(),'');
   await plan.getByLabel('Weekly development hours (0–40)').fill('4');
   await path.selectOption('independent-tutor');await plan.getByRole('checkbox',{name:'Pick one tutoring specialism.'}).check();await plan.getByText('1 of 12 self-recorded').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.CI)await page.screenshot({path:'/tmp/premium-tutor-growth-plan-'+width+'.png',fullPage:true});
   await page.reload();await plan.waitFor();assert.equal(await path.inputValue(),'');
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.ok(!unexpectedNetwork.some(url=>/linkedin\.com|indeed\.com|instagram\.com|facebook\.com/.test(url)));await ctx.close();console.log('PASS',width,role,'private action plan path selection, check/export, route continuity, path reset/reload, no account writes');
  }
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
