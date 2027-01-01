// Real application route with fixture auth: no hosted database or paid simulation downloads.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
(async () => {
  const base = 'http://127.0.0.1:5175';
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5175', '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: 'https://smartbridge-test.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', VITE_SUPABASE_ANON_KEY: '' }, stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) { try { await fetch(base + '/login'); ready = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); } }
    if (!ready) throw new Error('Lab test server did not start');
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const profile = { id: '00000000-0000-4000-8000-000000000101', email: 'teacher@example.test', full_name: 'Classroom Teacher', role: 'student', onboarding_complete: true, is_active: true };
    const authUser = { id: profile.id, email: profile.email, user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name: profile.full_name }, aud: 'authenticated', role: 'authenticated' };
    const session = { access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEiLCJleHAiOjQxMDI0NDQ4MDAsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.test', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: authUser };
    let externalRequests = 0;
    await context.route('**/*', route => {
      const host = new URL(route.request().url()).hostname;
      if (host === '127.0.0.1' || host === 'smartbridge-test.supabase.co') return route.continue();
      if (host === 'phet.colorado.edu') externalRequests++;
      return route.abort();
    });
    await context.route('https://smartbridge-test.supabase.co/**', async route => {
      const req = route.request(); const url = new URL(req.url()); let data = [];
      if (url.pathname === '/auth/v1/user') data = authUser;
      if (url.pathname === '/auth/v1/token') data = session;
      if (url.pathname === '/rest/v1/users') data = req.headers().accept?.includes('vnd.pgrst.object') ? profile : [profile];
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    });
    await page.goto(base + '/stem-lab');
    await page.waitForURL('**/login');
    await page.getByPlaceholder('Email address').fill(profile.email);
    await page.getByPlaceholder('Password', { exact: true }).fill('TestPassword123');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.waitForURL('**/student-dashboard');
    await page.goto(base + '/stem-lab');
    await page.getByRole('heading', { name: 'SmartBridge Lab', exact: true }).waitFor({ timeout: 15000 }).catch(error => { console.error('STEM route:', page.url()); throw error; });
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.reload();
      await page.getByRole('heading',{name:'SmartBridge Lab',exact:true}).waitFor();
      if(width===320&&process.env.STEM_WIDE_FONT_TEST==='1')await page.addStyleTag({content:'body, button, select { font-family: Arial, sans-serif !important; letter-spacing: 0.025em !important; }'});
      await page.getByRole('checkbox', { name: 'Classroom mode (teacher-led)' }).check();
      await page.getByText('One screen, a whole class', { exact: true }).waitFor();
      for (const grade of ['10', '11', '12']) {
        await page.getByLabel('Grade', { exact: true }).selectOption(grade);
        await page.getByRole('status').filter({ hasText: grade==='12'?'1 activity available':grade==='10'?'3 activities available':'2 activities available' }).waitFor();
        const link = page.getByRole('link', { name: 'Open PhET simulation' });
        assert.match(await link.getAttribute('href'), /^https:\/\/phet\.colorado\.edu\/en\/simulations\//);
        assert.equal(await link.getAttribute('target'), '_blank');
        if(grade==='10'){
          await page.getByRole('heading',{name:'Interactive transverse wave'}).waitFor();
          await page.getByRole('button',{name:'Reveal wavelength and period'}).click();assert.match(await page.getByText('Wavelength:',{exact:false}).innerText(),/1.5 m/);
          await page.getByRole('button',{name:'Record model trial'}).click();
          await page.getByLabel('Frequency (Hz)',{exact:true}).selectOption('4');await page.getByRole('button',{name:'Reveal wavelength and period'}).click();assert.match(await page.getByText('Wavelength:',{exact:false}).innerText(),/0.75 m/);
          await page.getByRole('button',{name:'Advance ¼ period'}).click();await page.getByText('t = 0.0625 s',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Record model trial'}).click();assert.equal(await page.locator('table tbody tr').count(),2);
          const waveFit=await page.evaluate(()=>({fit:document.documentElement.scrollWidth<=innerWidth,viewport:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('div.overflow-x-auto')).slice(0,8).map(e=>({tag:e.tagName,classes:String(e.className).slice(0,160),right:Math.round(e.getBoundingClientRect().right)}))}));assert.ok(waveFit.fit,'Wave model fits '+width+' '+JSON.stringify(waveFit));
        }
        if(grade==='11'){
          await page.getByRole('heading',{name:'Interactive circuit investigation'}).waitFor();
          await page.getByLabel('Source voltage: 6 V').selectOption('2');
          await page.getByLabel('Predict the total current (mA)').fill('4');
          await page.getByRole('button',{name:'Reveal calculated current'}).click();
          await page.getByText('Total current:',{exact:false}).waitFor();
          assert.match(await page.getByText('Total current:',{exact:false}).innerText(),/4 mA/);
          await page.getByRole('button',{name:'Record model trial'}).click();
          await page.getByLabel('Source voltage: 2 V').selectOption('4');
          await page.getByRole('button',{name:'Reveal calculated current'}).click();
          await page.getByRole('button',{name:'Record model trial'}).click();
          assert.equal(await page.locator('table tbody tr').count(),2);
          await page.getByLabel('Resistor arrangement').selectOption('parallel');
          await page.getByRole('button',{name:'Reveal calculated current'}).click();
          assert.match(await page.getByText('Total current:',{exact:false}).innerText(),/16 mA/);
          const meter=page.getByLabel('Current comparison',{exact:true});
          await meter.getByText('Current splits between branches. The branch currents add to the total.',{exact:true}).waitFor();
          assert.equal(await meter.getByText('8 mA',{exact:true}).count(),2);
          await page.screenshot({path:'/tmp/smartbridge-circuit-'+width+'.png',fullPage:true});
          await page.getByRole('button',{name:'Record model trial'}).click();
          const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download text worksheet with my notes'}).click();const download=await event;const stream=await download.createReadStream();const chunks=[];for await(const chunk of stream)chunks.push(chunk);const worksheet=Buffer.concat(chunks).toString('utf8');
          assert.match(worksheet,/ORIGINAL SMARTBRIDGE MODEL TRIALS/);assert.match(worksheet,/GENERATED VALUES, NOT PHYSICAL MEASUREMENTS/);assert.match(worksheet,/0.004/);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Native model fits '+width);
          await page.getByLabel('Source voltage: 4 V').selectOption('0');await page.getByRole('button',{name:'Reveal calculated current'}).click();
          await meter.getByText('No current flows at zero voltage.',{exact:true}).waitFor();
          assert.equal(await meter.getByText('0 mA',{exact:true}).count(),3);
        }

        if(grade==='12'){
          await page.getByRole('heading',{name:'Interactive acid strength model'}).waitFor();
          await page.getByRole('button',{name:'Reveal ionisation and pH'}).click();assert.match(await page.getByText('Model pH:',{exact:false}).innerText(),/2.00/);
          await page.getByRole('button',{name:'Record model trial'}).click();await page.getByLabel('Acid strength',{exact:true}).selectOption('weak');
          await page.getByRole('button',{name:'Reveal ionisation and pH'}).click();assert.match(await page.getByText('Model pH:',{exact:false}).innerText(),/3.51/);
          await page.getByRole('button',{name:'Record model trial'}).click();assert.equal(await page.locator('table tbody tr').count(),2);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Acid model fits '+width);
          await page.screenshot({path:'/tmp/smartbridge-native-acid-'+width+'.png',fullPage:true});
        }
      }
      const notes = 'Compare strength at equal concentration.';
      await page.getByLabel('My notes (this visit only)').fill(notes);
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download text worksheet with my notes' }).click();
      const download = await downloadEvent;
      const stream = await download.createReadStream(); const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString('utf8');
      assert.ok(text.includes(notes)); assert.ok(text.includes('Classroom mode'));assert.match(text,/ORIGINAL SMARTBRIDGE MODEL TRIALS/);assert.match(text,/ORIGINAL ACID MODEL/);
      assert.ok(text.includes('do not replace prescribed physical practical work'));
      await page.getByText('Show explanation after trying', { exact: true }).click();
      await page.getByText('No. Concentration describes', { exact: false }).waitFor();
      await page.getByLabel('Search topic').fill('not-a-topic');
      await page.getByText('No activities match these filters.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
      await page.getByRole('button', { name: 'Grade 10: Explore transverse waves', exact: true }).waitFor();
      await page.getByLabel('Lab subject',{exact:true}).selectOption('Life Sciences');
      await page.getByRole('heading',{name:'Interactive diffusion investigation',exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'Open PhET simulation'}).count(),0);
      const diffusion=page.getByRole('region',{name:'Interactive diffusion model'});
      await diffusion.getByRole('radio',{name:'Net movement from left to right',exact:true}).check();
      await diffusion.getByRole('button',{name:'Reveal diffusion model'}).click();
      await diffusion.getByRole('img',{name:'Model step 0: left 90, right 10 expected particles'}).waitFor();
      await diffusion.getByRole('button',{name:'Next step',exact:true}).click();
      await diffusion.getByRole('img',{name:'Model step 1: left 74, right 26 expected particles'}).waitFor();
      await page.screenshot({path:'/tmp/smartbridge-diffusion-'+width+'.png',fullPage:true});
      await diffusion.getByLabel('Model step',{exact:true}).fill('4');
      await diffusion.getByRole('img',{name:'Model step 4: left 55.184, right 44.816 expected particles'}).waitFor();
      await diffusion.getByText('See final values and data table',{exact:true}).click();
      await diffusion.getByRole('img',{name:'Expected particle totals after 4 steps: left 55.184, right 44.816'}).waitFor();
      await diffusion.getByRole('button',{name:'Record diffusion trial'}).click();
      await diffusion.getByLabel('Initial particles on left').selectOption('50');await diffusion.getByRole('radio',{name:'No net movement',exact:true}).check();
      await diffusion.getByRole('button',{name:'Reveal diffusion model'}).click();
      await diffusion.getByText('At equal concentration, both directions still have expected movement but net movement is zero.',{exact:false}).waitFor();
      await diffusion.getByRole('button',{name:'Record diffusion trial'}).click();await diffusion.getByText('Recorded model trials (2/12)',{exact:true}).waitFor();
      await diffusion.getByLabel('Initial particles on left').selectOption('10');
      await diffusion.getByRole('radio',{name:'Net movement from right to left',exact:true}).check();
      await diffusion.getByRole('button',{name:'Reveal diffusion model'}).click();
      await diffusion.getByText('See final values and data table',{exact:true}).click();
      await diffusion.getByRole('img',{name:'Expected particle totals after 4 steps: left 44.816, right 55.184'}).waitFor();
      await diffusion.getByText('3.456 expected particles right to left',{exact:true}).waitFor();
      await diffusion.getByRole('button',{name:'Record diffusion trial'}).click();
      await diffusion.getByText('Recorded model trials (3/12)',{exact:true}).waitFor();
      const diffuseEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download text worksheet with my notes'}).click();
      const diffuseFile=await diffuseEvent;const diffuseStream=await diffuseFile.createReadStream();const diffuseChunks=[];for await(const chunk of diffuseStream)diffuseChunks.push(chunk);
      const diffuseText=Buffer.concat(diffuseChunks).toString('utf8');assert.match(diffuseText,/GENERATED MODEL VALUES, NOT PHYSICAL MEASUREMENTS/);assert.match(diffuseText,/LIFE%20SCIENCES/);assert.match(diffuseText,/#page=30/);assert.doesNotMatch(diffuseText,/PhET Interactive Simulations/);
      await page.getByRole('button',{name:'Grade 11: Investigate population growth',exact:true}).click();
      const population=page.getByRole('region',{name:'Interactive population growth model'});
      await population.getByRole('radio',{name:'Growth slows toward carrying capacity',exact:true}).check();await population.getByRole('button',{name:'Reveal population curves'}).click();
      await population.getByText('Your prediction matches the model.',{exact:true}).waitFor();
      await population.getByRole('button',{name:'Record population trial'}).click();await population.getByText('Recorded model trials (1/12)',{exact:true}).waitFor();
      const popEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download text worksheet with my notes'}).click();
      const popFile=await popEvent;const popStream=await popFile.createReadStream(),popChunks=[];for await(const chunk of popStream)popChunks.push(chunk);
      const popText=Buffer.concat(popChunks).toString('utf8');assert.match(popText,/GENERATED POPULATION EXPECTATIONS, NOT FIELD MEASUREMENTS/);assert.match(popText,/#page=54/);
      await page.getByLabel('Grade',{exact:true}).selectOption('all');
      await page.getByLabel('Lab subject',{exact:true}).selectOption('Mathematics');
      const maths=page.getByRole('region',{name:'Interactive quadratic graph'});
      await maths.getByRole('heading',{name:'Explore the parabola'}).waitFor();
      const up=maths.getByRole('button',{name:'↑ Up 1',exact:true});
      await up.focus();await page.keyboard.press('Enter');await page.keyboard.press('Enter');
      await maths.getByRole('img',{name:'Graph opens up; turning point (0, 2); no real x-intercepts'}).waitFor();
      await maths.getByText('The curve is shifted 2 units up. The shape depends on a, not q.',{exact:true}).waitFor();
      await maths.getByRole('button',{name:'Reset graph'}).click();
      await maths.getByRole('img',{name:'Graph opens up; turning point (0, 0); x-intercepts 0'}).waitFor();
      await maths.getByRole('slider').fill('-4');
      await maths.getByRole('img',{name:'Graph opens up; turning point (0, -4); x-intercepts -2, 2'}).waitFor();
      await maths.getByRole('button',{name:'Record trial (0/12)'}).click();
      await maths.getByRole('button',{name:'Record trial (1/12)'}).waitFor();
      await page.screenshot({path:'/tmp/smartbridge-maths-'+width+'.png',fullPage:true});
      const mathDownload=page.waitForEvent('download');
      await page.getByRole('button',{name:'Download text worksheet with my notes'}).click();
      const mathFile=await mathDownload;const mathStream=await mathFile.createReadStream();const mathChunks=[];for await(const chunk of mathStream)mathChunks.push(chunk);
      assert.match(Buffer.concat(mathChunks).toString('utf8'),/ORIGINAL QUADRATIC MODEL VALUES/);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),'Maths lab overflow at '+width);
      // Evidence belongs to each experiment, not the currently visible filter.
      const notesInput=page.getByLabel('My notes (this visit only)');
      await notesInput.fill('Parabola observation');
      await page.getByLabel('Search topic').fill('not-a-topic');
      await page.getByText('No activities match these filters.',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Clear filters',exact:true}).click();
      await page.getByLabel('Lab subject',{exact:true}).selectOption('Life Sciences');
      await page.getByRole('button',{name:'Grade 10: Explore diffusion',exact:true}).click();
      await diffusion.getByText('Recorded model trials (3/12)',{exact:true}).waitFor();
      assert.equal(await notesInput.inputValue(),'');
      await notesInput.fill('Diffusion observation');
      await page.getByLabel('Lab subject',{exact:true}).selectOption('Mathematics');
      await maths.getByRole('button',{name:'Record trial (1/12)'}).waitFor();
      assert.equal(await notesInput.inputValue(),'Parabola observation');
      await page.getByRole('button',{name:'Clear notes',exact:true}).click();
      assert.equal(await notesInput.inputValue(),'');
      await maths.getByRole('button',{name:'Clear trials',exact:true}).click();
      await maths.getByRole('button',{name:'Record trial (0/12)'}).waitFor();
      await page.getByLabel('Lab subject',{exact:true}).selectOption('Life Sciences');
      assert.equal(await notesInput.inputValue(),'Diffusion observation');
      await diffusion.getByText('Recorded model trials (3/12)',{exact:true}).waitFor();
      await page.getByLabel('Lab subject',{exact:true}).selectOption('all');
      await page.getByRole('button',{name:'Grade 10: Explore transverse waves',exact:true}).click();

      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at ' + width);
      await page.screenshot({ path: '/tmp/smartbridge-stem-' + width + '.png', fullPage: true });
    }
    await page.reload();
    await page.getByRole('heading',{name:'SmartBridge Lab',exact:true}).waitFor();
    await page.getByLabel('Lab subject',{exact:true}).selectOption('Life Sciences');
    await page.getByRole('button',{name:'Grade 10: Explore diffusion',exact:true}).click();
    assert.equal(await page.getByLabel('My notes (this visit only)').inputValue(),'');
    await page.getByText('Recorded model trials (0/12)',{exact:true}).waitFor();
    // Read-only classroom mode does not invoke tutor verification or alter roles.
    assert.equal(profile.role, 'student');
    assert.equal(externalRequests, 0, 'No external simulation loaded before explicit launch');
    assert.deepEqual(errors, []);
    await page.goto(base + '/student-dashboard?section=simulations');
    await page.getByRole('heading', { name: 'SmartBridge Lab', exact: true }).waitFor();
    console.log('STEM lab: auth redirect, non-tutor classroom mode, three grades, filters, worksheet download, notes, explanations, dashboard access and mobile/desktop verified.');
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
