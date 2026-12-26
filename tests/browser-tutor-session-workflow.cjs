// Fictional-only local browser test. Each request is intercepted; no live services.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:5293',fixtureHost='smartbridge-test.supabase.co';
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5293','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let i=0;i<100;i++){try{await fetch(base);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
  for(const [width,role,suffix] of [[320,'student_tutor','9941'],[390,'sace_tutor','9942'],[1440,'tutor','9943']]){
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
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/tutor-dashboard/sessions');
   const workflow=page.getByRole('region',{name:'Session practice workflow'});await workflow.waitFor();
   await workflow.getByText('0 of 10 checked',{exact:true}).waitFor();
   const first=workflow.getByRole('checkbox',{name:'Review the confirmed booking and South African start time.'});
   await first.check();await workflow.getByText('1 of 10 checked').waitFor();
   await workflow.getByRole('link',{name:'Open Lesson Studio'}).click();await page.getByRole('region',{name:'Tutor Lesson Studio'}).waitFor();
   await page.getByRole('link',{name:'← Tutor Hub'}).click();await page.getByRole('region',{name:'Tutor work priorities'}).getByRole('link',{name:/Teach your next lesson/}).click();
   assert.ok(await first.isChecked());await workflow.getByText('1 of 10 checked').waitFor();
   const event=page.waitForEvent('download');await workflow.getByRole('button',{name:'Download checklist'}).click();const download=await event;
   assert.equal(download.suggestedFilename(),'SmartBridge-Session-Checklist.txt');
   const downloaded=await readFile(await download.path(),'utf8');
   assert.match(downloaded,/\[x\] Review the confirmed booking/);assert.doesNotMatch(downloaded,/Fictional Tutor|example\.invalid|00000000-0000/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.CI)await page.screenshot({path:'/tmp/premium-tutor-session-workflow-'+width+'.png',fullPage:true});
   await page.reload();await workflow.waitFor();assert.equal(await first.isChecked(),false);
   for(const item of await workflow.getByRole('checkbox').all())await item.check();
   await workflow.getByText('10 of 10 checked',{exact:true}).waitFor();
   await workflow.getByText('All personal tasks checked. This is not a confirmation of a safe or completed lesson.',{exact:true}).waitFor();
   await workflow.getByRole('button',{name:'Reset',exact:true}).click();
   await workflow.getByText('0 of 10 checked',{exact:true}).waitFor();
   assert.equal(await first.isChecked(),false);
   await first.check();await page.getByRole('link',{name:'← Tutor Hub'}).click();
   const tools=page.getByRole('navigation',{name:'Professional workspace tools'});
   await tools.getByRole('link',{name:'Presentation Studio',exact:true}).click();
   await page.waitForURL(url=>url.pathname==='/presentations');
    // URL alone can update before React commits the route and unmounts the provider.
    await page.getByRole('heading',{name:'Presentation Studio',exact:true,level:1}).waitFor();
    await page.getByRole('region',{name:'Tutor work priorities'}).waitFor({state:'detached'});
    await page.goBack();
   await page.getByRole('region',{name:'Tutor work priorities'}).getByRole('link',{name:/Teach your next lesson/}).click();
   await workflow.waitFor();assert.equal(await first.isChecked(),false);

   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.ok(!unexpectedNetwork.some(url=>/linkedin\.com|indeed\.com|instagram\.com|facebook\.com/.test(url)));await ctx.close();console.log('PASS',width,role,'private session checklist; route continuity, explicit local export, reload/reset clearing, no writes, mobile reflow');
  }
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
