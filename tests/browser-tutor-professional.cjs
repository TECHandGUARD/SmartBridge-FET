const {openTutorMenu}=require('./tutor-menu-helper.cjs');
// Fictional-only browser coverage. No requests to live services.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:5291',fixtureHost='smartbridge-test.supabase.co';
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
async function contextFor(browser,role,width,idSuffix,{adminAssuranceUnavailable=false,profileVerified=true,active=true,staffEnabled=false}={}) {
 const ctx=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
 const person={id:'00000000-0000-4000-8000-00000000'+idSuffix,email:role+'@example.invalid',full_name:'Fictional Account Canary',role,is_active:active,onboarding_complete:true,is_super_admin:false};
 const user={id:person.id,email:person.email,user_metadata:role==='student'?{learner_study_profile:{grade:'Grade 10',subjects:['Mathematics']}}:{},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated',...(role==='admin'?{aal:'aal2',session_id:person.id,amr:[{method:'totp',timestamp:1798060000}]}:{})})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};
 const writes=[],unexpectedNetwork=[],requests=[];
 await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),session);
 await ctx.route('**/*',r=>{if(['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname))return r.continue();unexpectedNetwork.push(r.request().url());return r.abort();});
 await ctx.route('https://'+fixtureHost+'/**',async route=>{
 const req=route.request(),url=new URL(req.url());requests.push(req.postData()||'');
 let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=user;
 if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=staffEnabled?{enabled:true,permissions:[]}:null;
 // Distinguish a fully verified synthetic administrator from an assurance outage.
 if(url.pathname.endsWith('/rpc/admin_assurance_status')&&role==='admin'){
  if(adminAssuranceUnavailable){status=503;data={message:'Synthetic assurance unavailable'};}
  else data={required:true,verified:true};
 }
 if(url.pathname==='/rest/v1/tutor_profiles')data=url.searchParams.get('select')==='is_verified'?{is_verified:profileVerified}:{id:'fixture-'+idSuffix,user_id:person.id,full_name:'Fictional Account Canary',is_verified:profileVerified,subjects:['Mathematics'],hourly_rate:100,bio:'Fictional only'};
 if(['PUT','PATCH','DELETE'].includes(req.method())||req.method()==='POST'&&!url.pathname.includes('/rpc/')&&!url.pathname.startsWith('/auth/')){writes.push(url.pathname);status=405;data={message:'Fixture is read-only'};}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 return {ctx,writes,unexpectedNetwork,requests};
}
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5291','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
 let ready=false;for(let i=0;i<100;i++){try{await fetch(base);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}assert.ok(ready);
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const [width,role,id] of [[320,'student_tutor','9911'],[390,'sace_tutor','9912'],[1440,'tutor','9913']]){
  const {ctx,writes,unexpectedNetwork,requests}=await contextFor(browser,role,width,id);const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/tutor-dashboard');
  const nav=page.getByRole('navigation',{name:'Tutor workspace sections'});
  const priorities=page.getByRole('region',{name:'Tutor work priorities'});await priorities.waitFor();
  assert.equal(await priorities.getByRole('link',{name:/Plan your practice/}).count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.CI)await page.screenshot({path:'/tmp/premium-tutor-workspace-'+width+'.png',fullPage:true});
  // Mobile menu can be hidden and reopened without hiding primary task cards.
  const toggle=nav.getByRole('button',{name:'All workspace tools'});
  const businessLink=nav.getByRole('link',{name:'Business Studio',exact:true});await businessLink.waitFor();
  assert.equal(await businessLink.getAttribute('href'),'/tutor-dashboard/business-studio');
  if(width<1280){assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await businessLink.count(),1);assert.ok(await businessLink.isVisible());await toggle.press('Enter');assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.equal(await businessLink.count(),2);await toggle.press('Enter');assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await businessLink.count(),1);}
  await priorities.getByRole('link',{name:/Plan your practice/}).click();
  await page.getByRole('heading',{name:'Business Studio',exact:true,level:1}).waitFor();
  assert.ok(await page.getByText('Enter all assumptions within the indicated ranges').isVisible());
  await page.getByRole('button',{name:'Load fictional example'}).click();
  const results=page.getByRole('region',{name:'Business scenario results'});
  await results.getByText(/2[\s,.]300[,.]00/).first().waitFor();
  const detail=results.locator('button[aria-controls="business-detailed-results"]');
  const rows=results.locator('#business-detailed-results > div');
  if(width<1024){assert.equal(await detail.getAttribute('aria-expanded'),'false');await detail.press('Enter');assert.equal(await detail.getAttribute('aria-expanded'),'true');assert.ok(await detail.evaluate(b=>b===document.activeElement));}
  assert.equal(await rows.count(),10);for(const row of await rows.all())assert.ok(await row.isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await results.getByRole('status').filter({hasText:/Scenario recalculated.*Workload fits selected time budget/}).waitFor({state:'attached'});
  if(width<1024){await detail.press('Enter');assert.equal(await detail.getAttribute('aria-expanded'),'false');}
  const scenarioEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download private scenario'}).click();const scenario=await scenarioEvent;
  assert.match(await readFile(await scenario.path(),'utf8'),/Hypothetical estimates only/);
  const workBudget=page.getByLabel('Personal monthly work-time budget (hours)');await workBudget.fill('10');await results.getByText('Workload review needed',{exact:true}).waitFor({state:'visible'});await results.getByText('Projected paid teaching and preparation exceed your work-time budget.').waitFor();
  await results.getByRole('status').filter({hasText:/Scenario recalculated.*Workload review needed/}).waitFor({state:'attached'});
  const warning=results.getByText('Workload review needed',{exact:true});assert.ok(await warning.isVisible());assert.ok(await warning.evaluate(node=>Boolean(node.compareDocumentPosition(document.getElementById('business-detailed-results'))&Node.DOCUMENT_POSITION_FOLLOWING)));if(width<1024)assert.equal(await detail.getAttribute('aria-expanded'),'false');
  if(width<1024)await detail.press('Enter');assert.equal(await rows.count(),10);for(const row of await rows.all())assert.ok(await row.isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.CI)await page.screenshot({path:'/tmp/premium-tutor-business-workload-'+width+'.png',fullPage:true});
  const warnDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Download private scenario'}).click();const warnFile=await warnDownload;assert.match(await readFile(await warnFile.path(),'utf8'),/exceed your work-time budget/);
  await workBudget.fill('-1');assert.equal(await workBudget.getAttribute('aria-invalid'),'true');assert.equal(await page.getByRole('button',{name:'Download private scenario'}).count(),0);await results.getByRole('status').filter({hasText:'Enter valid assumptions to calculate your scenario.'}).waitFor({state:'attached'});
  await page.getByRole('button',{name:'Reset scenario'}).click();assert.equal(await workBudget.inputValue(),'');assert.equal(await warning.count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.reload();await page.getByLabel('Hypothetical price per paid teaching hour (R)').waitFor();assert.equal(await page.getByLabel('Hypothetical price per paid teaching hour (R)').inputValue(),'');
  await page.getByRole('link',{name:'← Tutor Hub'}).click();await openTutorMenu(page);await nav.getByRole('link',{name:'EdTech Skills Lab'}).click();
  await page.getByRole('heading',{name:'EdTech Skills Lab',exact:true}).waitFor();
  await page.getByRole('button',{name:/Digital organisation and safety/}).click();
  const check=page.getByLabel('I completed the practical challenge and checked my evidence. Record as self-assessed practice.');
  assert.ok(await check.isDisabled());await page.getByRole('radio',{name:'A learner attendance sheet with names'}).check();assert.ok(await check.isDisabled());
  await page.getByRole('radio',{name:'A fictional lesson-plan example with no learners identified'}).check();await check.check();
  await page.getByText('1 of 8 self-assessed activities complete',{exact:true}).waitFor();
  const practical=page.getByRole('region',{name:'EdTech practical pathway'});await practical.waitFor();await page.getByRole('link',{name:'Open practical pathway',exact:true}).press('Enter');await page.waitForURL(url=>url.hash==='#edtech-practice-pathway');await page.waitForFunction(()=>{const el=document.getElementById('edtech-practice-pathway');if(!el)return false;const y=el.getBoundingClientRect().top;return y>=0&&y<innerHeight-80;});assert.ok(await practical.getByRole('button',{name:'Download practice summary'}).isDisabled());await practical.getByRole('button',{name:'Reveal reference answer'}).click();await practical.getByText(/expands to x² \+ 7x \+ 6/).waitFor();await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).check();await practical.getByRole('button',{name:/Deepen/}).click();await practical.getByRole('checkbox',{name:'Separate text answer key checked.'}).check();await practical.getByRole('button',{name:/Create/}).click();await practical.getByRole('heading',{name:'Build a professional teaching work sample'}).waitFor();await page.waitForFunction(()=>document.activeElement?.textContent==='Build a professional teaching work sample');assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Build a professional teaching work sample');await practical.getByRole('checkbox',{name:'Diagnostic, independent and exit answers checked.'}).check();
  if(process.env.CI)await practical.screenshot({path:'/tmp/premium-tutor-skills-pathway-'+width+'.png'});
  await practical.getByRole('link',{name:'Open Lesson Studio'}).click();await page.getByRole('region',{name:'Tutor Lesson Studio'}).waitFor();
  await page.getByRole('link',{name:'← Tutor Hub'}).click();await page.getByRole('link',{name:/Continue EdTech Skills Lab/}).click();await practical.waitFor();
  assert.ok(await practical.getByRole('checkbox',{name:'Diagnostic, independent and exit answers checked.'}).isChecked());await practical.getByRole('button',{name:/Acquire/}).click();assert.ok(await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).isChecked());
  const summaryEvent=page.waitForEvent('download');await practical.getByRole('button',{name:'Download practice summary'}).click();const summaryFile=await summaryEvent;const summaryText=await readFile(await summaryFile.path(),'utf8');assert.match(summaryText,/Fictional\/self-assessed/);assert.match(summaryText,/\[x\] CAPS source and objective recorded/);assert.doesNotMatch(summaryText,/example\.invalid|00000000-0000/);await practical.getByRole('button',{name:'Reset practice pathway'}).click();assert.ok(await practical.getByRole('button',{name:'Download practice summary'}).isDisabled());
  await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).check();await page.reload();await practical.waitFor();assert.equal(await practical.getByRole('checkbox',{name:'CAPS source and objective recorded.'}).isChecked(),false);
  // Restore the earlier self-assessed legacy module via the ordinary practice flow after reload.
  await page.getByRole('button',{name:/Digital organisation and safety/}).click();await page.getByRole('radio',{name:'A fictional lesson-plan example with no learners identified'}).check();await check.check();
  await page.getByRole('link',{name:'Build a career portfolio'}).click();await page.getByRole('heading',{name:'Career Studio',exact:true}).waitFor();
  await page.getByLabel('Professional display name').fill('Fictional Career Canary');await page.getByLabel('Career stage').selectOption('Final-year student teacher');await page.getByLabel('Teaching subjects / specialisation').fill('Mathematics');
  const careerNav=page.getByRole('navigation',{name:'Career Studio sections'});
  const sectionLinks=careerNav.getByRole('link');assert.equal(await sectionLinks.count(),6);
  const ids=await sectionLinks.evaluateAll(links=>links.map(link=>link.hash.slice(1)));assert.equal(new Set(ids).size,6);
  const careerPath=new URL(page.url()).pathname;
  for(let i=0;i<ids.length;i++){const id=ids[i];assert.equal(await page.locator('[id="'+id+'"]').count(),1);await sectionLinks.nth(i).focus();await sectionLinks.nth(i).press('Enter');await waitVisibleCareerAnchor(page,id,'keyboard '+width+' '+role);assert.equal(new URL(page.url()).pathname,careerPath);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await page.goBack();await waitVisibleCareerAnchor(page,'career-opportunities','history back '+width+' '+role);assert.equal(await page.getByLabel('Professional display name').inputValue(),'Fictional Career Canary');
  await page.goForward();await waitVisibleCareerAnchor(page,'career-private-drafts','history forward '+width+' '+role);assert.equal(await page.getByLabel('Professional display name').inputValue(),'Fictional Career Canary');
  await page.getByRole('link',{name:'Open your 30-day growth plan'}).click();await waitVisibleCareerAnchor(page,'professional-action-plan','hero link '+width+' '+role);await page.getByRole('link',{name:'Open your 30-day growth plan'}).click();await waitVisibleCareerAnchor(page,'professional-action-plan','same fragment '+width+' '+role);
  await page.getByLabel('LinkedIn',{exact:true}).fill('https://www.linkedin.com.evil.invalid/in/fixture');await page.getByText('Enter a supported public profile HTTPS link with no tracking or sign-in details.').waitFor();assert.equal(await page.getByRole('link',{name:'Open my profile'}).count(),0);
  await page.getByLabel('LinkedIn',{exact:true}).fill('https://www.linkedin.com/in/fictional-tutor');await page.getByLabel('Include this link in my exported portfolio').check();
  await page.getByLabel('Indeed',{exact:true}).fill('https://profile.indeed.com/p/fictional-tutor');
  assert.equal(await page.getByRole('button',{name:'Download portfolio'}).count(),0);
  await page.getByLabel(/I am 18 or older/).check();const preview=page.locator('pre');await preview.waitFor();assert.match(await preview.innerText(),/Digital organisation and safety/);assert.match(await preview.innerText(),/linkedin\.com\/in\/fictional-tutor/);assert.doesNotMatch(await preview.innerText(),/indeed\.com|Fictional Account Canary|example\.invalid/);
  const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download portfolio'}).click();const download=await downloadEvent;assert.equal(download.suggestedFilename(),'SmartBridge-Career-Portfolio.txt');assert.match(await readFile(await download.path(),'utf8'),/Self-assessed SmartBridge/);
  const draftEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save profile and lesson draft'}).click();const privateDraft=await draftEvent;const bytes=await readFile(await privateDraft.path());assert.equal(JSON.parse(bytes.toString()).draft.attested,false);
  await page.getByRole('button',{name:'Clear profile and lesson draft'}).click();assert.equal(await page.getByLabel('Professional display name').inputValue(),'');
  await page.getByLabel('Restore profile and lesson draft').setInputFiles({name:'draft.json',mimeType:'application/json',buffer:bytes});await page.getByText('Private draft restored. Review details before sharing.').waitFor();assert.equal(await page.getByLabel('Professional display name').inputValue(),'Fictional Career Canary');assert.equal(await page.getByRole('button',{name:'Download portfolio'}).count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}).includes('Fictional Career Canary')),false);
  assert.deepEqual(writes,[]);assert.ok(!requests.some(s=>s.includes('Fictional Career Canary')||s.includes('/in/fictional-tutor')));assert.deepEqual(errors,[]);
  // A workspace route reload must not recover the memory-only personal draft.
  await page.reload();await page.getByLabel('Professional display name').waitFor();assert.equal(await page.getByLabel('Professional display name').inputValue(),'');
  await page.goto(base+'/tutor-dashboard/career-studio#professional-action-plan');await waitVisibleCareerAnchor(page,'professional-action-plan','direct fragment '+width+' '+role);assert.equal(await page.getByLabel('Professional display name').inputValue(),'');
  assert.ok(!unexpectedNetwork.some(url=>/linkedin\.com|indeed\.com|instagram\.com|facebook\.com/.test(url)));
  await ctx.close();console.log('PASS',width,role,'self-assessed challenge, nonpublic links, deliberate export, restore, memory-only privacy');
 }
 for(const [role,stage,id] of [['student_tutor','Final-year student teacher','9931'],['sace_tutor','Qualified teacher','9932']]){
  const {ctx,writes,requests}=await contextFor(browser,role,390,id);const page=await ctx.newPage();
  await page.goto(base+'/tutor-dashboard/edtech-skills');
  await page.getByRole('button',{name:/CAPS-aligned digital lesson design/}).click();
  await page.getByRole('button',{name:'Load fictional example'}).click();
  await page.getByLabel('Learning objective',{exact:true}).fill('Fictional objective: explain factorisation using an original example.');
  assert.ok(await page.getByRole('button',{name:'Download sample PDF'}).isDisabled());
  await page.getByLabel('This is my original or fictional example. I have checked that it contains no confidential or learner information.').check();
  const textEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download editable example'}).click();const textFile=await textEvent;assert.match(await readFile(await textFile.path(),'utf8'),/Fictional objective/);
  const pdfEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download sample PDF'}).click();const pdfFile=await pdfEvent;const pdfBytes=await readFile(await pdfFile.path());assert.equal(pdfBytes.subarray(0,4).toString(),'%PDF');
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');const pdf=await getDocument({data:new Uint8Array(pdfBytes)}).promise;const pdfText=[];for(let n=1;n<=pdf.numPages;n++){const p=await pdf.getPage(n);pdfText.push((await p.getTextContent()).items.map(i=>i.str||'').join(' '));}await pdf.destroy();assert.match(pdfText.join(' '),/Fictional objective/);assert.match(pdfText.join(' '),/printable alternative/);assert.doesNotMatch(pdfText.join(' '),/Fictional Account Canary/);
  // Restore a different fictional sample while the original approval was checked. Fresh review is mandatory.
  const saveDraftEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Save profile and lesson draft'}).click();
  const savedDraft=await saveDraftEvent;const imported=JSON.parse(await readFile(await savedDraft.path(),'utf8'));
  imported.draft.miniLesson.objective='Fictional objective revised: demonstrate a fresh factorisation example.';
  await page.getByLabel('Restore profile and lesson draft').setInputFiles({name:'restored-fictional-draft.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(imported))});
  await page.getByText('Private draft restored. Review details before sharing.',{exact:true}).waitFor();
  await page.getByLabel('Learning objective',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Learning objective',{exact:true}).inputValue(),imported.draft.miniLesson.objective);
  assert.equal(await page.getByLabel('This is my original or fictional example. I have checked that it contains no confidential or learner information.').isChecked(),false);
  assert.ok(await page.getByRole('button',{name:'Download sample PDF'}).isDisabled());
  assert.ok(await page.getByRole('button',{name:'Download editable example'}).isDisabled());
  await page.getByLabel('This is my original or fictional example. I have checked that it contains no confidential or learner information.').check();
  assert.ok(await page.getByRole('button',{name:'Download sample PDF'}).isEnabled());
  await page.getByRole('link',{name:'Build a career portfolio'}).click();
  await page.getByLabel('Professional display name').fill('Fictional educator');await page.getByLabel('Career stage').selectOption(stage);await page.getByLabel('Teaching subjects / specialisation').fill('Mathematics');
  await page.getByLabel(/I am 18 or older/).check();assert.doesNotMatch(await page.locator('pre').innerText(),/Fictional objective/);
  await page.getByLabel('Include my fictional mini-lesson work sample in my portfolio').check();assert.equal(await page.locator('pre').count(),0);await page.getByLabel(/I am 18 or older/).check();assert.match(await page.locator('pre').innerText(),/Fictional objective/);assert.doesNotMatch(await page.locator('pre').innerText(),/https:\/\//);assert.match(await page.locator('pre').innerText(),new RegExp(stage));
  assert.deepEqual(writes,[]);assert.ok(!requests.some(s=>s.includes('Fictional objective')));await ctx.close();console.log('PASS',role,'editable fictional mini-lesson PDF/text and optional no-link career export');
 }
 for(const [role,id] of [['student','9921'],['parent','9922'],['tutor_pending','9923'],['admin','9924']]){
  const {ctx,writes}=await contextFor(browser,role,390,id);const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const route of ['career-studio','business-studio','sessions']){
   await page.goto(base+'/tutor-dashboard/'+route);
   try{
    if(role==='tutor_pending')await page.getByRole('heading',{name:'Tutor verification pending'}).waitFor();
    else if(role==='student')await Promise.any([page.waitForURL(url=>url.pathname!=='/tutor-dashboard/'+route),page.getByRole('heading',{name:'Complete your study profile'}).waitFor()]);
    else if(role==='admin'&&route==='sessions'){await page.getByRole('region',{name:'Live sessions workspace'}).waitFor();}
    else if(role==='admin'){await page.waitForURL(url=>url.pathname==='/tutor-dashboard');await page.getByRole('heading',{name:/Welcome back/}).waitFor();await openTutorMenu(page);assert.equal(await page.getByRole('link',{name:'Business Studio',exact:true}).count(),0);assert.equal(await page.getByRole('link',{name:'Career Studio',exact:true}).count(),0);}
    else await page.waitForURL(url=>url.pathname!=='/tutor-dashboard/'+route);
    assert.equal(await page.getByLabel('Professional display name').count(),0,role);
    assert.equal(await page.getByRole('region',{name:'Business scenario assumptions'}).count(),0,role);
    assert.equal(await page.getByRole('region',{name:'Session practice workflow'}).count(),0,role);
    console.log('PASS denied private route',role,route);
   }catch(error){console.error('Private route denial did not reach its expected state',role,route,page.url(),(await page.locator('main').first().innerText({timeout:2000}).catch(()=>'' )).slice(0,500));throw error;}
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await ctx.close();
 }
 for(const [name,suffix,options] of [['unverified','9951',{profileVerified:false}],['inactive','9952',{active:false}],['delegated staff','9953',{staffEnabled:true}]]){
  const {ctx,writes}=await contextFor(browser,'tutor',390,suffix,options);const page=await ctx.newPage();
  for(const route of ['career-studio','business-studio']){
   await page.goto(base+'/tutor-dashboard/'+route);
   if(name==='unverified')await page.getByRole('heading',{name:'Tutor verification pending'}).waitFor();
   else if(name==='inactive')await page.getByRole('alert').getByText('Your account is inactive. Please contact support.').waitFor();
   else {await page.waitForURL(url=>url.pathname==='/tutor-dashboard');await page.getByRole('heading',{name:/Welcome back/}).waitFor();}
   assert.equal(await page.getByLabel('Professional display name').count(),0,name);assert.equal(await page.getByRole('region',{name:'Business scenario assumptions'}).count(),0,name);
   console.log('PASS professional route excluded',name,route);
  }
  assert.deepEqual(writes,[]);await ctx.close();
 }
 const outage=await contextFor(browser,'admin',390,'9925',{adminAssuranceUnavailable:true});const outagePage=await outage.ctx.newPage();
 for(const route of ['career-studio','business-studio']){
  await outagePage.goto(base+'/tutor-dashboard/'+route);
  await outagePage.getByRole('heading',{name:'Administrator verification unavailable'}).waitFor();
  assert.equal(await outagePage.getByLabel('Professional display name').count(),0);
  assert.equal(await outagePage.getByRole('region',{name:'Business scenario assumptions'}).count(),0);
  console.log('PASS administrator assurance outage protects private route',route);
 }
 assert.deepEqual(outage.writes,[]);await outage.ctx.close();
 console.log('PASS learner, parent, pending tutor, verified admin and unavailable-assurance admin cannot open private career or business forms');
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});

