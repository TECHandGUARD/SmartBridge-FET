const {openTutorMenu}=require('./tutor-menu-helper.cjs');
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const app='http://127.0.0.1:5271';
function visibleAnchor(id){
 const node=document.getElementById(id);
 if(!node||node!==document.activeElement||location.hash!=='#'+id)return false;
 const headers=[...document.querySelectorAll('header.fixed,header.sticky')].filter(h=>h.getClientRects().length);
 const tabs=[...document.querySelectorAll('nav.fixed[aria-label="Main navigation"]')].filter(n=>n.getClientRects().length);
 const top=Math.max(0,...headers.map(h=>h.getBoundingClientRect().bottom));
 const bottom=Math.min(innerHeight,...tabs.map(n=>n.getBoundingClientRect().top));
 const y=node.getBoundingClientRect().top;
 return y>=top&&y<bottom-32;
}
(async()=>{const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5271','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'},stdio:'ignore'});let browser;try{
 for(let i=0;i<100;i++){try{await fetch(app);break;}catch{await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 for(const width of [320,390,1440]){
 const person={id:randomUUID(),email:'tutor-fixture@example.invalid',full_name:'Tutor Fixture',role:'tutor',onboarding_complete:true,is_active:true,is_verified:true};const auth={id:person.id,email:person.email,user_metadata:{full_name:person.full_name},aud:'authenticated',role:'authenticated'},session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:person.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:auth};
 const fixed='2026-12-24T10:00:00Z',today='2026-12-24',tomorrow='2026-12-25';const template={tutor_id:person.id,student_name:'Booked Learner',student_email:'private-child@example.invalid',subject:'Mathematics',date:today,time:'12:00:00',start_time:'2026-12-24T10:00:00Z',end_time:'2026-12-24T10:30:00Z',duration_hours:.5,status:'confirmed',amount:0,payment_status:'paid',session_link:null,metadata:{private_note:'PRIVATE NOTE'},payment_reference:'PRIVATE PAYMENT'};
 const confirmed={...template,id:randomUUID()},pending={...template,id:randomUUID(),status:'pending',subject:'Physical Sciences',student_name:'Pending Learner'},external={...template,id:randomUUID(),subject:'History',session_link:'https://not-a-real-meeting.example.invalid'},later={...template,id:randomUUID(),subject:'Life Sciences',date:tomorrow,start_time:'2026-12-25T10:00:00Z',end_time:'2026-12-25T10:30:00Z'},past={...template,id:randomUUID(),date:'2026-12-22',status:'completed',student_name:'Completed Learner'};
 const rows=[confirmed,pending,external,later,past],monthFields='id,tutor_id,student_name,subject,date,time,duration_hours,status',nextFields=monthFields+',start_time,end_time,amount,payment_status,session_link';let mode='ready',reads=[],writes=[],active=0,maxActive=0;
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'America/Los_Angeles'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.addInitScript(fixed=>{const RealDate=Date,ms=RealDate.parse(fixed);class FakeDate extends RealDate{constructor(...a){super(...(a.length?a:[ms]));}static now(){return ms;}}window.Date=FakeDate;},fixed);
 await ctx.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
 await ctx.route('https://smartbridge-test.supabase.co/**',async route=>{const req=route.request(),url=new URL(req.url()),sel=url.searchParams.get('select');let data=[],status=200;
  if(url.pathname==='/auth/v1/token')data=session;if(url.pathname==='/auth/v1/user')data=auth;
  if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
  if(url.pathname==='/rest/v1/tutor_profiles')data={id:randomUUID(),user_id:person.id,full_name:person.full_name,is_verified:true,is_active:true,subjects:['Mathematics'],bio:'Synthetic profile',hourly_rate:100};
  if(url.pathname==='/rest/v1/tutor_bookings'){
   if(req.method()!=='GET'){writes.push(req.method());status=403;}
   else if(sel===monthFields||sel===nextFields){
    assert.equal(url.searchParams.get('tutor_id'),'eq.'+person.id);assert.equal(url.searchParams.get('limit'),sel===monthFields?'201':'51');if(sel===nextFields)assert.equal(url.searchParams.get('status'),'in.(pending,confirmed)');
    const dates=url.searchParams.getAll('date'),from=dates.find(s=>s.startsWith('gte.'))?.slice(4),to=dates.find(s=>s.startsWith('lt.'))?.slice(3);assert.ok(from&&to&&from<to);reads.push({sel,from,to});active++;maxActive=Math.max(active,maxActive===0?1:active);await new Promise(r=>setTimeout(r,100));active--;
    data=rows.filter(r=>r.date>=from&&r.date<to&&(sel===monthFields||['pending','confirmed'].includes(r.status))).map(r=>Object.fromEntries(sel.split(',').map(k=>[k,r[k]])));
    if(mode==='foreign'&&data.length)data=[{...data[0],tutor_id:'foreign-tutor'}];if(mode==='outage'){status=503;data={message:'Fixture unavailable'};}
   }
  }
  if(url.pathname.includes('/rpc/create_booking')||url.pathname.includes('/rpc/cancel_booking')||url.pathname.includes('/activity_log')&&req.method()!=='GET'){writes.push(url.pathname);status=403;}
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto(app+'/login');await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/tutor-dashboard');
 const upcoming=page.getByRole('region',{name:'Upcoming sessions'});await upcoming.getByText('Booked Learner',{exact:false}).first().waitFor();assert.equal(reads[0].from,today);assert.equal(await upcoming.getByRole('link',{name:'Join',exact:true}).count(),1);assert.equal(await upcoming.getByRole('link',{name:'Join',exact:true}).getAttribute('href'),'/live-classroom/'+confirmed.id);await upcoming.getByText('Meeting details are available through Booking Requests.').waitFor();await upcoming.getByText('Classroom opens',{exact:false}).waitFor();assert.equal(await upcoming.getByText('private-child@example.invalid').count(),0);
 const priorities=page.getByRole('region',{name:'Tutor work priorities'});await priorities.waitFor();assert.equal(await upcoming.count(),1);assert.ok(await upcoming.evaluate(node=>Boolean(node.compareDocumentPosition(document.querySelector('[aria-label="Tutor work priorities"]'))&Node.DOCUMENT_POSITION_FOLLOWING)));assert.ok((await upcoming.boundingBox()).y<(await priorities.boundingBox()).y);
 const jump=page.getByRole('link',{name:/Jump to workspace tasks/});await jump.press('Enter');await page.waitForFunction(visibleAnchor,'tutor-work-priorities');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const prior=reads.filter(x=>x.sel===nextFields).length;
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));});
 await page.waitForTimeout(180);assert.equal(reads.filter(x=>x.sel===nextFields).length,prior);
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});for(let i=0;i<6;i++){window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'));}});
 await page.waitForTimeout(300);assert.equal(reads.filter(x=>x.sel===nextFields).length,prior+1);assert.equal(maxActive,1);
 mode='foreign';await upcoming.getByRole('button',{name:'Refresh sessions'}).click();await upcoming.getByRole('alert').waitFor();assert.equal(await upcoming.getByRole('link',{name:'Join',exact:true}).count(),0);mode='ready';await upcoming.getByRole('button',{name:'Retry',exact:true}).click();await upcoming.getByRole('link',{name:'Join',exact:true}).waitFor();
 await openTutorMenu(page);await page.getByRole('link',{name:'Set Availability',exact:true}).click();const cal=page.getByRole('region',{name:'Booking calendar'});await cal.getByText('5 booking records in this month',{exact:false}).waitFor();assert.equal(reads.find(r=>r.sel===monthFields).from,'2026-12-01');
 const day=cal.getByRole('button',{name:/24 December 2026, 3 recorded bookings/});await day.waitFor();assert.equal(await day.getAttribute('aria-pressed'),'true');await cal.getByRole('button',{name:/22 December 2026, 1 recorded bookings/}).click();await cal.getByText('Completed Learner',{exact:false}).waitFor();
 const next=cal.getByRole('button',{name:'Next month'});await next.click();await cal.getByText('January 2027',{exact:true}).waitFor();await cal.getByText('0 booking records in this month',{exact:false}).waitFor();assert.equal(await cal.getByText('Completed Learner',{exact:false}).count(),0);
 await cal.getByRole('button',{name:'Today',exact:true}).click();await day.waitFor();assert.equal(await day.getAttribute('aria-pressed'),'true');assert.equal(await cal.getByRole('button',{name:/Confirm|Cancel booking/}).count(),0);assert.equal(await cal.getByRole('link',{name:'Open Booking Requests'}).getAttribute('href'),'/tutor-dashboard/bookings');assert.equal(await cal.getByText('private-child@example.invalid').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'calendar overflow '+width);await cal.screenshot({path:'/tmp/smartbridge-calendar-'+width+'.png'});
 mode='outage';await cal.getByRole('button',{name:'Refresh calendar'}).click();await cal.getByRole('alert').waitFor();assert.equal(await cal.getByText('Booked Learner').count(),0);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',width,'SAST calendar and upcoming exact UUID projections, only current funded internal room link, foreign/outage fail closed, month navigation, no direct booking updates or private email');
 }
 }finally{await browser?.close();server.kill('SIGTERM');}})().catch(e=>{console.error(e);process.exitCode=1;});
