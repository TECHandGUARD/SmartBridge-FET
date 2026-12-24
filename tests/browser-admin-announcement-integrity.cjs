const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5245','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5245/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'admin',email:'admin-fixture@example.invalid',full_name:'Fixture Admin',onboarding_complete:true,is_active:true,is_super_admin:true};
 const authUser={...user,user_metadata:{full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],providerCalls=[],inserts=[];page.on('pageerror',e=>errors.push(e.message));
 let rows=[],loseInsert=true,staleToggle=true,loseDelete=true;
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname==='/rest/v1/platform_announcements'){
  const sel=url.searchParams.get('select');assert.ok(!sel?.includes('*')&&!sel?.includes('created_by_email'));
  const id=url.searchParams.get('id')?.slice(3);
  if(req.method()==='GET')data=id?(rows.find(r=>r.id===id)||null):rows;
  if(req.method()==='POST'){assert.equal(args.created_by,user.id);inserts.push(args);const row={...args,created_at:new Date().toISOString(),updated_at:'2026-12-24T01:00:00Z'};rows.push(row);data=row;if(loseInsert){loseInsert=false;status=503;data={message:'Committed response lost'};}}
  if(req.method()==='PATCH'){const row=rows.find(r=>r.id===id);assert.equal(url.searchParams.get('updated_at'),'eq.'+row.updated_at);if(staleToggle){staleToggle=false;data=null;}else{row.is_active=args.is_active;data={id:row.id,is_active:row.is_active};}}
  if(req.method()==='DELETE'){assert.ok(rows.some(r=>r.id===id));rows=rows.filter(r=>r.id!==id);data={id};if(loseDelete){loseDelete=false;status=503;data={message:'Deleted response lost'};}}
 }
 if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5245/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');await page.goto('http://127.0.0.1:5245/admin?section=announcements');
 await page.getByRole('button',{name:'New Announcement',exact:true}).click();await page.getByPlaceholder('e.g. Platform maintenance on Saturday').fill('Synthetic announcement');await page.getByPlaceholder('Full announcement text...').fill('Synthetic academic support update');await page.getByRole('button',{name:'Publish',exact:true}).click();await page.getByText('Announcement published.',{exact:true}).waitFor();assert.equal(inserts.length,1);assert.equal(rows.length,1);
 await page.getByRole('button',{name:'Deactivate announcement',exact:true}).click();await page.getByText('Announcement change not confirmed. Refresh before retrying.',{exact:true}).waitFor();assert.equal(rows[0].is_active,true);await page.getByRole('button',{name:'Deactivate announcement',exact:true}).click();await page.getByText('Announcement deactivated.',{exact:true}).waitFor();assert.equal(rows[0].is_active,false);
 page.on('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete announcement',exact:true}).click();await page.getByText('Announcement deleted.',{exact:true}).waitFor();assert.equal(rows.length,0);assert.deepEqual(errors,[]);assert.deepEqual(providerCalls,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await context.close();console.log('PASS',width,'narrow admin announcement reads, exact lost insert/delete ACK, zero-row toggle not success, no provider');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
