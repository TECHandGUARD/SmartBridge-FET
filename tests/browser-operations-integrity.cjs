const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5258','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5258/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'admin',email:'admin-fixture@example.invalid',full_name:'Fixture Admin',onboarding_complete:true,is_active:true,is_super_admin:true};
 const authUser={...user,user_metadata:{full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],providerCalls=[],inserts=[];page.on('pageerror',e=>errors.push(e.message));

 let enabled=true,ready=false,outage=false,changed=0;const operations=[];
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname.endsWith('/rpc/yoco_admin_money_pending_count'))data=0;
 if(url.pathname.endsWith('/functions/v1/operations-status')){
  operations.push(args);
  if(args.action==='set-job'){assert.equal(args.job_key,'study');assert.equal(args.enabled,false);enabled=false;changed++;status=503;data={message:'Synthetic commit then response lost'};}
  else if(outage){status=503;data={message:'Synthetic outage'};}
  else data={monitoring_configured:true,scheduler_ready:ready,recent_errors:null,jobs:[{key:'study',enabled,status:'success',last_finished:'2026-12-24T01:00:00Z'}],events:null};
 }else if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5258/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');await page.goto('http://127.0.0.1:5258/admin?section=operations');
 const panel=page.getByRole('region',{name:'Platform operations'});await panel.getByText('Recorded failures in the last day: Not verified.',{exact:false}).waitFor();
 assert.equal(changed,0);page.on('dialog',d=>d.accept());await panel.getByRole('button',{name:'Disable',exact:true}).click();await panel.getByText('Current setting matches; the individual response could not be verified.',{exact:false}).waitFor();assert.equal(changed,1);assert.equal(await panel.getByRole('button',{name:'Enable',exact:true}).isDisabled(),true);
 outage=true;await panel.getByRole('button',{name:'Refresh',exact:true}).click();await panel.getByText('Operations status unavailable.',{exact:false}).waitFor();assert.equal(await panel.getByRole('button',{name:'Enable',exact:true}).count(),0);
 outage=false;ready=true;await panel.getByRole('button',{name:'Refresh',exact:true}).click();await panel.getByRole('button',{name:'Enable',exact:true}).waitFor();assert.equal(await panel.getByRole('button',{name:'Enable',exact:true}).isDisabled(),false);
 assert.equal(changed,1);assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await context.close();console.log('PASS',width,'operations status unavailable not zero, explicit change and observed lost receipt, readiness guard, no real scheduler');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
