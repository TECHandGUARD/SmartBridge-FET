const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5277';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5277','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 for(const width of [320,390])for(const role of ['student','parent','sace_tutor','admin','school_counselor','staff']){
 const staff=role==='staff',person={id:randomUUID(),email:role+'@example.invalid',full_name:'Synthetic '+role,role:staff?'student':role,is_active:true,is_verified:true,is_super_admin:role==='admin',onboarding_complete:true};
 const au={id:person.id,email:person.email,user_metadata:{full_name:person.full_name,learner_study_profile:{grade:'Grade 11',subjects:['math']}},aud:'authenticated',role:'authenticated'};
 const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:au};
 const ctx=await browser.newContext({viewport:{width,height:900}}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/user')data=au;if(url.pathname==='/auth/v1/token')data=session;
 if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
 if(url.pathname==='/rest/v1/tutor_profiles'){const profile={id:randomUUID(),user_id:person.id,full_name:person.full_name,is_verified:true,is_active:true,subjects:['Mathematics'],bio:'Synthetic tutor',hourly_rate:100};data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];}
 if(url.pathname.endsWith('/rpc/admin_assurance_status'))data={required:false,verified:false};
 if(url.pathname.endsWith('/rpc/get_staff_access'))data=staff?{enabled:true,permissions:['resource_review']}:null;
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();
 const destination={student:'student-dashboard',parent:'parent-dashboard',sace_tutor:'tutor-dashboard',admin:'admin',school_counselor:'counselor',staff:'staff'}[role];await page.waitForURL('**/'+destination);
 const nav=page.getByRole('navigation',{name:'Main navigation',exact:true}).filter({visible:true});await nav.waitFor();assert.equal(await nav.getByRole('link',{name:'Dashboard',exact:true}).getAttribute('href'),'/'+destination);
 const matches={student:[['Learning Hub','Learning'],['Practice & Assessments','Practice'],['Tutors','Tutors']],parent:[['Tutors','Tutors'],['Career Opportunities','Careers'],['Communication','Connect']],sace_tutor:[['Practice & Assessments','Assessments'],['Learning Hub','Learning'],['Communication','Connect']],admin:[['Learning Hub','Learning'],['Counselor','Counselor'],['Communication','Connect']],school_counselor:[['Learning Hub','Learning']],staff:[['Learning Hub','Learning']]}[role];
 for(const [name,visible] of matches){const accessible=width<1024&&!name.toLowerCase().includes(visible.toLowerCase())?visible+' — '+name:name;const link=nav.getByRole('link',{name:accessible,exact:true});assert.equal(await link.innerText(),visible);assert.equal(await link.getAttribute('aria-label'),accessible);}
 const metrics=await nav.locator('a').evaluateAll(links=>links.map(l=>({min:l.getBoundingClientRect().height,clip:l.scrollWidth>l.clientWidth+1,textClip:l.querySelector('span').scrollWidth>l.querySelector('span').clientWidth+1})));assert.ok(metrics.every(m=>m.min>=44&&!m.clip&&!m.textClip),JSON.stringify(metrics));if(!(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))){console.error('OVERFLOW',role,width,await page.evaluate(()=>({root:document.documentElement.scrollWidth,items:[...document.querySelectorAll('*')].map(e=>({tag:e.tagName,right:e.getBoundingClientRect().right,w:e.getBoundingClientRect().width,sw:e.scrollWidth,cw:e.clientWidth,text:e.textContent.slice(0,65),class:String(e.className).slice(0,100)})).filter(r=>r.right>innerWidth+.1||r.sw>r.cw+1).slice(0,25)})));throw Error('Dashboard overflow');}
 await nav.screenshot({path:'/tmp/smartbridge-nav-'+role+'-'+width+'.png'});
 if(role==='sace_tutor'){await nav.getByRole('link',{name:'Practice & Assessments',exact:true}).click();await page.getByText('Create, assign and review assessments in your teaching workspace.',{exact:true}).waitFor();}
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',width,role,'short visible labels, accessible full names, correct role paths, 44px targets and no clipping');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
