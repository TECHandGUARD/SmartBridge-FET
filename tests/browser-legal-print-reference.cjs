// Isolated presentation QA. All account/document data is fictional; no live provider calls.
const {chromium} = require('playwright');
const {spawn} = require('node:child_process');
const {randomUUID, createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const BASE = 'http://127.0.0.1:5283';
const fixtureHost = 'smartbridge-test.supabase.co';
const normalize = s => String(s).replace(/\s+/g, ' ').trim();
const make = (doc_key, title, audience, version = '2.1', is_published = true) => {
  const content = '# '+title+'\n\nVersion '+version+' | Effective 17 October 2026\n\n'
    + Array.from({length:50},(_,i)=>'## Fictional section '+String(i+1).padStart(2,'0')+'\n\nFor demonstration only. Read this fictional reference carefully before proceeding.').join('\n\n');
  return {id:randomUUID(),doc_key,title,audience,category:'policy',version,is_published,content,updated_at:'2026-12-23T08:00:00Z',owner_user_id:null,contains_personal_information:false,file_path:null,document_sha256:createHash('sha256').update(content).digest('hex')};
};
const publicDoc = make('terms_student','Fictional Learner Reference','public');
const parentDoc = make('privacy_parent','Fictional Parent Reference','parent');
const revisedDoc = make('privacy_service_addendum','Fictional Revised Reference','public','2.2');
const draftDoc = make('safeguarding_policy','Fictional Unpublished Reference','public','2.1',false);
const catalogue = [publicDoc,parentDoc,revisedDoc,draftDoc];
const canaries = ['FICTIONAL-ACCOUNT-CANARY-42','FICTIONAL-NOTIFICATION-CANARY-25','FICTIONAL-APP-CHROME-33','FICTIONAL-ACCEPTANCE-CANARY-81'];
async function parsePdf(bytes) {
  const {getDocument} = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await getDocument({data:new Uint8Array(bytes)}).promise;
  try {
    const text = [], urls = [];
    const dimensions = [];
    for(let n=1;n<=pdf.numPages;n++) {
      const page = await pdf.getPage(n);
      dimensions.push(page.view);
      text.push((await page.getTextContent()).items.map(item=>item.str || '').join(' '));
      for(const a of await page.getAnnotations()) urls.push(a.url || a.unsafeUrl || '');
    }
    const meta = await pdf.getMetadata();
    return {text:normalize(text.join(' ')),urls,dimensions,metadata:JSON.stringify(meta.info)+String(meta.metadata?.getRaw()||'')};
  } finally {await pdf.destroy();}
}
(async()=>{
  const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5283','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
  let browser;
  try {
    let ready=false;
    for(let i=0;i<100;i++){try{await fetch(BASE);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
    if(!ready)throw new Error('Fixture server did not start');
    browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
    for(const role of ['student','parent']) {
      const profile={id:randomUUID(),full_name:canaries[0],email:'fictional-'+role+'@example.invalid',role,onboarding_complete:true,is_active:true};
      const authUser={id:profile.id,email:profile.email,user_metadata:{full_name:profile.full_name},role:'authenticated',aud:'authenticated'};
      const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:profile.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
      const ctx=await browser.newContext({viewport:{width:role==='parent'?390:1440,height:900}});
      const page=await ctx.newPage();
      const legalWrites=[];
      await ctx.addInitScript(s=>localStorage.setItem('sb-smartbridge-test-auth-token',JSON.stringify(s)),session);
      await ctx.route('**/*',r=>['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
      await ctx.route('https://'+fixtureHost+'/**',async route=>{
        const req=route.request(),url=new URL(req.url());let status=200,data=[];
        const one=req.headers().accept?.includes('vnd.pgrst.object');
        if(url.pathname==='/auth/v1/user')data=authUser;
        if(url.pathname==='/auth/v1/token')data=session;
        if(url.pathname==='/rest/v1/users')data=one?profile:[profile];
        if(url.pathname==='/rest/v1/upcoming_legal_reference_release')data={ready:true};
        if(url.pathname==='/rest/v1/upcoming_restricted_references')data=[];
        if(url.pathname==='/rest/v1/legal_documents'){
          if(req.method()!=='GET'){legalWrites.push(req.method());status=405;data={message:'Fixture read only'};}
          else data=catalogue.filter(d=>d.is_published&&(d.audience==='public'||d.audience===role));
        }
        if(url.pathname.includes('accept_legal_document')){legalWrites.push('accept');status=405;data={message:'No acceptance in print fixture'};}
        await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
      });
      await page.goto(BASE+'/terms');
      const upcoming=page.getByRole('region',{name:'Upcoming legal references'});
      await upcoming.waitFor();
      assert.equal(await upcoming.getByRole('article').count(),4);
      assert.equal(await upcoming.getByRole('checkbox').count(),0);
      assert.equal(await upcoming.getByRole('button',{name:'Record my acceptance'}).count(),0);
      const hashes={"privacy_student-v2.2-upcoming.pdf":"91784fe38e4858a2513f6b4131ff96821091887d19c0ee814f093bebef7342f9","privacy_service_addendum-v2.2-upcoming.pdf":"41c6cd10d44bbeeabf586a16c5d9e65fff1d0d8a4b8891320bb7a54d5c3d3083","terms_service-v2.2-upcoming.pdf":"4769b58c56451041f190531a4807663433deceb91ea4b240eae64481c1238212","refund_policy-v2.2-upcoming.pdf":"c764a553e2c92915b5fef67c177c3937bb1184446fbd1ac94ffbd6cc7e00c42b"};
      for(const control of await upcoming.getByRole('button',{name:'Download upcoming reference'}).all()){
       const pending=page.waitForEvent('download'); await control.click(); const download=await pending;
       const filename=download.suggestedFilename();assert.ok(hashes[filename]);
       const bytes=require('node:fs').readFileSync(await download.path());
       assert.equal(createHash('sha256').update(bytes).digest('hex'),hashes[filename]);
       delete hashes[filename];
      }
      assert.deepEqual(hashes,{});assert.deepEqual(legalWrites,[]);
      const choice=page.getByLabel('Choose a document');
      await choice.waitFor();
      assert.equal(await choice.locator('option').filter({hasText:draftDoc.title}).count(),0);
      assert.equal(await choice.locator('option').filter({hasText:parentDoc.title}).count(),role==='parent'?1:0);
      await choice.selectOption(revisedDoc.id);
      await page.getByRole('heading',{name:revisedDoc.title,exact:true}).first().waitFor();
      assert.equal(await page.getByRole('button',{name:'Print / Save a copy'}).count(),0);
      assert.equal(await page.locator('.legal-print-sheet').count(),0);
      const selected=role==='parent'?parentDoc:publicDoc;
      await choice.selectOption(selected.id);
      const printButton=page.getByRole('button',{name:'Print / Save a copy'});
      await printButton.waitFor();
      const screenArticle=page.locator('section[aria-labelledby="selected-legal-title"] article');
      const expected=normalize(await screenArticle.innerText());
      assert.ok(expected.includes('Fictional section 50'));
      // Outside-document fictional canaries in the regular root and an unrelated portal.
      await page.evaluate(values=>{
        const screen=document.querySelector('main');
        for(const [i,value] of values.entries()){
          const el=document.createElement(i===1?'a':'p');el.textContent=value;
          if(i===1)el.href='https://example.invalid/'+value;
          (i===2?document.body:screen).appendChild(el);
        }
        window.__printInvocations=0;
        window.print=()=>{window.__printInvocations++;};
      },canaries);
      await printButton.click();
      assert.equal(await page.evaluate(()=>window.__printInvocations),1);
      assert.deepEqual(legalWrites,[]);
      const sheet=page.locator('.legal-print-sheet');
      assert.equal(await sheet.isVisible(),false);
      await page.emulateMedia({media:'print'});
      assert.equal(await sheet.isVisible(),true);
      assert.equal(await page.locator('#root').isVisible(),false);
      const bytes=await page.pdf({preferCSSPageSize:true,displayHeaderFooter:false,printBackground:true});
      const parsed=await parsePdf(bytes);
      assert.ok(parsed.dimensions.length>1,'Expected multi-page A4 reference');
      for(const [x1,y1,x2,y2] of parsed.dimensions){
        assert.ok(Math.abs(x2-x1-595.28)<3&&Math.abs(y2-y1-841.89)<3,'Expected A4 page dimensions');
      }
      // Entire normalized rendered text, including its version/date, must be present in order.
      assert.ok(parsed.text.includes(expected),'Print reference must contain the complete selected text');
      assert.ok(parsed.text.includes('Published text · Version 2.1'));
      assert.ok(parsed.text.includes('Effective 17 October 2026'));
      for(const c of canaries)assert.ok(![parsed.text,parsed.metadata,...parsed.urls,Buffer.from(bytes).toString('latin1')].some(s=>s.includes(c)),'Unrelated fictional content must be absent');
      assert.ok(!parsed.text.includes('Record my acceptance'));
      assert.ok(!parsed.text.includes(role==='parent'?publicDoc.title:parentDoc.title));
      assert.deepEqual(legalWrites,[]);
      await ctx.close();
      console.log('PASS: '+role+' selected published reference, full A4 text, no unrelated content or acceptance writes');
    }
  }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
