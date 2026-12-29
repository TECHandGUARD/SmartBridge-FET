// Synthetic regression only, adapted from the established browser-auth-scope fixture.
// Intercepts every backend request; never use real credentials or data.
const {chromium}=require('playwright');const {spawn}=require('node:child_process');const assert=require('node:assert/strict');const {createHash}=require('node:crypto');const {readFileSync}=require('node:fs');
const app='http://127.0.0.1:5296',fixtureHost='smartbridge-test.supabase.co',api='https://'+fixtureHost;
const canary='Fictional private portfolio lifecycle canary';
const readRpcs=new Set(['get_staff_access','my_feature_access','action_notification_ids']);
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5296','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let i=0;i<100;i++){try{await fetch(app);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
  for(const width of [390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   const people=['FirstFictional','SecondFictional'].map((name,i)=>({id:'00000000-0000-4000-8000-00000000997'+(i+1),email:name+'@example.invalid',full_name:name+' Tutor',role:'student_tutor',tutor_type:'student_tutor',is_active:true,onboarding_complete:true,is_super_admin:false}));
   const auth=people.map(p=>({id:p.id,email:p.email,user_metadata:{},aud:'authenticated',role:'authenticated'}));
   const sessions=auth.map(u=>({access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:u.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only-'+u.id,expires_at:4102444800,expires_in:3600,token_type:'bearer',user:u}));
   let current=0,verified=[true,true],releaseProfile,releaseVerify,profileStarted=false,verifyStarted=false,holdSecond=false,verificationReads=0;
   let profileHold=new Promise(r=>{releaseProfile=r}),verifyHold=new Promise(r=>{releaseVerify=r});
   const signingReads=[],errors=[],writes=[],bodies=[],external=[],requestMetadata=[],diagnostics=[],receiptReads=[];let phase='initial',receiptMode='required';
   const copyText='Fictional historical signed copy.';const copyHash=createHash('sha256').update(copyText).digest('hex');let delayCopy=false,copyStarted=false,releaseCopy;let copyHold=new Promise(r=>{releaseCopy=r});
   await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),sessions[0]);
   await ctx.routeWebSocket('**/realtime/**',ws=>ws.close());
   await ctx.route('**/*',r=>{if(['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname))return r.continue();external.push(r.request().url());return r.abort();});
   await ctx.route(api+'/**',async route=>{
    const req=route.request(),url=new URL(req.url());let data=[],status=200;
    const index=req.headers().authorization==='Bearer '+sessions[1].access_token?1:0;
    bodies.push(req.postData()||'');requestMetadata.push(decodeURIComponent(req.url()),JSON.stringify(req.headers()));
    if(url.pathname==='/auth/v1/user')data=auth[index];
    if(url.pathname==='/auth/v1/token')data=sessions[current];
    if(url.pathname==='/rest/v1/users'){
     const target=url.searchParams.get('id')==='eq.'+people[1].id?1:0;
     if(holdSecond&&target===1){profileStarted=true;await profileHold;}
     data=req.headers().accept?.includes('vnd.pgrst.object')?people[target]:[people[target]];
    }
    if(url.pathname==='/rest/v1/tutor_profiles'){
     const target=url.searchParams.get('user_id')==='eq.'+people[1].id?1:index;
     if(url.searchParams.get('select')==='is_verified'){
      if(holdSecond&&target===1){verifyStarted=true;await verifyHold;}
      data={is_verified:verified[target]};verificationReads++;
     }else data={id:'fictional-tutor-'+target,user_id:people[target].id,full_name:people[target].full_name,is_verified:verified[target],subjects:['Mathematics'],hourly_rate:100,bio:'Fictional only'};
    }
    if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
    const rpc=url.pathname.split('/rpc/')[1];
    if(rpc==='tutor_signing_requirements'&&req.method()==='POST'){
     const payload=JSON.parse(req.postData()||'{}');
     const permitted=phase==='pending-verification'&&index===0&&people[index].role==='tutor_pending'&&people[index].onboarding_complete&&verified[index]===false&&payload.requested_role===null;
     assert.ok(permitted,'Unexpected signing read outside pending current-account phase');
     signingReads.push({phase,index});data={mode:'disabled',documents:[]};
    }
    if(rpc==='tutor_signing_receipts'&&req.method()==='POST'){
     assert.ok(phase.startsWith('receipt-'),'Receipt read outside legal-account phase');assert.deepEqual(JSON.parse(req.postData()||'{}'),{});receiptReads.push({phase,index});
     data={mode:receiptMode,receipts:index===0?[{version:'Historical-Fictional-1',signed_at:'2026-12-28T18:00:00Z',receipt_id:'fictional-first-receipt'}]:[]};
    }
    if(rpc==='tutor_signed_copy'&&req.method()==='POST'){
     assert.equal(index,0);assert.deepEqual(JSON.parse(req.postData()||'{}'),{receipt_id:'fictional-first-receipt'});assert.ok(phase.startsWith('receipt-'));
     if(delayCopy){copyStarted=true;await copyHold;}
     data={receipt_id:'fictional-first-receipt',signed_copy:copyText,copy_sha256:copyHash};
    }
    if(['PUT','PATCH','DELETE'].includes(req.method())||req.method()==='POST'&&url.pathname!=='/auth/v1/token'&&!readRpcs.has(rpc)&&rpc!=='tutor_signing_requirements'&&rpc!=='tutor_signing_receipts'&&rpc!=='tutor_signed_copy'){
     writes.push(url.pathname);if(rpc==='report_client_event'){let code='unknown';try{const value=JSON.parse(req.postData()||'{}').event_code;if(['render_error','unhandled_rejection','request_error'].includes(value))code=value;}catch{}diagnostics.push({phase,event:code});}status=405;data={message:'Read-only synthetic fixture'};
    }
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)}).catch(()=>{});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',req=>{const url=new URL(req.url());if(url.hostname===fixtureHost)diagnostics.push({phase,path:url.pathname,reason:(req.failure()?.errorText||'unknown').replace(/[^A-Za-z0-9_: .-]/g,'').slice(0,100)});});await page.goto(app+'/tutor-dashboard');
   const priorities=page.getByRole('region',{name:'Tutor work priorities'});
   const career=page.getByRole('region',{name:'30-day professional action plan'});
   const practical=page.getByRole('region',{name:'EdTech practical pathway'});
   const session=page.getByRole('region',{name:'Session practice workflow'});
   const back=async()=>{await page.getByRole('link',{name:'← Tutor Hub'}).click();await priorities.waitFor();};
   const toCareer=async()=>{await priorities.getByRole('link',{name:/Build your career/}).click();await career.waitFor();};
   const toPractice=async()=>{await page.getByRole('link',{name:/Continue EdTech Skills Lab/}).click();await practical.waitFor();};
   const toSession=async()=>{await priorities.getByRole('link',{name:/Teach your next lesson/}).click();await session.waitFor();};
   const storageKey=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')));assert.ok(storageKey);
   const authSignal=async index=>{current=index;await page.evaluate(({key,session})=>{localStorage.setItem(key,JSON.stringify(session));const channel=new BroadcastChannel(key);channel.postMessage({event:'SIGNED_IN',session});setTimeout(()=>channel.close(),100);},{key:storageKey,session:sessions[index]});};
   const fillAll=async()=>{
    await toCareer();await page.getByLabel('Professional display name').fill(canary);await career.getByLabel('Choose your starting point').selectOption('student-teacher');await career.getByLabel('Weekly development hours (0–40)').fill('4');await career.getByLabel('Optional monthly learning budget (R)').fill('0');await career.getByRole('checkbox',{name:'Choose one grade and subject focus.'}).check();
    await back();await toPractice();await practical.getByRole('button',{name:'Reveal reference answer'}).click();await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).check();
    await back();await toSession();await session.getByRole('checkbox',{name:'Review the confirmed booking and South African start time.'}).check();await back();
    // Prove all four were populated and survived ordinary navigation before testing clearing.
    await toCareer();assert.equal(await page.getByLabel('Professional display name').inputValue(),canary);await career.getByText('1 of 12 self-recorded',{exact:true}).waitFor();assert.equal(await career.getByLabel('Weekly development hours (0–40)').inputValue(),'4');await back();
    await toPractice();assert.ok(await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).isChecked());assert.ok(await practical.getByRole('button',{name:'Hide reference answer'}).isVisible());await back();
    await toSession();await session.getByText('1 of 10 checked',{exact:true}).waitFor();assert.ok(await session.getByRole('checkbox',{name:'Review the confirmed booking and South African start time.'}).isChecked());await back();
   };
   const blankAll=async()=>{
    await toCareer();assert.equal(await page.getByLabel('Professional display name').inputValue(),'');assert.equal(await career.getByLabel('Choose your starting point').inputValue(),'');assert.equal(await career.getByLabel('Weekly development hours (0–40)').inputValue(),'');assert.equal(await career.getByLabel('Optional monthly learning budget (R)').inputValue(),'');assert.ok(await career.getByRole('button',{name:'Download private plan'}).isDisabled());
    await back();await toPractice();assert.equal(await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).isChecked(),false);assert.ok(await practical.getByRole('button',{name:'Reveal reference answer'}).isVisible());assert.ok(await practical.getByRole('button',{name:'Download practice summary'}).isDisabled());
    await back();await toSession();await session.getByText('0 of 10 checked',{exact:true}).waitFor();assert.equal(await session.getByRole('checkbox',{name:'Review the confirmed booking and South African start time.'}).isChecked(),false);await back();
   };
   await priorities.waitFor();assert.ok(await page.getByText(/Welcome back, FirstFictional/).isVisible());await fillAll();await toCareer();assert.equal(await page.getByLabel('Professional display name').inputValue(),canary);await career.getByText('1 of 12 self-recorded',{exact:true}).waitFor();
   phase='switch-to-second';holdSecond=true;await authSignal(1);
   for(let i=0;i<100&&!profileStarted;i++)await new Promise(r=>setTimeout(r,50));assert.equal(profileStarted,true);
   await career.waitFor({state:'detached'});assert.equal(await page.getByLabel('Professional display name').count(),0);releaseProfile();
   for(let i=0;i<100&&!verifyStarted;i++)await new Promise(r=>setTimeout(r,50));assert.equal(verifyStarted,true);
   await page.getByText('Checking tutor verification…',{exact:true}).waitFor();assert.equal(await career.count(),0);releaseVerify();holdSecond=false;
   await career.waitFor();assert.equal(await page.getByLabel('Professional display name').inputValue(),'');await back();await page.getByText(/Welcome back, SecondFictional/).waitFor();await blankAll();
   phase='return-first';await authSignal(0);await page.getByText(/Welcome back, FirstFictional/).waitFor();await blankAll();
   await fillAll();phase='pending-verification';people[0].role='tutor_pending';verified[0]=false;await authSignal(0);await page.getByRole('heading',{name:'Tutor verification pending',exact:true}).waitFor();
   assert.equal(await career.count(),0);assert.equal(await practical.count(),0);assert.equal(await session.count(),0);
   // The pending branch uses its own authenticated read, not app-wide profile credentials.
   await page.getByText('Electronic signing is not active. Existing agreement acceptance is separate from a signature.',{exact:true}).waitFor();assert.ok(signingReads.length>0,'Pending screen must check signing requirements before changing role');
   people[0].role='student_tutor';const beforeRetry=verificationReads;await page.getByRole('button',{name:'Check verification'}).click();
   for(let i=0;i<100&&verificationReads===beforeRetry;i++)await new Promise(r=>setTimeout(r,50));assert.ok(verificationReads>beforeRetry);await page.getByRole('heading',{name:'Tutor verification pending',exact:true}).waitFor();assert.equal(await priorities.count(),0);
   phase='reverification';verified[0]=true;await page.getByRole('button',{name:'Check verification'}).click();await priorities.waitFor();await blankAll();
   // Historical records survive approval, correction and disabled policy, but never identity changes.
   phase='receipt-approved';await page.goto(app+'/terms');const copies=page.getByRole('region',{name:'My signed copies'});await copies.getByText(/Historical-Fictional-1/).waitFor();
   phase='receipt-correction';people[0].role='user';people[0].onboarding_complete=false;await authSignal(0);await copies.getByText(/Historical-Fictional-1/).waitFor();await page.reload();await copies.getByText(/Historical-Fictional-1/).waitFor();
   phase='receipt-disabled';receiptMode='disabled';await page.reload();await copies.getByText(/Historical-Fictional-1/).waitFor();
   const ordinaryDownload=page.waitForEvent('download');await copies.getByRole('button',{name:'Download signed copy'}).click();assert.equal(readFileSync(await (await ordinaryDownload).path(),'utf8'),copyText);
   // Hold one synthetic copy request in flight until the original record panel has unmounted.
   delayCopy=true;const interruptedDownloads=[];page.on('download',d=>interruptedDownloads.push(d.suggestedFilename()));await copies.getByRole('button',{name:'Download signed copy'}).click();
   for(let i=0;i<100&&!copyStarted;i++)await new Promise(r=>setTimeout(r,50));assert.ok(copyStarted,'Copy request must be in flight before identity switch');
   phase='receipt-switch';receiptMode='required';holdSecond=true;profileStarted=false;profileHold=new Promise(r=>{releaseProfile=r});await authSignal(1);
   for(let i=0;i<100&&!profileStarted;i++)await new Promise(r=>setTimeout(r,50));assert.ok(profileStarted);await copies.waitFor({state:'detached'});assert.equal(await page.getByText(/Historical-Fictional-1/).count(),0);releaseProfile();holdSecond=false;
   const copyResponse=page.waitForResponse(r=>r.url().endsWith('/rpc/tutor_signed_copy'));releaseCopy();await (await copyResponse).finished();
   await copies.getByText('No electronic signatures recorded for this account.',{exact:true}).waitFor();assert.equal(await page.getByText(/Historical-Fictional-1/).count(),0);assert.ok(receiptReads.some(r=>r.phase==='receipt-switch'&&r.index===1));await page.waitForTimeout(1100);assert.deepEqual(interruptedDownloads,[],'An interrupted signed-copy request must not save after identity change');
   assert.equal(await page.evaluate(text=>JSON.stringify({...localStorage,...sessionStorage}).includes(text),canary),false);assert.ok(!bodies.some(b=>b.includes(canary)));assert.ok(!requestMetadata.some(m=>m.includes(canary)));assert.ok(signingReads.length>0,'Pending screen must check signing requirements');assert.deepEqual(writes,[],JSON.stringify(diagnostics));assert.deepEqual(errors,[]);assert.ok(external.every(u=>['fonts.googleapis.com','fonts.gstatic.com'].includes(new URL(u).hostname)),JSON.stringify(external));await ctx.close();console.log('PASS',width,'private tutor state account switch, verified/pending recovery, read-only fictional fixture');
  }
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
