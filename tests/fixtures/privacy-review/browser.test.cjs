const { chromium } = require('playwright');
const { buildSync } = require('esbuild');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const http = require('node:http');

(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sb-fictional-review-'));
  let browser, server;
  try {
    buildSync({entryPoints:[path.join(__dirname,'browser-entry.jsx')], bundle:true, outfile:path.join(dir,'entry.js')});
    const css = readFileSync('src/index.css','utf8').replace(/^@import url\([^\n]+\);$/gm,'');
    const input = path.join(dir,'input.css');
    writeFileSync(input,css);
    execFileSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','-c','tailwind.config.js','--content',path.join(__dirname,'*.jsx'),'-i',input,'-o',path.join(dir,'styles.css')],{stdio:'pipe'});
    const assets = new Map([
      ['/', ['text/html',readFileSync(path.join(__dirname,'browser.html'))]],
      ['/entry.js', ['text/javascript',readFileSync(path.join(dir,'entry.js'))]],
      ['/styles.css',['text/css',readFileSync(path.join(dir,'styles.css'))]]
    ]);
    server = http.createServer((req,res) => {
      const asset=assets.get(req.url);
      if(!asset){res.writeHead(404);res.end();return;}
      res.writeHead(200,{'Content-Type':asset[0]});res.end(asset[1]);
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']}:{})});
    for(const width of [320,390,1440]){
      const ctx=await browser.newContext({viewport:{width,height:900}});
      const external=[],errors=[],writes=[];
      await ctx.route('**/*', route=>{
        const req=route.request();
        if(req.method()!=='GET') writes.push(req.method());
        if(!req.url().startsWith(base+'/')) {external.push(req.url());return route.abort();}
        return route.continue();
      });
      const page=await ctx.newPage();
      page.on('pageerror', e=>errors.push(e.message));
      await page.goto(base);
      const submit=page.getByRole('button',{name:'Prepare fictional review pack'});
      await submit.waitFor();
      assert.equal(await submit.isDisabled(),true);
      await page.getByText('External processor copies: Unknown',{exact:true}).waitFor();
      await page.getByText('View outstanding requirements').click();
      await page.getByText('External processor copies: unknown indicator not reconciled.').waitFor();
      await page.getByText('View outstanding requirements').click();
      const checks=page.getByRole('checkbox');
      assert.equal(await checks.count(),6);
      for(let i=0;i<5;i++)await checks.nth(i).check();
      const dispositions=page.getByRole('combobox');
      assert.equal(await dispositions.count(),7);
      const notes=page.locator('textarea[id$="-note"]');
      assert.equal(await notes.count(),7);
      for(let i=0;i<7;i++){
        await dispositions.nth(i).selectOption(i===6?'retained':'eligible');
        await notes.nth(i).fill('Fictional evidence, reviewer and date');
      }
      await page.getByLabel('Review purpose (fictional only)').fill('Review fictional closure request');
      const ref=page.getByLabel('Enter fictional case reference DEMO-014');
      await ref.fill('DEMO-014');
      assert.equal(await submit.isDisabled(),true,'unknown indicator blocks even if everything else completed');
      await page.getByLabel('Simulate reconciliation of unknown indicator').check();
      await ref.fill('WRONG');
      assert.equal(await submit.isDisabled(),true,'wrong case blocks review');
      await ref.fill('DEMO-014');
      await notes.nth(6).fill('');
      assert.equal(await submit.isDisabled(),true,'unsupported retention blocks review');
      await notes.nth(6).fill('Fictional evidence, reviewer and date');
      assert.equal(await submit.isEnabled(),true);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'form must fit viewport');
      await page.getByRole('button',{name:'Cancel / reset'}).click();
      assert.equal(await submit.isDisabled(),true);
      assert.equal(await ref.inputValue(),'');
      assert.ok(await page.getByRole('heading',{name:'Case DEMO-014'}).evaluate(el=>document.activeElement===el));
      assert.equal(await notes.nth(6).inputValue(),'');
      assert.equal(await dispositions.nth(6).inputValue(),'follow-up');
      assert.equal(await checks.nth(0).isChecked(),false);
      for(let i=0;i<6;i++)await checks.nth(i).check();
      for(let i=0;i<7;i++){await dispositions.nth(i).selectOption(i===6?'retained':'eligible');await notes.nth(i).fill('Fictional evidence, reviewer and date');}
      await page.getByLabel('Review purpose (fictional only)').fill('Review fictional closure request');
      await ref.fill('DEMO-014');
      await submit.focus();
      await page.keyboard.press('Enter');
      const heading=page.getByRole('heading',{name:'Review pack prepared'});
      await heading.waitFor();
      assert.ok(await heading.evaluate(el=>document.activeElement===el),'receipt heading receives focus');
      await page.getByText('Case DEMO-014, review revision 1.').waitFor();
      await page.getByText(/This is a fictional review receipt, not a deletion receipt/).waitFor();
      assert.equal(await page.getByRole('button',{name:/delete/i}).count(),0);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'receipt must fit viewport');
      await page.getByRole('button',{name:'Start a new fictional review'}).click();
      assert.equal(await submit.isDisabled(),true);
      assert.equal(await ref.inputValue(),'');
      assert.ok(await page.getByRole('heading',{name:'Case DEMO-014'}).evaluate(el=>document.activeElement===el));
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
      assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
      await ctx.close();
      console.log('PASS',width,'fictional review gate, cancellation, keyboard receipt focus, no external requests or writes');
    }
  } finally {
    await browser?.close();
    if(server)await new Promise(resolve=>server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
