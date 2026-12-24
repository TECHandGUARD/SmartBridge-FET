// TEST-ONLY native Storage runner. Never call in production or on a linked project.
// Invoke only on an isolated disposable CI runner with Docker + pinned CLI.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {randomUUID}=require('node:crypto'),assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const execute=promisify(execFile);
const project='sb-video-fixture-'+randomUUID().slice(0,8);
const root=fs.mkdtempSync(path.join(os.tmpdir(),project+'-'));
const cli=process.env.SUPABASE_TEST_CLI||'supabase';
const redacted=text=>String(text).replace(/[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g,'[redacted]').split('\n').filter(line=>!/secret|token|key|password/i.test(line)).slice(-15).join('\n');
async function command(args){try{return await execute(cli,[...args,'--workdir',root],{maxBuffer:20*1024*1024,timeout:600000});}
catch(error){throw new Error('Disposable command failed: '+redacted(error.stderr));}}
function localOnly(value){const url=new URL(value);assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Hosted target forbidden');assert.ok(['http:','https:'].includes(url.protocol));return url.origin;}
function ok(result){if(result.error)throw new Error('Disposable local API request failed: '+result.error.message);return result.data;}
(async()=>{let started=false;try{
 assert.equal(process.env.SMARTBRIDGE_DISPOSABLE_VIDEO_TEST,'1','Explicit disposable fixture only');
 const src=path.resolve('supabase'),dst=path.join(root,'supabase');
 fs.cpSync(src,dst,{recursive:true,filter:f=>!['.temp','.branches','.env','.env.local'].includes(path.basename(f))});
 assert.ok(!fs.existsSync(path.join(dst,'.temp','project-ref')),'Linked Storage prohibited');
 // Disable the historical hosted callback in the disposable copy only.
 const cronFile=path.join(dst,'migrations','20261025220000_coo_autonomous_schedule_and_reporting.sql');
 const cron=fs.readFileSync(cronFile,'utf8'),hosted='https://bbhrnidzjeccggununzq.supabase.co/functions/v1/coo-tutor-onboarding';
 assert.equal(cron.split(hosted).length,2,'Unexpected historical callback definition');
 fs.writeFileSync(cronFile,cron.replace(hosted,'http://127.0.0.1:9/disabled-in-local-tests'));
 const config=path.join(dst,'config.toml'),text=fs.readFileSync(config,'utf8');
 assert.ok(/^project_id\s*=\s*".+"$/m.test(text),'Expected config project identifier');
 fs.writeFileSync(config,text.replace(/^project_id\s*=\s*".+"$/m,'project_id = "'+project+'"')+
  '\n[db]\nmajor_version = 17\n[auth]\nsite_url = "http://127.0.0.1:5173"\n[auth.email]\nenable_confirmations = false\n[analytics]\nenabled = false\n[studio]\nenabled = false\n');
 const dir=path.join(dst,'migrations'),name='20991231235959_private_video_disposable_test.sql';
 assert.ok(name>fs.readdirSync(dir).sort().at(-1));
 const prototypes=['video-review-guard.sql','private-asset-resolver-test-only.sql','private-upload-reservation-test-only.sql','private-upload-inventory-test-only.sql'];
 fs.writeFileSync(path.join(dir,name),prototypes.map(n=>fs.readFileSync('db/prototypes/video-review/'+n,'utf8')).join('\n'),{flag:'wx'});
 started=true;
 await command(['start','--exclude','studio,imgproxy,postgres-meta,logflare,vector,supavisor']);
 const status=JSON.parse((await command(['status','-o','json'])).stdout);
 const url=localOnly(status.API_URL);assert.ok(status.ANON_KEY&&status.SERVICE_ROLE_KEY,'Disposable local keys required');
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>{const target=typeof input==='string'||input instanceof URL?String(input):input.url;assert.equal(localOnly(target),url,'Cross-origin API request denied');return fetch(input,{...init,redirect:'error'});}}};
 const admin=createClient(url,status.SERVICE_ROLE_KEY,options);
 async function account(role){
  const client=createClient(url,status.ANON_KEY,options),email=randomUUID()+'@example.invalid',password='Local-'+randomUUID()+'-9!';
  const signup=ok(await client.auth.signUp({email,password,options:{data:{role:'admin',full_name:'Disposable '+role}}}));
  assert.ok(signup.session,'Disposable signup session required');
  const profile=ok(await client.from('users').select('role,is_super_admin').eq('id',signup.user.id).single());
  assert.equal(profile.role,'user');assert.equal(profile.is_super_admin,false);
  ok(await client.rpc('complete_onboarding',{requested_role:role,sace_number:role==='sace_tutor'?'TEST-SACE':'',policy_accepted:true,tutor_agreement_accepted:role==='sace_tutor'}));
  return {client,id:signup.user.id,email};
 }
 await require('./native-private-video-upload-fixture.cjs')({url,anonKey:status.ANON_KEY,options,admin,account,ok,createClient});
 if(process.env.SMARTBRIDGE_DISPOSABLE_VIDEO_PLAYBACK==='1')await require('./native-private-video-playback-fixture.cjs')({url,admin,account,ok,project});
}finally{
 if(started){try{await command(['stop','--project-id',project,'--no-backup']);}catch(error){console.error('Disposable fixture cleanup failed');process.exitCode=1;}}
 fs.rmSync(root,{recursive:true,force:true});
}})().catch(error=>{console.error(redacted(error.message));process.exitCode=1;});
