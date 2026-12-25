// Isolated UI sanity check, no real credentials, traffic or provider rate-limit changes.
const { chromium }=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:5285';
const fixtureHost='smartbridge-test.supabase.co';
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5285','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://'+fixtureHost,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});
 let browser;
 try{
  let ready=false;
  for(let i=0;i<100;i++){try{await fetch(base);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
  assert.ok(ready);
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
  for(const width of [390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900}});
   let passwordAttempts=0, oauthAttempts=0;
   await ctx.route('**/*',r=>['127.0.0.1',fixtureHost].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
   await ctx.route('https://'+fixtureHost+'/**',async r=>{
    const url=new URL(r.request().url());
    if(url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
     passwordAttempts++;
     return r.fulfill({status:429,contentType:'application/json',body:JSON.stringify({code:'over_request_rate_limit',msg:'Fictional busy response'})});
    }
    if(url.pathname==='/auth/v1/authorize')oauthAttempts++;
    return r.fulfill({status:200,contentType:'application/json',body:'[]'});
   });
   const page=await ctx.newPage();
   await page.goto(base+'/login');
   await page.getByPlaceholder('Email address').fill('learner-fixture@example.invalid');
   await page.getByPlaceholder('Password',{exact:true}).fill('fictional-not-a-real-password');
   await page.getByRole('button',{name:'Sign In',exact:true}).click();
   const status=page.getByRole('status').filter({hasText:'Sign-in is busy right now'});
   await status.waitFor();
   assert.ok(await status.getByRole('link',{name:'Contact support'}).isVisible());
   assert.ok(await page.getByRole('button',{name:'Please wait before trying again'}).isDisabled());
   assert.ok(await page.getByRole('button',{name:'Sign in with Google'}).isDisabled());
   assert.equal(passwordAttempts,1);
   assert.equal(oauthAttempts,0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await ctx.close();
   console.log('PASS fictional login busy guidance after auth loading at '+width+'px');
  }
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
