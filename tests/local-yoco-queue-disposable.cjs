// Genuine local Supabase Auth/PostgREST only. No linked instance, real users, mail, payments or account destruction.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {randomUUID,createHmac}=require('node:crypto'),assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js'),execute=promisify(execFile);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'smartbridge-yoco-queue-native-')),fixtureId='sb-yq-'+randomUUID().replace(/-/g,'').slice(0,10),cli=process.env.SUPABASE_TEST_CLI||'supabase';
const clean=text=>String(text).replace(/[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g,'[redacted]').split('\n').filter(line=>!/key|secret|token|password/i.test(line)).slice(-25).join('\n');
const cmd=async args=>{console.log('LOCAL CLI:',args.slice(0,2).join(' '));try{return await execute(cli,[...args,'--workdir',root],{maxBuffer:20*1024*1024,timeout:600000});}catch(e){throw Error('Local CLI failed: '+clean(e.stderr||e.stdout||e.message));}};
const ok=r=>{if(r.error)throw Error('Local request failed: '+r.error.message);return r.data;};
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function totp(secret){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let n=0,bits=0;const bytes=[];for(const ch of secret.toUpperCase().replace(/=+$/,'')){const v=alphabet.indexOf(ch);assert.ok(v>=0);n=(n<<5)|v;bits+=5;if(bits>=8){bits-=8;bytes.push((n>>>bits)&255);}}const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const mac=createHmac('sha1',Buffer.from(bytes)).update(counter).digest();const offset=mac[mac.length-1]&15;return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
let attempted=false;
(async()=>{try{
 fs.cpSync(path.resolve('supabase'),path.join(root,'supabase'),{recursive:true});
 const cronPath=path.join(root,'supabase','migrations','20261025220000_coo_autonomous_schedule_and_reporting.sql');
 const cron=fs.readFileSync(cronPath,'utf8'),previous='https://bbhrnidzjeccggununzq.supabase.co/functions/v1/coo-tutor-onboarding';
 assert.equal(cron.split(previous).length,2,'Review historical hosted callback before local startup');
 fs.writeFileSync(cronPath,cron.replace(previous,'http://127.0.0.1:9/disabled-in-local-tests'));
 const conf=path.join(root,'supabase/config.toml'),original=fs.readFileSync(conf,'utf8');assert.equal((original.match(/^project_id\s*=\s*"[^"]+"\s*$/gm)||[]).length,1);
 assert.ok(!fs.existsSync(path.join(root,'supabase','.temp','project-ref')),'Refuse linked project');
 const dir=path.join(root,'supabase','migrations');assert.ok(!fs.readdirSync(dir).includes('20261223230218_yoco_outgoing_money_approval_controls.sql'),'Run on baseline only, not recovered live history');assert.ok(!fs.readdirSync(dir).includes('20261223214109_admin_assurance_enforcement_controls_default_off.sql'),'Run on repository baseline only, not exact recovered history; helper already exists in latter.');
 fs.writeFileSync(conf,original.replace(/^project_id\s*=\s*"[^"]+"\s*$/m,'project_id = "'+fixtureId+'"\n'));
 assert.ok(fs.readFileSync(conf,'utf8').startsWith('project_id = "'+fixtureId+'"'));
 fs.appendFileSync(conf,'\n[db]\nmajor_version = 17\n[auth]\nsite_url = "http://127.0.0.1:5173"\n[auth.email]\nenable_confirmations = false\n[auth.mfa.totp]\nenroll_enabled = true\nverify_enabled = true\n[analytics]\nenabled = false\n[studio]\nenabled = false\n');
 const name='20991231235959_yoco_queue_disposable_test.sql';assert.ok(name>[...fs.readdirSync(dir)].sort().at(-1));
 fs.writeFileSync(path.join(dir,name),['live-assurance-helper-test-only.sql','live-queue-definitions-test-only.sql','release-candidate.sql'].map(f=>fs.readFileSync(path.join('db/prototypes/yoco-queue',f),'utf8')).join('\n'),{flag:'wx'});
 attempted=true;await cmd(['start','--exclude','studio,imgproxy,postgres-meta,logflare,vector,supavisor']);
 const config=JSON.parse((await cmd(['status','-o','json'])).stdout),origin=new URL(config.API_URL);
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(origin.hostname),'Refuse non-loopback API');
 const url=origin.origin,key=config.ANON_KEY,service=config.SERVICE_ROLE_KEY;assert.ok(key&&service);
 const admin=createClient(url,service,options),anon=createClient(url,key,options);
 const account=async(role,name)=>{
  const client=createClient(url,key,options),email=randomUUID()+'@example.invalid',password='Local-'+randomUUID()+'-9!';
  const signed=ok(await client.auth.signUp({email,password,options:{data:{full_name:name}}}));assert.ok(signed.session);
  ok(await client.rpc('complete_onboarding',{requested_role:role==='admin'?'student':role,sace_number:'',policy_accepted:true,tutor_agreement_accepted:false}));
  if(role==='admin')ok(await admin.from('users').update({role:'admin',is_active:true}).eq('id',signed.user.id));
  return {client,email,password,id:signed.user.id,role};
 };

 const learner=await account('student','Synthetic Learner'),tutor=await account('student','Synthetic Tutor'),staff=await account('parent','Synthetic Staff'),reviewer=await account('admin','Synthetic Finance Reviewer');
 ok(await admin.from('users').update({role:'sace_tutor',is_verified:true}).eq('id',tutor.id));
 // The only SQL execution is inside the unique, inspected local disposable database container.
 const container='supabase_db_'+fixtureId;assert.ok(/^sb-yq-[a-f0-9]{10}$/.test(fixtureId));assert.equal((await execute('docker',['inspect','--format','{{.Name}}',container])).stdout.trim(),'/'+container);
 for(const actor of [learner,tutor]){assert.match(actor.id,/^[0-9a-f-]{36}$/);assert.match(actor.email,/^[0-9a-f-]{36}@example\.invalid$/);}
 const sql=fs.readFileSync('db/prototypes/yoco-queue/native-seed-test-only.sql','utf8').replaceAll('LEARNER_UUID',learner.id).replaceAll('TUTOR_UUID',tutor.id).replaceAll('LEARNER_EMAIL',learner.email).replaceAll('TUTOR_EMAIL',tutor.email);
 assert.ok(!/LEARNER_UUID|TUTOR_UUID|LEARNER_EMAIL|TUTOR_EMAIL/.test(sql));
 await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-c',sql],{timeout:30000,maxBuffer:1048576});
 const args={p_view:'pending',p_limit:25,p_after_at:null,p_after_id:null};
 for(const actor of [learner,tutor,staff,reviewer])assert.equal((await actor.client.rpc('yoco_admin_money_page_v1',args)).error?.code,'42501');
 assert.equal((await anon.rpc('yoco_admin_money_page_v1',args)).error?.code,'42501');
 assert.ok((await admin.rpc('yoco_admin_money_page_v1',args)).error);
 const allowedAcl=`select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','smartbridge_private') and p.proname='yoco_admin_money_page_v1'
   and has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute')
   and not has_function_privilege('service_role',p.oid,'execute')`;
 assert.equal((await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-tA','-v','ON_ERROR_STOP=1','-c',allowedAcl])).stdout.trim(),'2');
 const newIndexAbsent=(await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-tA','-v','ON_ERROR_STOP=1','-c',"select to_regclass('smartbridge_private.yoco_money_request_page_candidate') is null"])).stdout.trim();assert.equal(newIndexAbsent,'t');

 assert.equal(ok(await reviewer.client.rpc('yoco_admin_money_pending_count')),62);
 const factor=ok(await reviewer.client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable finance queue'}));
 const remaining=30000-Date.now()%30000;if(remaining<3000)await new Promise(r=>setTimeout(r,remaining+250));
 ok(await reviewer.client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}));
 assert.deepEqual(ok(await reviewer.client.rpc('admin_assurance_status')),{required:false,verified:true});
 ok(await reviewer.client.rpc('set_staff_account',{p_email:staff.email,p_permissions:['study_moderation'],p_enabled:true,p_expected_version:0}));
 assert.equal((await staff.client.rpc('yoco_admin_money_page_v1',args)).error?.code,'42501');
 const old=ok(await reviewer.client.rpc('yoco_admin_money_queue'));assert.equal(old.pending_count,62);assert.equal(old.requests.length,100);assert.ok(old.requests.every(r=>r.status==='approved'));
 const pageAll=async(view,count)=>{const seen=new Set(),all=[];let cursor={p_after_at:null,p_after_id:null};for(let i=0;i<10;i++){const result=ok(await reviewer.client.rpc('yoco_admin_money_page_v1',{...args,p_view:view,...cursor}));assert.equal(result.view,view);assert.ok(result.requests.length<=25);for(const item of result.requests){assert.ok(!seen.has(item.id));assert.ok(!('requested_by' in item)&&!('payment_id' in item));seen.add(item.id);all.push(item);cursor={p_after_at:item.requested_at,p_after_id:item.id};}if(!result.has_more)break;}assert.equal(seen.size,count);return all;};
 const pending=await pageAll('pending',62),approved=await pageAll('approved_unsettled',124);
 assert.equal(pending.filter(r=>r.source_review_required).length,1);assert.ok(approved.every(r=>r.refund_status!=='refunded'));
 assert.equal((await reviewer.client.rpc('yoco_admin_money_page_v1',{...args,p_limit:51})).error?.code,'22023');
 assert.equal((await reviewer.client.rpc('yoco_admin_money_page_v1',{...args,p_after_id:randomUUID()})).error?.code,'22023');
 const mismatch=pending.find(r=>r.source_review_required);assert.ok((await reviewer.client.rpc('decide_yoco_money_request',{request_key:mismatch.id,decision:'approved',decision_reason:'Synthetic invalid source test'})).error);
 const target=pending.find(r=>!r.source_review_required);
 const out=ok(await reviewer.client.rpc('decide_yoco_money_request',{request_key:target.id,decision:'approved',decision_reason:'Synthetic local review only'}));
 assert.deepEqual(out,{request_id:target.id,status:'approved',money_sent:false});
 assert.equal(ok(await admin.from('payment_orders').select('refund_status').eq('booking_id',target.booking_id).single()).refund_status,'none');
 assert.equal(ok(await admin.from('tutor_bookings').select('payout_status').eq('id',target.booking_id).single()).payout_status,'pending');
 assert.equal(ok(await reviewer.client.rpc('yoco_admin_money_pending_count')),61);
 assert.equal((await reviewer.client.rpc('decide_yoco_money_request',{request_key:target.id,decision:'approved',decision_reason:'Repeated mock local review'})).error?.code,'22023');
 const receipt=(await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-tA','-c','select count(*) from smartbridge_private.yoco_payout_execution_receipts'])).stdout.trim();assert.equal(receipt,'0');
 const revoked=ok(await reviewer.client.auth.getSession()).session.access_token;ok(await reviewer.client.auth.signOut({scope:'local'}));
 const stale=createClient(url,key,{...options,global:{headers:{Authorization:'Bearer '+revoked}}});assert.ok((await stale.rpc('yoco_admin_money_page_v1',args)).error,'Revoked AAL2 queue denied');
 console.log('PASS: exact guarded Yoco release without index, ACL, actual local Auth/MFA, all 62 pending despite 125 newer approvals, all 124 approved-unsettled, precise source exception, bounded paging, approved synthetic record no money, revoked session denied.');
}finally{if(attempted)try{assert.ok(/^sb-yq-[a-f0-9]{10}$/.test(fixtureId)&&path.basename(root).startsWith('smartbridge-yoco-queue-native-'));await cmd(['stop','--project-id',fixtureId,'--no-backup']);}catch{}fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(clean(e.message));process.exitCode=1;});
