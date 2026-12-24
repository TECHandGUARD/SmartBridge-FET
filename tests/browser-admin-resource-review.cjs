const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5248','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5248/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'admin',email:'admin-fixture@example.invalid',full_name:'Fixture Admin',onboarding_complete:true,is_active:true,is_super_admin:true};
 const authUser={...user,user_metadata:{full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],providerCalls=[],inserts=[];page.on('pageerror',e=>errors.push(e.message));

 const id=randomUUID(),resource={id,title:'Synthetic pending resource',subject:'Mathematics',grade:'Grade 10',type:'Worksheet',file_url:'storage://tutor-resources/fixture.pdf',is_approved:false,is_rejected:false};
 let stale=true,lose=true,loaded=0;const selects=[],decisions=[],rawWrites=[];
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname.endsWith('/rpc/yoco_admin_money_pending_count'))data=0;
 const table=url.pathname.split('/').at(-1);
 if(['users','tutor_profiles','resources','subscriptions','tutor_bookings','activity_log'].includes(table)){const fields=url.searchParams.get('select');if(fields&&url.pathname!=='/rest/v1/users'||fields&&url.searchParams.has('order')){selects.push({table,fields});assert.ok(!fields.includes('*'));assert.doesNotMatch(fields,/billing_|date_of_birth|student_number|clearance_certificate|meeting_password|meeting_link|user_agent|ip_address/);}if(table==='resources'&&req.method()==='PATCH')rawWrites.push(args);}
 if(url.pathname.endsWith('/rpc/staff_resource_queue')){loaded++;if(loaded===2&&stale){resource.title='Synthetic updated resource';stale=false;}data=[resource];}
 if(url.pathname.endsWith('/rpc/staff_review_resource')){assert.equal(args.p_resource,id);decisions.push(args);resource.is_approved=args.p_approved;resource.is_rejected=!args.p_approved;if(lose){lose=false;status=503;data={message:'Synthetic action committed then lost receipt'};}else data=true;}
 if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5248/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');await page.goto('http://127.0.0.1:5248/admin?section=content');
 const panel=page.getByRole('region',{name:'Protected resource review'});
 await panel.getByText('Synthetic pending resource',{exact:true}).waitFor();page.on('dialog',d=>d.accept());
 await panel.getByRole('button',{name:'Approve',exact:true}).click();await panel.getByText('This resource changed.',{exact:false}).waitFor();assert.equal(decisions.length,0);
 await panel.getByText('Synthetic updated resource',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'Approve',exact:true}).click();await panel.getByText('Current decision matches, but the individual receipt was unavailable.',{exact:false}).waitFor();assert.equal(decisions.length,1);assert.equal(resource.is_approved,true);assert.equal(await panel.getByRole('button',{name:'Approve',exact:true}).isDisabled(),true);
 await panel.getByRole('button',{name:'Reject',exact:true}).click();await panel.getByText('Review recorded with the protected actor audit.',{exact:true}).waitFor();assert.equal(decisions.length,2);assert.equal(resource.is_rejected,true);
 for(const table of ['users','tutor_profiles','resources','subscriptions','tutor_bookings','activity_log'])assert.ok(selects.some(r=>r.table===table),table);
 assert.deepEqual(rawWrites,[]);assert.deepEqual(providerCalls,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await context.close();console.log('PASS',width,'narrow admin projections, current protected pending resource, stale review rejected, lost response verified state, atomic RPC, no provider');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
