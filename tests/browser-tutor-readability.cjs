// Fictional-only browser coverage. No requests to live services.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:5298',fixtureHost='smartbridge-test.supabase.co';
function visibleAnchor(id){
 const node=document.getElementById(id);
 if(!node||node!==document.activeElement||location.hash!=='#'+id)return false;
 const headers=[...document.querySelectorAll('header.fixed,header.sticky')].filter(h=>h.getClientRects().length);
 const tabs=[...document.querySelectorAll('nav.fixed[aria-label="Main navigation"]')].filter(n=>n.getClientRects().length);
 const top=Math.max(0,...headers.map(h=>h.getBoundingClientRect().bottom));
 const bottom=Math.min(innerHeight,...tabs.map(n=>n.getBoundingClientRect().top));
 const y=node.getBoundingClientRect().top;
 return y>=top&&y<bottom-32;
}
async function waitVisibleCareerAnchor(page,id,phase){
 try{await page.waitForFunction(visibleAnchor,id);}
 catch(error){
  const evidence=await page.evaluate(target=>{
   const node=document.getElementById(target);
   const rect=r=>({top:r.top,bottom:r.bottom,height:r.height});
   const headers=[...document.querySelectorAll('header.fixed,header.sticky')].filter(h=>h.getClientRects().length).map(h=>rect(h.getBoundingClientRect()));
   const tabs=[...document.querySelectorAll('nav.fixed[aria-label="Main navigation"]')].filter(n=>n.getClientRects().length).map(n=>rect(n.getBoundingClientRect()));
   return {expectedId:target,actualHash:location.hash,activeId:document.activeElement?.id,activeTag:document.activeElement?.tagName,target:node?rect(node.getBoundingClientRect()):null,headers,tabs,scrollY,maxScroll:document.documentElement.scrollHeight-innerHeight,viewport:[innerWidth,innerHeight],scrollMarginTop:node?getComputedStyle(node).scrollMarginTop:null,scrollBehavior:getComputedStyle(document.documentElement).scrollBehavior};
  },id);
  console.error('Career fragment focus/visibility check failed',phase,JSON.stringify(evidence));
  throw error;
 }
}
async function contextFor(browser,role,width,idSuffix,{adminAssuranceUnavailable=false,profileVerified=true,active=true,staffEnabled=false,priceAvailable=true}={}) {
 const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true,reducedMotion:'reduce'});
 const person={id:'00000000-0000-4000-8000-00000000'+idSuffix,email:role+'@example.invalid',full_name:'Fictional Account Canary',role,is_active:active,onboarding_complete:true,is_super_admin:false};
 const user={id:person.id,email:person.email,user_metadata:role==='student'?{learner_study_profile:{grade:'Grade 10',subjects:['Mathematics']}}:{},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated',...(role==='admin'?{aal:'aal2',session_id:person.id,amr:[{method:'totp',timestamp:1798060000}]}:{})})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};
 const writes=[],unexpectedNetwork=[],requests=[],planInterestWrites=[];
 await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),session);
 await ctx.route('**/*',r=>{if(['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname))return r.continue();unexpectedNetwork.push(r.request().url());return r.abort();});
 await ctx.route('https://'+fixtureHost+'/**',async route=>{
 const req=route.request(),url=new URL(req.url());requests.push(req.postData()||'');
 let data=[],status=200;
 if(url.pathname==='/auth/v1/user'){if(req.method()==='PUT'){
  const payload=req.postDataJSON();assert.deepEqual(Object.keys(payload.data||{}),['tutor_plan_interest']);assert.ok(['basic','pro',null].includes(payload.data.tutor_plan_interest));user.user_metadata.tutor_plan_interest=payload.data.tutor_plan_interest;planInterestWrites.push(payload.data.tutor_plan_interest);
 }data=user;}
 if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=staffEnabled?{enabled:true,permissions:[]}:null;
 // Distinguish a fully verified synthetic administrator from an assurance outage.
 if(url.pathname.endsWith('/rpc/admin_assurance_status')&&role==='admin'){
  if(adminAssuranceUnavailable){status=503;data={message:'Synthetic assurance unavailable'};}
  else data={required:true,verified:true};
 }
 if(url.pathname==='/rest/v1/subscription_prices'){if(priceAvailable)data=[{product:'student',amount_cents:12000},{product:'parent',amount_cents:10000},{product:'tutor_pro',amount_cents:17900}];else{status=503;data={message:'Fixture unavailable'};}}
 if(url.pathname==='/rest/v1/tutor_profiles')data=url.searchParams.get('select')==='is_verified'?{is_verified:profileVerified}:{id:'fixture-'+idSuffix,user_id:person.id,full_name:'Fictional Account Canary',is_verified:profileVerified,subjects:['Mathematics'],hourly_rate:100,bio:'Fictional only'};
 if(['PUT','PATCH','DELETE'].includes(req.method())&&!(req.method()==='PUT'&&url.pathname==='/auth/v1/user')||req.method()==='POST'&&!url.pathname.includes('/rpc/')&&!url.pathname.startsWith('/auth/')){writes.push(url.pathname);status=405;data={message:'Fixture is read-only'};}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 return {ctx,writes,unexpectedNetwork,requests,planInterestWrites};
}
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5298','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 const fs=require('node:fs/promises');const out='/tmp/tutor-readability-evidence';await fs.mkdir(out,{recursive:true});
 try{
 let ready=false;for(let i=0;i<100;i++){try{await fetch(base);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 const routes=[
  {key:'',name:'workspace',heading:/Welcome back/,body:'Teach with confidence. Build your practice. Develop the digital skills that shape your next professional chapter.',control:'Jump to workspace tasks',min:17},
  {key:'sessions',name:'sessions',heading:'Your session routine',body:'A private checklist for preparation, delivery and reflection. Use it independently of your booking status.',control:'Download checklist',min:16},
  {key:'edtech-skills',name:'skills',heading:'EdTech Skills Lab',body:'From understanding to teaching.',min:16},
  {key:'career-studio',name:'career',heading:'Career Studio',body:'Your professional network',control:'Open your 30-day growth plan',min:16},
  {key:'business-studio',name:'business',heading:'Business Studio',body:'Private by design',min:16},
 ];
 async function metrics(locator,min,tag){
  const d=await locator.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {font:parseFloat(s.fontSize),line:parseFloat(s.lineHeight),width:r.width,height:r.height,scroll:el.scrollWidth,client:el.clientWidth};});
  assert.ok(d.font>=min-0.01,tag+' font '+JSON.stringify(d));
  assert.ok(d.scroll<=d.client+3,tag+' internal overflow '+JSON.stringify(d));return d;
 }
 async function pageState(page,r,width,stage){
  const root=page.locator('.tutor-readable');await root.waitFor({state:'visible'});
  await page.evaluate(()=>document.fonts.ready);
  const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,items:[...document.querySelectorAll('.tutor-readable *')].filter(el=>el.getClientRects().length).map(el=>({tag:el.tagName,klass:typeof el.className==='string'?el.className:'svg',right:Math.round(el.getBoundingClientRect().right),left:Math.round(el.getBoundingClientRect().left),width:el.clientWidth,scroll:el.scrollWidth})).filter(el=>el.right>innerWidth+2||el.left<-2||el.scroll>el.width+4).slice(0,25)}));
  if(overflow.scroll>overflow.width+1){await page.screenshot({path:out+'/'+r.name+'-'+width+'-'+stage+'-failure.png',fullPage:true});console.error('Readable layout diagnostic',r.name,width,stage,JSON.stringify(overflow));}
  assert.ok(overflow.scroll<=overflow.width+1,r.name+' document overflow '+width+' '+stage);
  const rootWidth=await root.evaluate(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth}));assert.ok(rootWidth.scroll<=rootWidth.client+1,r.name+' workspace overflow '+width+' '+stage+' '+JSON.stringify(rootWidth));
  const target=page.getByText(r.body,{exact:true}).first();await target.waitFor();const baseMin=r.min*(stage==='zoom'?2:1);await metrics(target,baseMin,r.name+' '+width+' '+stage+' body');
  if(r.control){
   const control=page.getByRole('button',{name:r.control,exact:false}).or(page.getByRole('link',{name:r.control,exact:false})).first();
   await control.waitFor();const box=await metrics(control,16*(stage==='zoom'?2:1),r.name+' '+width+' '+stage+' action');assert.ok(box.height>=44,r.name+' target too short');
  }
  if(width<1024){
   const nav=page.getByRole('navigation',{name:'Main navigation'});await nav.waitFor();const labels=await nav.locator('button > span, a > span').evaluateAll(els=>els.map(el=>({size:parseFloat(getComputedStyle(el).fontSize),scroll:el.scrollWidth,client:el.clientWidth})));
   for(const l of labels){assert.ok(l.size>=14*(stage==='zoom'?2:1)-.01,'mobile label small '+JSON.stringify(l));assert.ok(l.scroll<=l.client+3,'mobile nav label overflow '+JSON.stringify(l));}
   const geometry=await page.evaluate(()=>{const n=document.querySelector('nav[aria-label="Main navigation"]');const main=document.getElementById('main-content');return {nav:n.getBoundingClientRect().height,padding:parseFloat(getComputedStyle(main).paddingBottom)};});
   assert.ok(geometry.padding>=geometry.nav-1,'unreserved mobile navigation '+JSON.stringify(geometry));
  }
 }
 for(const width of [320,390,768,1440]){
  const {ctx,writes,unexpectedNetwork,planInterestWrites}=await contextFor(browser,'student_tutor',width,'982'+String([320,390,768,1440].indexOf(width)));const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const r of routes){
   await page.goto(base+'/tutor-dashboard'+(r.key?'/'+r.key:''));
   await page.getByRole('heading',{name:r.heading,exact:typeof r.heading==='string'}).first().waitFor();
   await pageState(page,r,width,'normal');
   if(r.name==='business'&&width<1024){
    const nav=page.getByRole('navigation',{name:'Main navigation'});
    assert.equal(await nav.getByRole('button').count(),4);
    const growth=nav.getByRole('button',{name:'Professional growth (current section)',exact:true});
    await growth.click();
    const panel=page.getByRole('dialog',{name:'Professional growth',exact:true});await panel.waitFor();
    for(const label of ['EdTech Skills Lab','Career Studio','Business Studio','Tutor Hub overview'])await panel.getByRole('link',{name:label,exact:true}).waitFor();
    assert.equal(await panel.getByRole('link',{name:'Business Studio',exact:true}).getAttribute('aria-current'),'page');
    if(width===390){await page.waitForTimeout(300);await page.screenshot({path:out+'/quick-keys-growth-390.png'});}
    await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
    assert.ok(await growth.evaluate(el=>document.activeElement===el),'Escape returns focus to quick key');
    for(const [name,labels] of [
     ['Schedule & sessions',['Booking Requests','Set Availability','Live Sessions','Virtual Meetings']],
     ['Lesson preparation',['Lesson Studio','Teaching Toolkit','Upload Resource','Assessment Centre','Presentation Studio','Practice & Assessments','Learning Hub']],
     ['Learners & practice',['Messages','My Students','My Profile & Reviews','View Earnings','Communication']]
    ]){
     const key=nav.getByRole('button',{name:name==='Lesson preparation'?'Teaching — Lesson preparation':name,exact:true});await key.click();const sheet=page.getByRole('dialog',{name,exact:true});await sheet.waitFor();
     for(const label of labels)await sheet.getByRole('link',{name:label,exact:true}).waitFor();
     await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
    }
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    await growth.click();await panel.waitFor();
    const sizes=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,viewport:innerWidth,rows:[...el.querySelectorAll('a')].map(a=>({height:a.getBoundingClientRect().height,width:a.clientWidth,scroll:a.scrollWidth,font:parseFloat(getComputedStyle(a).fontSize)}))}));
    assert.ok(sizes.scroll<=sizes.width+1&&sizes.rows.every(row=>row.height>=44&&row.scroll<=row.width+1&&row.font>=32),JSON.stringify(sizes));
    await panel.getByRole('link',{name:'Business Studio',exact:true}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForTimeout(100);
    assert.ok(await panel.getByRole('link',{name:'Business Studio',exact:true}).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'Enlarged final link is reachable');
    await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
    await page.evaluate(()=>document.documentElement.style.fontSize='');

   }
   if(r.name==='business'){
    await page.getByRole('heading',{name:'Basic or Tutor Pro?'}).waitFor();
    await page.getByLabel('Current Tutor Pro catalogue price').waitFor();
    assert.match(await page.getByLabel('Current Tutor Pro catalogue price').innerText(),/179/);
    await page.getByText('Compare a hypothetical month of booking costs',{exact:true}).click();
    await page.getByLabel('Example one-hour session price (R)',{exact:true}).fill('150');
    await page.getByLabel('Example whole one-hour paid bookings per month',{exact:true}).fill('10');
    await page.getByText('If zero platform booking fees apply, the Pro price is below the illustrative Standard fees.',{exact:false}).waitFor();
    assert.match(await page.getByText('Illustrative Standard fees',{exact:true}).locator('..').innerText(),/350/);
    if(width===390||width===1440){
     await page.getByRole('heading',{name:'Basic or Tutor Pro?'}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
     await page.screenshot({path:'/tmp/premium-owner-plan-comparison-top-'+width+'.png'});
     await page.getByText('Illustrative Standard fees',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
     await page.screenshot({path:'/tmp/premium-owner-plan-comparison-results-'+width+'.png'});
     await page.evaluate(()=>window.scrollTo(0,0));
    }
   }
   if(width===390||width===1440){await page.screenshot({path:out+'/'+r.name+'-'+width+'.png',fullPage:true});await page.screenshot({path:out+'/'+r.name+'-'+width+'-viewport.png'});}
   // Root font enlargement is a synthetic text-resize stress test, not physical phone/browser zoom.
   await page.evaluate(()=>{document.documentElement.style.fontSize='200%';});
   await page.waitForTimeout(120);
   await pageState(page,r,width,'zoom');
   await page.evaluate(()=>{document.documentElement.style.fontSize='';});
   await page.addStyleTag({content:'.tutor-readable * {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important;} .tutor-readable p {margin-bottom:2em !important;}'});
   await page.waitForTimeout(80);
   await pageState(page,r,width,'spacing');
  }
  // Verify actual authenticated home and its top navigation agree with the Hub.
  await page.goto(base+'/');
  const access=page.getByRole('region',{name:'Quick Access'});await access.waitFor();
  const groupPaths=await access.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')).filter(path=>path!=='/opportunities').sort());
  assert.ok(groupPaths.includes('/tutor-dashboard/business-studio'));
  assert.ok(groupPaths.includes('/tutor-dashboard/reviews'));
  if(width<1024){
   await page.getByRole('button',{name:'Open navigation menu',exact:true}).click();
   const header=page.getByRole('dialog');
   const groups=header.getByLabel('Tutor workspace groups');
   await groups.waitFor();
   assert.deepEqual(await groups.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')).sort()),groupPaths);
   await page.keyboard.press('Escape');await header.waitFor({state:'hidden'});
  }
  if(width===390||width===1440)await page.screenshot({path:out+'/home-quick-access-'+width+'.png',fullPage:true});
  await access.getByRole('link',{name:'Business Studio',exact:true}).click();
  await page.getByRole('heading',{name:'Basic or Tutor Pro?'}).waitFor();
  await page.getByRole('heading',{name:'Compare the tools in your Tutor Hub'}).waitFor();
  const interest=page.getByRole('region',{name:'Choose what interests you (optional)'});await interest.waitFor();
  const proChoice=interest.getByRole('radio',{name:'Tutor Pro',exact:true});await proChoice.check();
  assert.deepEqual(planInterestWrites,[],'Interest selection alone must not write or purchase');
  await interest.getByRole('button',{name:'Save optional plan interest'}).click();
  await interest.getByText('Plan interest saved. No payment or subscription has been started.',{exact:true}).waitFor();
  assert.deepEqual(planInterestWrites,['pro']);
  await page.reload();await interest.getByRole('radio',{name:'Tutor Pro',exact:true}).waitFor();assert.ok(await interest.getByRole('radio',{name:'Tutor Pro',exact:true}).isChecked());
  await interest.getByRole('radio',{name:'No preference / decide later',exact:true}).check();await interest.getByRole('button',{name:'Save optional plan interest'}).click();
  await interest.getByText('Plan interest cleared.',{exact:true}).waitFor();assert.deepEqual(planInterestWrites,['pro',null]);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);// Existing exact @import in index.css is attempted but blocked by the fixture; no external request is allowed to proceed. No new destination or telemetry attempt is allowed.
  const baselineFont='https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Playfair+Display:wght@700;800&display=swap';
  assert.deepEqual(unexpectedNetwork.filter(url=>url!==baselineFont),[]);await ctx.close();
  console.log('PASS tutor typography, reflow, synthetic 200% root text & text spacing',width);
 }
 const unavailable=await contextFor(browser,'student_tutor',390,'9991',{priceAvailable:false});const errorPage=await unavailable.ctx.newPage();
 await errorPage.goto(base+'/tutor-dashboard/business-studio');
 await errorPage.getByText('Current Tutor Pro price unavailable. Review plan details before deciding.',{exact:true}).waitFor();
 await errorPage.getByText('Compare a hypothetical month of booking costs',{exact:true}).click();
 await errorPage.getByText('A valid current Tutor Pro catalogue price is required before a cost comparison can be shown.',{exact:true}).waitFor();
 assert.equal(await errorPage.getByLabel('Current Tutor Pro catalogue price').count(),0);
 assert.deepEqual(unavailable.writes,[]);
 await unavailable.ctx.close();console.log('PASS unavailable price does not produce an estimate or fallback');
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
