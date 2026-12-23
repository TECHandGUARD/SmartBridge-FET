// Real in-app sign-in, booked lobby, server-authorized ring and media against
// the disposable Supabase CI project. No remote API, payment, production relay or accounts.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
const ok = result => {if(result.error)throw new Error('Disposable classroom request failed: '+result.error.message);return result.data;};

module.exports = async function verifyLocalClassroom({url,anonKey,admin,account}){
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Refuse hosted Supabase');
  const isolatedRelay=process.env.SMARTBRIDGE_ISOLATED_RELAY==='1';
  const relayEndpoint='https://relay.fixture.invalid/credentials';
  if(isolatedRelay){assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(new URL(url).port,'54321');}
  const student=await account('student'), tutor=await account('sace_tutor'), stranger=await account('student');
  await student.client.auth.updateUser({data:{learner_study_profile:{grade:'Grade 10',subjects:['math']}}}).then(ok);
  await stranger.client.auth.updateUser({data:{learner_study_profile:{grade:'Grade 10',subjects:['math']}}}).then(ok);
  ok(await admin.from('users').update({role:'sace_tutor',is_verified:true}).eq('id',tutor.id));
  const profile=ok(await admin.from('tutor_profiles').update({is_verified:true,is_active:true,subjects:['Mathematics'],hourly_rate:100,subject_rates:{Mathematics:0},bio:'Disposable classroom tutor',avatar_url:'https://example.invalid/tutor.png'}).eq('user_id',tutor.id).select('id').single());
  const start=Math.ceil((Date.now()+90000)/60000)*60000;
  const sast=new Date(start+7200000).toISOString();
  const created=ok(await student.client.rpc('create_booking',{profile_id:profile.id,chosen_subject:'Mathematics',chosen_date:sast.slice(0,10),chosen_time:sast.slice(11,16),hours:1,booking_message:'Disposable classroom integration',request_id:randomUUID()}));
  assert.equal(Number(created.amount),0,'Only free fixture booking');
  const id=created.id;
  ok(await tutor.client.from('tutor_bookings').update({status:'confirmed',session_link:'http://127.0.0.1:5192/live-classroom/'+id}).eq('id',id).select('id').single());
  assert.equal(ok(await student.client.rpc('can_join_live_classroom',{booking_key:id})),true);
  assert.equal(ok(await tutor.client.rpc('can_join_live_classroom',{booking_key:id})),true);
  assert.equal(ok(await stranger.client.rpc('can_join_live_classroom',{booking_key:id})),false);
  assert.equal(ok(await student.client.rpc('can_ring_scheduled_classroom',{booking_key:id})),false);
  const app='http://127.0.0.1:5192';
  const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('VITE_')));
  const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5192','--strictPort'],{stdio:'ignore',env:{...env,VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:anonKey,VITE_SUPABASE_ANON_KEY:'',VITE_CALL_RELAY_URL:isolatedRelay?relayEndpoint:'',VITE_PAYMENTS_API_ENABLED:'false'}});
  let browser,learnerBrowser,tutorBrowser;
  const relayRequests=new Set();
  try{
    let ready=false;
    for(let i=0;i<100;i++){try{await fetch(app+'/login');ready=true;break;}catch{await delay(200);}}
    assert.ok(ready,'Disposable Vite server did not start');
    browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-features=WebRtcHideLocalIpsWithMdns']});
    if(isolatedRelay){
      const endpoints=[process.env.SB_TEST_BROWSER_A,process.env.SB_TEST_BROWSER_B];
      for(const [index,host] of ['10.231.1.2','10.231.2.2'].entries()){const endpoint=new URL(endpoints[index]);assert.equal(endpoint.protocol,'ws:');assert.equal(endpoint.hostname,host);assert.equal(endpoint.port,'19221');}
      [learnerBrowser,tutorBrowser]=await Promise.all(endpoints.map(endpoint=>chromium.connect(endpoint)));
    }
    async function open(person,path,instance=browser,relayHost=null){
      const ctx=await instance.newContext({viewport:{width:390,height:844},permissions:['camera','microphone'],timezoneId:'Africa/Johannesburg',serviceWorkers:'block'});
      await ctx.route('**/*',async route=>{
        const request=route.request(),origin=new URL(request.url()).origin;
        if(isolatedRelay&&relayHost&&request.url()===relayEndpoint){
          const headers={'access-control-allow-origin':app,'access-control-allow-methods':'POST,OPTIONS','access-control-allow-headers':'authorization,content-type'};
          if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
          assert.equal(request.method(),'POST');assert.ok(request.headers().authorization?.startsWith('Bearer '));
          assert.deepEqual(request.postDataJSON(),{room_kind:'classroom',room_id:id});
          relayRequests.add(person.id);
          return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({iceServers:[{urls:['turn:'+relayHost+':3478?transport=udp'],username:process.env.SB_TEST_TURN_USER,credential:process.env.SB_TEST_TURN_PASSWORD}],expires_in:300})});
        }
        return origin===url||origin===app?route.continue():route.abort();
      });
      // Force the normal REST fallback rather than a public signaling service.
      await ctx.routeWebSocket('**/realtime/**',ws=>ws.close());
      await ctx.addInitScript(({relay})=>{
        window.fixtureTracks=[];window.fixturePeers=[];
        const Original=window.RTCPeerConnection;
        window.RTCPeerConnection=class extends Original{constructor(config){super(relay?config:{...config,iceServers:[]});window.fixturePeers.push(this)}setConfiguration(config){super.setConfiguration(relay?config:{...config,iceServers:[]})}};
        const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia=async options=>{const stream=await capture(options);window.fixtureTracks.push(...stream.getTracks());return stream;};
      },{relay:Boolean(relayHost)});
      const page=await ctx.newPage();page.setDefaultTimeout(25000);
      await page.goto(app+'/login');
      await page.getByPlaceholder('Email address').fill(person.email);
      await page.getByPlaceholder('Password',{exact:true}).fill(person.password);
      await page.getByRole('button',{name:'Sign In',exact:true}).click();
      await page.waitForURL('**/*-dashboard');
      await page.goto(app+path);
      return page;
    }
    const [learner,teacher,outsider]=await Promise.all([open(student,'/bookings',learnerBrowser||browser,isolatedRelay?'10.231.1.1':null),open(tutor,'/tutor-dashboard/bookings',tutorBrowser||browser,isolatedRelay?'10.231.2.1':null),open(stranger,'/live-classroom/'+id)]);
    await outsider.getByRole('alert').filter({hasText:'Access denied'}).waitFor();
    assert.equal(await outsider.evaluate(()=>window.fixtureTracks.length),0);
    assert.equal(await outsider.getByRole('button',{name:'Join classroom',exact:true}).isDisabled(),true);
    const participants=[learner,teacher];
    for(const page of participants){
      await page.getByRole('link',{name:'Join classroom',exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'Join classroom',exact:true}).getAttribute('href'),'/live-classroom/'+id);
      await page.getByRole('button',{name:'Classroom ring · off',exact:true}).click();
      await page.getByRole('button',{name:'Enable classroom ring',exact:true}).click();
    }
    assert.ok(Date.now()<start,'Participants must be armed before the real booking time');
    assert.equal(ok(await student.client.rpc('can_ring_scheduled_classroom',{booking_key:id})),false);
    await Promise.all(participants.map(page=>page.getByText('Your lesson is starting',{exact:true}).waitFor({timeout:180000})));
    assert.ok(Date.now()>=start,'Server-approved reminder did not arrive early');
    assert.equal(ok(await stranger.client.rpc('can_ring_scheduled_classroom',{booking_key:id})),false);
    for(const page of participants){
      assert.equal(await page.evaluate(()=>window.fixtureTracks.length),0,'Ring cannot capture media');
      await page.getByRole('link',{name:'Join classroom',exact:true}).click();
      await page.getByText('Ready to join your private classroom',{exact:true}).waitFor();
      await page.getByText('Your lesson is starting',{exact:true}).waitFor({state:'hidden',timeout:3000});
      assert.equal(await page.evaluate(()=>window.fixtureTracks.length),0,'Lobby cannot capture media');
      if(isolatedRelay){await page.getByText('Call settings · Data saver',{exact:true}).click();await page.getByLabel('Connection mode').selectOption('relay');}
    }
    await Promise.all(participants.map(page=>page.getByRole('region',{name:'Your classroom'}).getByRole('button',{name:'Join classroom',exact:true}).click()));
    for(const page of participants){
      await page.getByRole('status').filter({hasText:'Live — secure peer-to-peer connection'}).waitFor({timeout:45000});
      await page.waitForFunction(async()=>{const pc=window.fixturePeers.at(-1);if(!pc)return false;const stats=await pc.getStats();return [...stats.values()].some(s=>s.type==='inbound-rtp'&&s.kind==='video'&&s.bytesReceived>0)&&[...stats.values()].some(s=>s.type==='inbound-rtp'&&s.kind==='audio'&&s.bytesReceived>0);},{},{timeout:45000});
    }
    if(isolatedRelay){
      assert.equal(relayRequests.size,2,'Both actual clients requested local credentials');
      for(const page of participants){
        await page.waitForFunction(async()=>{const pc=window.fixturePeers.at(-1);if(!pc||pc.getConfiguration().iceTransportPolicy!=='relay')return false;const stats=await pc.getStats();const transport=[...stats.values()].find(s=>s.type==='transport'&&s.selectedCandidatePairId);const pair=transport&&stats.get(transport.selectedCandidatePairId);return !!pair&&stats.get(pair.localCandidateId)?.candidateType==='relay';},{},{timeout:30000});
        await page.getByText('Connection: encrypted relay',{exact:true}).waitFor();
      }
      console.log('PASS: actual app relay selection and two-way media over distinct unroutable browser namespaces using disposable coturn');
    }
    for(const page of participants){
      await page.getByRole('button',{name:'Leave',exact:true}).click();
      await page.waitForFunction(()=>window.fixtureTracks.length>0&&window.fixtureTracks.every(t=>t.readyState==='ended'));
    }
    console.log('PASS: real Supabase Auth, free confirmed booking, server-time ring, outsider denial and bidirectional Chromium media with actual REST signaling');
  }finally{await Promise.allSettled([browser,learnerBrowser,tutorBrowser].filter(Boolean).map(instance=>instance.close()));server.kill();}
};