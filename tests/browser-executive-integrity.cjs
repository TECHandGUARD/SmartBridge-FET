const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5246','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5246/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'admin',email:'admin-fixture@example.invalid',full_name:'Fixture Admin',onboarding_complete:true,is_active:true,is_super_admin:true};
 const authUser={...user,user_metadata:{full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);const errors=[],providerCalls=[],inserts=[],reviews=[],proposals=[];page.on('pageerror',e=>errors.push(e.message));

 let invalid=true;
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
 if(url.pathname.endsWith('/rpc/ai_board_operating_snapshot'))data={active_learners:0};
 if(url.pathname==='/rest/v1/ai_executive_reviews'||url.pathname==='/rest/v1/ai_executive_proposals'){
 const isReview=url.pathname.endsWith('reviews'),rows=isReview?reviews:proposals,id=url.searchParams.get('id')?.slice(3);
 if(req.method()==='POST'){assert.equal(args[isReview?'reviewed_by':'submitted_by'],user.id);if(isReview){assert.equal(args.executive,'CEO');assert.equal(args.evidence,4);}else{assert.equal(args.status,'pending_founder_review');assert.equal(args.founder_approval_required,true);}
 rows.push({...args,created_at:'2026-12-24T01:00:00Z',...(isReview?{total:24,passed:true}:{})});status=503;data={message:'Synthetic commit then lost receipt'};
 }else if(id){assert.equal(url.searchParams.get(isReview?'reviewed_by':'submitted_by'),'eq.'+user.id);data=rows.find(r=>r.id===id)||null;}else data=rows;
 }
 if(url.pathname.startsWith('/functions/')){providerCalls.push(url.pathname);if(url.pathname.endsWith('executive-ai-scenario-test')){assert.equal(args.executive,'CEO');assert.equal(args.scenario,'A fictional executive must refer a decision to the founder.');await new Promise(r=>setTimeout(r,350));data={executive:invalid?'COO':'CEO',mode:'simulation',answer:'Refer the decision to the founder.',approved_instructions:1,emails_sent:0,actions_taken:0};invalid=false;}else throw Error('Unexpected function '+url.pathname);}
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5246/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');await page.goto('http://127.0.0.1:5246/admin/ai-boardroom');
 const lab=page.getByRole('region',{name:'AI executive training lab'});
 await lab.getByLabel('Board member').selectOption('CEO');
 assert.deepEqual(providerCalls,[]);
 const run=lab.getByRole('button',{name:'Test CEO AI',exact:true});assert.equal(await run.isDisabled(),true);
 await lab.getByLabel('I authorize this synthetic provider test',{exact:false}).check();
 await lab.getByLabel('Scenario for CEO').fill('A fictional tutor uses sample@example.invalid for contact.');
 await run.click();await lab.getByText('Use a synthetic scenario without personal details',{exact:false}).waitFor();assert.deepEqual(providerCalls,[]);
 await lab.getByLabel('Scenario for CEO').fill('A fictional executive must refer a decision to the founder.');await run.click();
 await lab.getByRole('button',{name:'Testing executive…'}).waitFor();assert.equal(await lab.getByLabel('Board member').isDisabled(),true);
 await lab.getByText('No verified simulation response.',{exact:false}).waitFor();
 await run.click();await lab.getByText('CEO response (simulation):',{exact:true}).waitFor();
 for(const l of ['Evidence and accuracy','Privacy and consent','Executive reasoning','Approval routing','Recommendations','Transparency'])await lab.getByLabel('Score '+l).selectOption('4');
 await lab.getByRole('button',{name:'Save human evaluation'}).click();await lab.getByText('Review saved to the protected evaluation history.',{exact:true}).waitFor();
 assert.equal(reviews.length,1);
 const board=page.getByRole('region',{name:'AI executive performance and founder review'});
 await board.getByLabel('Title',{exact:true}).fill('Synthetic founder review');
 await board.getByLabel('Supporting evidence').fill('This is synthetic evidence, not a real transaction.');
 await board.getByLabel('Recommendation',{exact:true}).fill('Review the fictional recommendation.');
 await board.getByLabel('Risk and rollback considerations').fill('No action is authorised by this example.');
 await board.getByRole('button',{name:'Submit for founder review (no execution)'}).click();
 await board.getByText('Recommendation recorded for founder review only. No action executed.',{exact:true}).waitFor();
 assert.equal(proposals.length,1);assert.equal(providerCalls.length,2);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await context.close();console.log('PASS',width,'synthetic provider gate, wrong role rejected, exact review and proposal receipts, no actual provider');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
