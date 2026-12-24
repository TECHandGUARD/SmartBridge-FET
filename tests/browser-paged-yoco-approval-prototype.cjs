// Isolated browser fixture. All requests intercepted; no real users or payment actions.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const app='http://127.0.0.1:5398',api='https://smartbridge-test.supabase.co';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5398','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',VITE_SUPABASE_ANON_KEY:''},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(app+'/login');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900}}),person={id:uid(1),email:'admin-fixture@example.invalid',full_name:'Admin Fixture',role:'admin',is_active:true,is_super_admin:true,onboarding_complete:true},user={id:person.id,email:person.email,user_metadata:{},aud:'authenticated',role:'authenticated'},session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,token_type:'bearer',expires_in:3600,user};
  const rows=Array.from({length:187},(_,i)=>({id:uid(100+i),booking_id:uid(1000+i),booking_reference:'SYNTHETIC-'+String(i+1).padStart(3,'0'),request_kind:i%2?'refund':'payout',amount_cents:10000,reason:'Synthetic fixture reasoning '+(i+1),status:i<62?'pending':'approved',requested_at:i<62?'2026-12-20T08:00:00Z':'2026-12-21T08:00:00Z',source_review_required:i===0}));
  let verified=false,invalid=false,delayed=false,releaseDelay=null,delayedStarted=false;const errors=[],decisions=[],pageCalls=[],prohibited=[];
  await ctx.routeWebSocket('**/realtime/**',ws=>ws.close());await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
  await ctx.route(api+'/**',async route=>{const req=route.request(),url=new URL(req.url()),path=url.pathname;let status=200,data=[],headers={};
   if(path==='/auth/v1/user')data=user;if(path==='/auth/v1/token')data=session;if(path==='/rest/v1/users'){data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];if(req.method()==='HEAD')headers={'content-range':'0-0/1','access-control-expose-headers':'content-range'};}
   if(path.endsWith('/rpc/admin_assurance_status'))data={required:false,verified};if(path.endsWith('/rpc/get_staff_access'))data=null;
   if(path.endsWith('/rpc/yoco_admin_money_pending_count'))data=rows.filter(r=>r.status==='pending').length;
   if(path.endsWith('/rpc/yoco_admin_money_queue')){if(!verified){status=403;data={message:'Fixture verified session required'};}else data={pending_count:rows.filter(r=>r.status==='pending').length,requests:rows.filter(r=>r.status==='approved').slice(-100)};}
   if(path.endsWith('/rpc/yoco_admin_money_page_v1')){
    const p=req.postDataJSON();pageCalls.push(p);assert.equal(p.p_limit,25);assert.ok(['pending','approved_unsettled'].includes(p.p_view));assert.equal(p.p_after_at===null,p.p_after_id===null);
    if(!verified){status=403;data={message:'Fixture verified session required'};}
    else{
     const filter=rows.filter(r=>r.status===(p.p_view==='pending'?'pending':'approved')).filter(r=>p.p_after_at===null||r.requested_at>p.p_after_at||(r.requested_at===p.p_after_at&&r.id>p.p_after_id));
     data={view:p.p_view,requests:filter.slice(0,25),pending_count:rows.filter(r=>r.status==='pending').length,has_more:filter.length>25};
     if(invalid&&data.requests.length>1)data.requests=[data.requests[0],data.requests[0]];
     if(delayed){delayedStarted=true;delayed=false;await new Promise(res=>{releaseDelay=res;});}
    }
   }
   if(path.endsWith('/rpc/decide_yoco_money_request')){const d=req.postDataJSON();const row=rows.find(r=>r.id===d.request_key);assert.ok(verified&&row&&row.status==='pending'&&!row.source_review_required);assert.equal(d.decision,'approved');assert.equal(d.decision_reason,'Synthetic decision reason');decisions.push(d);row.status='approved';data={request_id:row.id,status:'approved',money_sent:false};}
   if(path.includes('/functions/v1/create-checkout')||path.includes('/rpc/record_tutor_payout')||path.includes('/functions/v1/send-email')||path.includes('/functions/v1/dispatch-notifications'))prohibited.push(path);
   await route.fulfill({status,headers,contentType:'application/json',body:req.method()==='HEAD'?'':JSON.stringify(data)}).catch(()=>{});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/admin');
  const panel=page.getByRole('region',{name:'Yoco financial request review'});await panel.getByText(/Protected requests unavailable/).waitFor();await panel.getByText('62 awaiting decision',{exact:true}).waitFor();assert.equal(await panel.locator('article').count(),0);
  verified=true;delayed=true;delayedStarted=false;await panel.getByRole('button',{name:'Refresh requests'}).click();for(let i=0;i<100&&!delayedStarted;i++)await new Promise(r=>setTimeout(r,30));assert.ok(delayedStarted);await panel.getByText('62 awaiting decision',{exact:true}).waitFor();assert.equal(await panel.locator('article').count(),0,'Aggregate alert cannot authorize page details');releaseDelay();await panel.getByText('Booking SYNTHETIC-025',{exact:true}).waitFor();assert.equal(await panel.locator('article').count(),25);
  const first=panel.locator('article').first();await first.getByText('Linked payment evidence needs manual review. Decision unavailable.').waitFor();assert.equal(await first.getByRole('button',{name:'Review request'}).count(),0);
  const seen=new Set();for(let i=0;i<3;i++){await panel.locator('article').last().waitFor();const labels=await panel.locator('article > p').filter({hasText:/Booking SYNTHETIC-/}).allTextContents();assert.equal(labels.length,i===2?12:25);for(const label of labels){assert.ok(!seen.has(label));seen.add(label);}if(i<2){await panel.getByRole('button',{name:'Next page'}).click();await panel.getByText('Booking SYNTHETIC-'+String((i+1)*25+1).padStart(3,'0'),{exact:true}).waitFor();}}
  assert.equal(seen.size,62);assert.ok(await panel.getByRole('button',{name:'Next page'}).isDisabled());
  await panel.getByRole('button',{name:'Previous page'}).click();await panel.getByText('Booking SYNTHETIC-026',{exact:true}).waitFor();await panel.getByRole('button',{name:'Next page'}).click();await panel.getByText('Booking SYNTHETIC-051',{exact:true}).waitFor();
  const finalRow=panel.locator('article').last();await finalRow.getByRole('button',{name:'Review request'}).click();await finalRow.getByLabel('Decision reason').fill('Synthetic decision reason');await finalRow.getByRole('button',{name:'Approve request'}).click();await panel.getByText('Approved for a separate verified financial process. No money moved.',{exact:true}).waitFor();await panel.getByText('61 awaiting decision',{exact:true}).waitFor();assert.equal(decisions.length,1);assert.equal(decisions[0].request_key,uid(161));
  await panel.getByRole('button',{name:'Approved, not settled'}).click();await panel.getByText('Booking SYNTHETIC-062',{exact:true}).waitFor();assert.equal(await panel.getByRole('button',{name:'Review request'}).count(),0);
  invalid=true;await panel.getByRole('button',{name:'Refresh requests'}).click();await panel.getByText(/Protected requests unavailable/).waitFor();assert.equal(await panel.locator('article').count(),0);
  invalid=false;await panel.getByRole('button',{name:'Pending decisions'}).click();await panel.getByText('Booking SYNTHETIC-001',{exact:true}).waitFor();
  delayed=true;delayedStarted=false;await panel.getByRole('button',{name:'Refresh requests'}).click();for(let i=0;i<100&&!delayedStarted;i++)await new Promise(r=>setTimeout(r,30));assert.ok(delayedStarted);
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});assert.equal(await panel.locator('article').count(),0);
  releaseDelay();await page.waitForTimeout(250);assert.equal(await panel.locator('article').count(),0,'Late response must not restore protected rows');
  verified=false;await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));});await panel.getByText(/Protected requests unavailable/).waitFor();assert.equal(await panel.locator('article').count(),0);
  verified=true;await panel.getByRole('button',{name:'Refresh requests'}).click();await panel.getByText('Booking SYNTHETIC-001',{exact:true}).waitFor();
  const storageKey=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')));assert.ok(storageKey);
  verified=false;await page.evaluate(({key,session})=>{const channel=new BroadcastChannel(key);channel.postMessage({event:'TOKEN_REFRESHED',session});setTimeout(()=>channel.close(),100);},{key:storageKey,session});await panel.getByText(/Protected requests unavailable/).waitFor();assert.equal(await panel.locator('article').count(),0);
  assert.ok(pageCalls.some(p=>p.p_after_id===uid(124)));assert.ok(pageCalls.some(p=>p.p_after_id===uid(149)));assert.deepEqual(prohibited,[]);assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Dashboard must fit viewport');await ctx.close();console.log('PASS',width,'62 stable pending, prior/next, flagged mismatch, separate approvals, exact no-money decision, denial/duplicate/hidden late response/auth refresh, no provider calls');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
