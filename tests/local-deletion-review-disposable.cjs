// Genuine local Supabase Auth/PostgREST only. No linked instance, real users, mail, payments or account destruction.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {randomUUID,createHmac}=require('node:crypto'),assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js'),execute=promisify(execFile);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'smartbridge-privacy-native-')),fixtureId='sb-priv-'+randomUUID().replace(/-/g,'').slice(0,10),cli=process.env.SUPABASE_TEST_CLI||'supabase';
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
 const dir=path.join(root,'supabase','migrations');assert.ok(!fs.readdirSync(dir).includes('20261223214109_admin_assurance_enforcement_controls_default_off.sql'),'Run on repository baseline only, not exact recovered history; helper already exists in latter.');
 fs.writeFileSync(conf,original.replace(/^project_id\s*=\s*"[^"]+"\s*$/m,'project_id = "'+fixtureId+'"\n'));
 assert.ok(fs.readFileSync(conf,'utf8').startsWith('project_id = "'+fixtureId+'"'));
 fs.appendFileSync(conf,'\n[db]\nmajor_version = 17\n[auth]\nsite_url = "http://127.0.0.1:5173"\n[auth.email]\nenable_confirmations = false\n[auth.mfa.totp]\nenroll_enabled = true\nverify_enabled = true\n[analytics]\nenabled = false\n[studio]\nenabled = false\n');
 const name='20991231235959_privacy_review_disposable_test.sql';assert.ok(name>[...fs.readdirSync(dir)].sort().at(-1));
 fs.writeFileSync(path.join(dir,name),['live-assurance-helper-test-only.sql','release-candidate.sql'].map(f=>fs.readFileSync(path.join('db/prototypes/deletion-review',f),'utf8')).join('\n'),{flag:'wx'});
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
 const a=await account('student','Same Synthetic Name'),b=await account('student','Same Synthetic Name'),staff=await account('parent','Scoped Staff'),reviewer=await account('admin','Synthetic Reviewer');
 const reqA=ok(await a.client.rpc('request_account_deletion')),reqB=ok(await b.client.rpc('request_account_deletion'));
 assert.notEqual(reqA,reqB);assert.equal(ok(await a.client.rpc('request_account_deletion')),reqA);
 assert.deepEqual(ok(await b.client.from('account_deletion_requests').select('id').eq('id',reqA)),[]);
 const queueArgs={p_limit:25,p_before_at:null,p_before_id:null};
 for(const actor of [a,b,staff,reviewer])assert.equal((await actor.client.rpc('account_deletion_queue_v1',queueArgs)).error?.code,'42501');
 assert.equal((await anon.rpc('account_deletion_queue_v1',queueArgs)).error?.code,'42501');
 // Production has explicit public-schema default service_role EXECUTE grants.
 // Verify this release's revocations in the actual local database, not only via UI denial.
 assert.ok((await admin.rpc('account_deletion_queue_v1',queueArgs)).error);
 const container='supabase_db_'+fixtureId;
 assert.equal((await execute('docker',['inspect','--format','{{.Name}}',container])).stdout.trim(),'/'+container);
 const aclQuery=`select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','smartbridge_private')
  and p.proname in ('require_deletion_reviewer','account_deletion_queue_v1','begin_account_deletion_review_v1','inspect_account_deletion_case_v1','record_account_deletion_checklist_v1')
  and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('service_role',p.oid,'execute')
  and has_function_privilege('authenticated',p.oid,'execute')=(p.proname<>'require_deletion_reviewer')`;
 assert.equal((await execute('docker',['exec','-i',container,'psql','-U','postgres','-d','postgres','-tA','-v','ON_ERROR_STOP=1','-c',aclQuery])).stdout.trim(),'9');

 const factor=ok(await reviewer.client.auth.mfa.enroll({factorType:'totp',friendlyName:'Disposable privacy review'}));
 const remaining=30000-Date.now()%30000;if(remaining<3000)await new Promise(r=>setTimeout(r,remaining+250));
 ok(await reviewer.client.auth.mfa.challengeAndVerify({factorId:factor.id,code:totp(factor.totp.secret)}));
 assert.deepEqual(ok(await reviewer.client.rpc('admin_assurance_status')),{required:false,verified:true});
 ok(await reviewer.client.rpc('set_staff_account',{p_email:staff.email,p_permissions:['study_moderation'],p_enabled:true,p_expected_version:0}));
 assert.equal((await staff.client.rpc('account_deletion_queue_v1',queueArgs)).error?.code,'42501');
 const q=ok(await reviewer.client.rpc('account_deletion_queue_v1',queueArgs));assert.equal(q.length,2);
 assert.ok(q.every(x=>!('user_id' in x)&&!('email' in x)&&!('full_name' in x)));assert.ok(q.some(x=>x.request_ref===reqA));assert.ok(q.some(x=>x.request_ref===reqB));
 const first=ok(await reviewer.client.rpc('account_deletion_queue_v1',{...queueArgs,p_limit:1}));const second=ok(await reviewer.client.rpc('account_deletion_queue_v1',{p_limit:1,p_before_at:first[0].requested_at,p_before_id:first[0].request_ref}));assert.notEqual(first[0].request_ref,second[0].request_ref);
 assert.ok((await reviewer.client.rpc('account_deletion_queue_v1',{...queueArgs,p_limit:100})).error);
 const begin={p_request:reqA,p_reason:'Synthetic review start'};const opened=ok(await reviewer.client.rpc('begin_account_deletion_review_v1',begin));assert.equal(opened.duplicate,false);
 const retry=ok(await reviewer.client.rpc('begin_account_deletion_review_v1',begin));assert.equal(retry.duplicate,true);assert.equal(retry.case_ref,opened.case_ref);
 const caseArgs={p_case:opened.case_ref,p_reason:'Synthetic identity case verification'};
 assert.equal((await staff.client.rpc('inspect_account_deletion_case_v1',caseArgs)).error?.code,'42501');
 const exact=ok(await reviewer.client.rpc('inspect_account_deletion_case_v1',caseArgs));assert.equal(exact.identity.account_id,a.id);assert.equal(exact.identity.email,a.email);assert.deepEqual(Object.keys(exact.identity).sort(),['account_id','email','full_name']);
 assert.equal(exact.inventory_complete,false);assert.equal(exact.manual_provider_storage_and_retention_review_required,true);
 assert.ok(!Object.hasOwn(exact.signals,'amount'));assert.ok(!JSON.stringify(exact).includes(b.email));
 let checklist={identity_authority:'reviewed',community_retention:'follow_up_required',financial_retention:'reviewed',records_inventory:'reviewed',providers_backups:'reviewed',decision_and_communication:'reviewed'};
 const args={p_case:opened.case_ref,p_expected_revision:1,p_checklist:checklist,p_note:'Synthetic follow-up'};
 const saved=ok(await reviewer.client.rpc('record_account_deletion_checklist_v1',args));assert.equal(saved.stage,'follow_up_required');assert.equal(saved.execution_authorized,false);assert.equal(saved.request_status,'reviewing');
 assert.equal((await reviewer.client.rpc('record_account_deletion_checklist_v1',args)).error?.code,'40001');
 const completed=ok(await reviewer.client.rpc('record_account_deletion_checklist_v1',{...args,p_expected_revision:2,p_checklist:{...checklist,community_retention:'reviewed'},p_note:'Synthetic review package prepared'}));
 assert.equal(completed.stage,'review_pack_ready');assert.equal(completed.execution_authorized,false);assert.equal(completed.request_status,'reviewing');
 assert.equal(ok(await a.client.from('account_deletion_requests').select('status').eq('id',reqA).single()).status,'reviewing');
 assert.equal(ok(await b.client.from('account_deletion_requests').select('status').eq('id',reqB).single()).status,'pending');
 assert.equal(ok(await admin.from('users').select('is_active').eq('id',a.id).single()).is_active,true);
 assert.equal(ok(await admin.from('payment_orders').select('id').eq('user_id',a.id)).length,0);
 const revoked=ok(await reviewer.client.auth.getSession()).session.access_token;ok(await reviewer.client.auth.signOut({scope:'local'}));
 const stale=createClient(url,key,{...options,global:{headers:{Authorization:'Bearer '+revoked}}});assert.ok((await stale.rpc('inspect_account_deletion_case_v1',caseArgs)).error,'Revoked AAL2 case access denied');
 console.log('PASS: exact release preflight and service/anon function ACL, actual local Auth/MFA, exact same-name request separation, AAL1/scoped staff/revoked session denial, bounded queue, idempotency, case identity, checklist concurrency and no destruction/payment/provider calls.');
}finally{if(attempted)try{assert.ok(/^sb-priv-[a-f0-9]{10}$/.test(fixtureId)&&path.basename(root).startsWith('smartbridge-privacy-native-'));await cmd(['stop','--project-id',fixtureId,'--no-backup']);}catch{}fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(clean(e.message));process.exitCode=1;});
