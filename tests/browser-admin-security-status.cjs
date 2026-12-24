const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5279';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5279','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'admin',email:'owner-fixture@example.invalid',full_name:'Synthetic Owner',onboarding_complete:true,is_active:true,is_super_admin:true};
 const authUser={...user,user_metadata:{},aud:'authenticated',role:'authenticated',factors:[{id:randomUUID(),factor_type:'totp',status:'verified',friendly_name:'Synthetic primary',created_at:'2026-12-23T10:00:00Z',updated_at:'2026-12-23T10:00:00Z'}]};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated',aal:'aal2',session_id:randomUUID(),amr:[{method:'totp',timestamp:1798060000}]})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 let verified=false,outage=false;const errors=[],mutations=[];
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status')){if(outage){status=503;data={message:'Synthetic protected status unavailable'};}else data={required:false,verified};}
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname.startsWith('/auth/v1/factors')||url.pathname.startsWith('/functions/')||['PATCH','DELETE','PUT'].includes(req.method()))mutations.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');await page.goto(base+'/admin/security');
 await page.getByText('Authenticator code accepted by Auth; protected-session verification not confirmed',{exact:true}).waitFor();await page.getByText('Setup only.',{exact:true}).waitFor();
 assert.ok(await page.getByRole('button',{name:'Start setup'}).isDisabled());
 verified=true;await page.getByRole('button',{name:'Refresh status'}).click();await page.getByText('SmartBridge protected session verified',{exact:true}).waitFor();await page.getByLabel('Device nickname').fill('Synthetic backup');assert.ok(await page.getByRole('button',{name:'Start setup'}).isEnabled());
 outage=true;await page.getByRole('button',{name:'Refresh status'}).click();await page.getByText('Protected-session verification unavailable',{exact:true}).waitFor();assert.ok(await page.getByRole('button',{name:'Start setup'}).isDisabled());assert.equal(await page.getByRole('button',{name:'Remove this device'}).count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,'Auth factor alone is not protected assurance, setup-only wording, verified status refresh, outage fails closed, no enrollment/secret/real code');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
