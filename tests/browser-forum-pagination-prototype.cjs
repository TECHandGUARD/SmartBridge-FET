// Standalone synthetic demonstration only; no hosted requests or production accounts.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const base='http://127.0.0.1:5295',fixture='https://smartbridge-test.supabase.co';
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5295','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:fixture,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;
try{for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await new Promise(r=>setTimeout(r,100));}}
browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
const user={id:randomUUID(),role:'student',email:'pagination-fixture@example.invalid',full_name:'Named Learner',onboarding_complete:true,is_active:true,is_verified:true};
const authUser={id:user.id,email:user.email,user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']}},aud:'authenticated',role:'authenticated'};
const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:authUser};
const sort_at='2026-12-23T00:00:00Z';
const posts=Array.from({length:112},(_,i)=>({id:randomUUID(),title:'Discussion '+(i+1),body:'Synthetic topic',category:'General',author_name:'tutor_owl',comment_count:0,is_pinned:false,sort_at,is_mine:false})),selected=posts[95];
const replies=Array.from({length:125},(_,i)=>({id:randomUUID(),author_name:'tutor_owl',body:'Synthetic reply '+(i+1),sort_at,is_mine:false}));selected.comment_count=replies.length;
const raw=[],errors=[],pages=[];
const ctx=await browser.newContext({viewport:{width:320,height:900}}),page=await ctx.newPage();page.setDefaultTimeout(25000);page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',r=>[base,fixture].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
await ctx.route(fixture+'/**',async r=>{const req=r.request(),url=new URL(req.url());let data=[];
if(url.pathname==='/auth/v1/user')data=authUser;if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?user:[user];
if(url.pathname.endsWith('/rpc/my_community_username_v1'))data={username:'learner_owl',can_change_after:'2027-01-24T00:00:00Z'};
if(url.pathname.endsWith('/rpc/get_staff_access'))data=null;
if(url.pathname.startsWith('/functions/')||['/rest/v1/forum_posts','/rest/v1/forum_comments'].includes(url.pathname)){raw.push(url.pathname);return r.abort();}
if(url.pathname.endsWith('/rpc/forum_page_v2')){const b=req.postDataJSON();pages.push(b);if(b.p_post)data=posts.filter(p=>p.id===b.p_post);else{const start=b.p_before_id?posts.findIndex(p=>p.id===b.p_before_id)+1:0;if(b.p_before_id){assert.equal(b.p_before_at,sort_at);assert.equal(b.p_before_pin,false);}data=posts.slice(start,start+b.p_limit);}}
if(url.pathname.endsWith('/rpc/forum_reply_page_v2')){const b=req.postDataJSON();if(b.p_post===selected.id){const start=b.p_before_id?replies.findIndex(x=>x.id===b.p_before_id)+1:0;if(b.p_before_id)assert.equal(b.p_before_at,sort_at);data=replies.slice(start,start+b.p_limit);}}
if(url.pathname.endsWith('/rpc/forum_reply_v2')){const b=req.postDataJSON();assert.equal(b.p_post,selected.id);const item={id:randomUUID(),author_name:'learner_owl',body:b.p_body,sort_at:'2026-12-24T00:00:00Z',is_mine:true};replies.unshift(item);selected.comment_count=replies.length;data={id:item.id,duplicate:false};}
await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});});
await page.goto(base+'/login');await page.getByPlaceholder('Email address').fill(user.email);await page.getByPlaceholder('Password',{exact:true}).fill('FixturePassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/student-dashboard');await page.goto(base+'/forum');
await page.getByRole('button',{name:'Discussion 50',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Discussion 51',exact:true}).count(),0);
await page.getByRole('button',{name:'Load older discussions'}).click();await page.getByRole('button',{name:'Discussion 96',exact:true}).click();
await page.getByRole('heading',{name:'Discussion 96',exact:true}).waitFor();
await page.getByText('Synthetic reply 50',{exact:true}).waitFor();assert.equal(await page.getByText('Synthetic reply 51',{exact:true}).count(),0);
await page.getByRole('button',{name:'Load older replies'}).click();await page.getByText('Synthetic reply 100',{exact:true}).waitFor();
await page.getByRole('button',{name:'Load older replies'}).click();await page.getByText('Synthetic reply 125',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Load older replies'}).count(),0);
await page.getByLabel('Your reply').fill('A new named contribution after paging.');await page.getByRole('button',{name:'Post reply'}).click();await page.getByText('A new named contribution after paging.',{exact:true}).waitFor();
await page.getByRole('heading',{name:'Discussion 96',exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(raw,[]);assert.deepEqual(errors,[]);assert.ok(pages.some(b=>b.p_post===selected.id));console.log('PASS: mobile pager 112 topics and 125+ replies, direct selected topic beyond page one, fresh contribution visible and no raw or provider requests.');
await ctx.close();
}finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
