// Only started by disposable GitHub-hosted Linux network-namespace test.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  const [host,readyFile]=process.argv.slice(2);
  assert.ok(['10.231.1.2','10.231.2.2'].includes(host));
  const server=await chromium.launchServer({host,port:19221,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-features=WebRtcHideLocalIpsWithMdns']});
  fs.writeFileSync(readyFile,server.wsEndpoint(),{mode:0o600});
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close().finally(()=>process.exit(0)));
})().catch(error=>{console.error('Disposable browser server failed:',error.message);process.exitCode=1;});
