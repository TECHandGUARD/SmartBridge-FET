const {openTutorMenu}=require('./tutor-menu-helper.cjs');
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5211','--strictPort'],{env:{...process.env,VITE_SUPABASE_URL:'https://smartbridge-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test'},stdio:'ignore'});let browser;
 try{
  for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:5211');break;}catch{await new Promise(r=>setTimeout(r,100));}}
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  for(const width of [320,390,1440]){
   const context=await browser.newContext({viewport:{width,height:900}}),errors=[];
   const person={id:'00000000-0000-4000-8000-000000000101',email:'tutor@example.invalid',full_name:'Tutor Fixture',role:'tutor',is_active:true,onboarding_complete:true};
   const user={id:person.id,email:person.email,user_metadata:{full_name:person.full_name},aud:'authenticated',role:'authenticated'};
   const session={access_token:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:user.id,exp:4102444800,role:'authenticated'})).toString('base64url')+'.test',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user};
   const tutor={id:'profile-fixture',user_id:person.id,user_email:person.email,full_name:person.full_name,hourly_rate:100,subjects:['Mathematics'],grades:['Grade 12'],is_verified:true,is_active:true,metadata:{}};
   const learnerA='00000000-0000-4000-8000-000000000201',learnerB='00000000-0000-4000-8000-000000000202';
   const base={tutor_id:person.id,student_id:learnerA,student_name:'Learner Fixture Alpha',subject:'Mathematics',date:'2026-12-23',status:'completed',payment_mode:'live',payment_status:'paid',amount:'100.10',amount_paid:'100.10',platform_fee:'20.20',tutor_net:'79.90',payout_status:'pending',sponsorship_allocation_id:null,currency:'ZAR',student_email:'DO-NOT-READ@example.invalid',bank_account:'PRIVATE-BANK',metadata:{private_notes:'PRIVATE-NOTES'}};
   const row=(i,attrs={})=>({...base,id:'00000000-0000-4000-8000-00000000030'+i,booking_reference:'FIX-'+i,...attrs});
   const rows=[row(1),row(2,{amount:'50.01',amount_paid:'50.01',platform_fee:'10.01',tutor_net:'40.00',payout_status:'paid',date:'2026-12-22'}),row(3,{payment_mode:'test',payment_status:'test_paid',amount_paid:'9000.00',tutor_net:'9000.00'}),row(4,{payment_status:'sponsored',sponsorship_allocation_id:'sponsor-fixture',amount_paid:'8000.00',tutor_net:'8000.00',student_id:learnerB,student_name:'Learner Fixture Beta',subject:'Physical Sciences',status:'confirmed'}),row(5,{status:'cancelled',amount_paid:'7000.00',tutor_net:'7000.00',student_id:'not-in-roster',student_name:'Cancelled Learner'}),row(6,{student_id:null,student_name:'Unlinked Fixture',payment_status:'pending',payout_status:'not_due'})];
   const financeFields='id,tutor_id,booking_reference,subject,date,status,payment_status,payment_mode,amount,amount_paid,platform_fee,tutor_net,payout_status,sponsorship_allocation_id,currency';
   const rosterFields='id,tutor_id,student_id,student_name,subject,date,status';
   let mode='good',writes=[],financeReads=0,rosterReads=0;
   await context.route('**/*',r=>['127.0.0.1','smartbridge-test.supabase.co'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
   await context.route('https://smartbridge-test.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url());let data=[],status=200;
    if(url.pathname==='/auth/v1/user')data=user;
    if(url.pathname==='/auth/v1/token')data=session;
    if(url.pathname==='/rest/v1/users')data=req.headers().accept?.includes('vnd.pgrst.object')?person:[person];
    if(url.pathname==='/rest/v1/tutor_profiles')data=tutor;
    if(url.pathname==='/rest/v1/tutor_bookings'){
     const select=url.searchParams.get('select');
     if(select===financeFields||select===rosterFields){
      assert.equal(url.searchParams.get('tutor_id'),'eq.'+person.id);assert.equal(url.searchParams.get('limit'),'201');
      if(select===rosterFields){rosterReads++;assert.equal(url.searchParams.get('status'),'in.(confirmed,completed)');}else{financeReads++;}
      const candidate=select===rosterFields?rows.filter(b=>['confirmed','completed'].includes(b.status)):rows;
      data=candidate.map(b=>Object.fromEntries(select.split(',').map(k=>[k,b[k]])));
      if(mode==='foreign')data=[{...data[0],tutor_id:'foreign-owner'}];if(mode==='outage'){status=503;data={message:'Synthetic database unavailable'};}
     }
    }
    if(url.pathname==='/rest/v1/rpc/yoco_money_request_statuses'){const ids=req.postDataJSON().booking_keys;assert.deepEqual([...ids].sort(),[rows[0].id,rows[1].id].sort());data={};for(const id of ids)data[id]={can_request_refund:false,can_request_payout:id===rows[0].id,status:null,payout_amount_cents:7990};}
    if(url.pathname==='/rest/v1/rpc/request_yoco_money_movement'||url.pathname.includes('create-checkout')){writes.push(url.pathname);status=403;}
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:5211/login');
   await page.getByPlaceholder('Email address').fill(person.email);await page.getByPlaceholder('Password',{exact:true}).fill('TestPassword123');await page.getByRole('button',{name:'Sign In',exact:true}).click();await page.waitForURL('**/tutor-dashboard');
   await openTutorMenu(page);await page.getByRole('link',{name:'View Earnings',exact:true}).click();
   const fin=page.getByRole('region',{name:'Tutor earnings and payout requests'});await fin.getByText('Gross recorded receipts',{exact:true}).waitFor();
   const value=label=>fin.getByText(label,{exact:true}).locator('..').locator('dd').textContent();
   const expected=c=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(c/100);
   assert.equal(await value('Live paid completed sessions'),'2');assert.equal(await value('Gross recorded receipts'),expected(15011));assert.equal(await value('Stored tutor net for these sessions'),expected(11990));assert.equal(await value('Payout pending (stored net)'),expected(7990));assert.equal(await value('Transfer recorded (stored net)'),expected(4000));
   await fin.getByText('Test — no real earnings',{exact:true}).waitFor();await fin.getByText('Sponsored session — separate funding',{exact:true}).waitFor();await fin.getByText('Cancelled with receipt — refund review separate',{exact:true}).waitFor();assert.equal(await fin.getByText('Not included in completed live payout totals.',{exact:true}).count(),4);
   assert.equal(await fin.getByRole('button',{name:'Request payout',exact:true}).count(),1);assert.equal(await fin.getByRole('button',{name:'Request refund',exact:true}).count(),0);
   await fin.getByRole('button',{name:'Request payout',exact:true}).click();await fin.getByText('Submitting a request does not approve or transfer money.',{exact:false}).waitFor();await fin.getByRole('button',{name:'Cancel',exact:true}).click();
   for(const s of ['PRIVATE-BANK','PRIVATE-NOTES','DO-NOT-READ@example.invalid'])assert.equal(await fin.getByText(s).count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'finance overflow '+width);await fin.screenshot({path:'/tmp/smartbridge-tutor-finance-'+width+'.png'});
   mode='foreign';await fin.getByRole('button',{name:'Refresh booking amounts'}).click();await fin.getByRole('alert').filter({hasText:'No totals or payout eligibility are assumed'}).waitFor();assert.equal(await fin.getByText('Gross recorded receipts',{exact:true}).count(),0);
   mode='good';await fin.getByRole('button',{name:'Refresh booking amounts'}).click();await fin.getByText('Gross recorded receipts',{exact:true}).waitFor();
   await page.getByRole('link',{name:'← Tutor Hub'}).click();await openTutorMenu(page);await page.getByRole('link',{name:'My Students',exact:true}).click();
   const roster=page.getByRole('region',{name:'Booked learners'});await roster.getByText('2 linked learners in the latest 5 confirmed/completed booking records.',{exact:true}).waitFor();await roster.getByText('0 confirmed · 3 recorded completed',{exact:true}).waitFor();await roster.getByText('1 confirmed · 0 recorded completed',{exact:true}).waitFor();
   assert.equal(await roster.getByText('Cancelled Learner',{exact:true}).count(),0);assert.equal(await roster.getByText('Unlinked Fixture',{exact:true}).count(),0);
   await roster.getByRole('textbox',{name:'Find a booked learner'}).fill('Physical Sciences');await roster.getByText('Learner Fixture Beta',{exact:true}).waitFor();assert.equal(await roster.getByText('Learner Fixture Alpha',{exact:true}).count(),0);await roster.getByRole('textbox',{name:'Find a booked learner'}).clear();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'roster overflow '+width);await roster.screenshot({path:'/tmp/smartbridge-tutor-roster-'+width+'.png'});
   mode='outage';await roster.getByRole('button',{name:'Refresh booked learners'}).click();await roster.getByRole('alert').waitFor();assert.equal(await roster.getByText('Learner Fixture Beta',{exact:true}).count(),0);
   assert.ok(financeReads>=3&&rosterReads>=2);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await context.close();console.log('PASS',width,'own exact projection, separate test/sponsored/cancelled, cents, server eligibility only, roster grouping and privacy, wrong owner/outage fail closed, no real movement');
  }
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
