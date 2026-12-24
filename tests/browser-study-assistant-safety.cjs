const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5269','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5269/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
 const user={id:randomUUID(),role:'student',email:'learner-current@example.invalid',full_name:'Fixture Learner',onboarding_complete:true,is_active:true,trial_started_at:new Date().toISOString()};
 const authUser={...user,user_metadata:{learner_study_profile:{grade:'Grade 10',subjects:['math','phsc']},full_name:user.full_name},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
 const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(18000);
 const errors=[],providerCalls=[],writes=[];page.on('pageerror',e=>errors.push(e.message));

 const legacy={id:randomUUID(),student_id:user.id,subject:'Mathematics',topic_id:'math_algebra',completed:true};
 const otherGrade={id:randomUUID(),student_id:user.id,subject:'Mathematics',topic_id:'atp1-g11-math-t1-simplify-exponents-and-surds',completed:true};
 let rows=[legacy,otherGrade],outage=true,loseSave=true,loseDelete=true,requestCount=0;const activity=[];
 await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await context.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),args=req.postData()?req.postDataJSON():{};let data=[],status=200;
 if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
 if(url.pathname==='/rest/v1/activity_log'&&req.method()==='POST')activity.push(args);
 if(url.pathname==='/functions/v1/invoke-llm'){providerCalls.push(args);if(providerCalls.length===1){status=503;data={error:'Synthetic provider outage'};}else data={response:'A synthetic educational explanation',source_mode:'documents_and_web',web_search:'completed',sources:[{title:'Document A',page:12,source_type:'document'},{title:'Unsafe source',source_type:'web',url:'https://name@example.invalid/'},{title:'Public source',source_type:'web',url:'https://www.education.gov.za/'}]};}
 else if(url.pathname.startsWith('/functions/'))providerCalls.push(url.pathname);
 if(url.pathname==='/rest/v1/resources'||url.pathname==='/rest/v1/ai_config')writes.push(url.pathname);
 await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:5269/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');await page.goto('http://127.0.0.1:5269/student-dashboard?section=ai');
 const area=page.getByRole('region',{name:'AI Study Assistant'}),question=area.getByRole('textbox',{name:'General educational question'}),send=area.getByRole('button',{name:'Send'}),allow=area.getByRole('checkbox');
 await area.getByText('External AI and source notice.').waitFor();assert.deepEqual(providerCalls,[]);assert.equal(await area.getByRole('combobox',{name:'AI study grade'}).inputValue(),'Grade 10');assert.equal(await area.getByRole('combobox',{name:'AI study subject'}).inputValue(),'Mathematics');
 await question.fill('My email is fixture@example.invalid');assert.ok(await send.isDisabled());await allow.check();await send.click();await area.getByRole('alert').waitFor();assert.deepEqual(providerCalls,[]);
 await question.fill('Explain factorisation of quadratics');await send.click();await area.getByRole('alert').getByText(/Your question is kept/).waitFor();assert.equal(await question.inputValue(),'Explain factorisation of quadratics');assert.equal(providerCalls.length,1);
 const expected={prompt:'Explain factorisation of quadratics',question:'Explain factorisation of quadratics',history:[],task:'study-assistant',subject:'Mathematics',grade:'Grade 10'};assert.deepEqual(providerCalls[0],expected);
 await send.click();await area.getByText('A synthetic educational explanation',{exact:true}).waitFor();assert.deepEqual(providerCalls[1],expected);assert.equal(await question.inputValue(),'');
 await area.getByText('Sources and answer basis',{exact:true}).click();await area.getByText('Document A, page 12').waitFor();assert.equal(await area.getByRole('link',{name:/Unsafe source/}).count(),0);assert.equal(await area.getByRole('link',{name:/Public source/}).getAttribute('href'),'https://www.education.gov.za/');
 await area.getByRole('button',{name:'New chat'}).click();assert.ok(!(await allow.isChecked()));assert.equal(await area.getByText('A synthetic educational explanation',{exact:true}).count(),0);assert.equal(activity.filter(a=>JSON.stringify(a).includes('factorisation')).length,0);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await context.close();console.log('PASS',width,'explicit external provider notice, obvious private input denial, minimal scoped body, manual retry, safe source metadata and reset');

 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
