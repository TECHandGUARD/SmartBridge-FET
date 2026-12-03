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
    let assessmentDraft;
    const scores = [];
    const practiceQuestions = [
      {question:'Current after doubling resistance?',options:['Half','Double'],correct:0},
      {question:'Voltage drop across each identical resistor on a 6 V battery?',options:['3 V','6 V'],correct:0}
    ];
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
      if (url.pathname === '/rest/v1/tutor_profiles') data = req.headers().accept?.includes('vnd.pgrst.object') ? {is_verified:true} : [{is_verified:true}];
      if (url.pathname === '/rest/v1/tutor_bookings') data = [{student_id:'fixture-learner',student_name:'Test Learner'}];
      if (url.pathname === '/rest/v1/tutor_assessments' && req.method() === 'POST') assessmentDraft = req.postDataJSON();
      if (url.pathname === '/rest/v1/subscriptions') data = [{status:'active'}];
      if (url.pathname === '/rest/v1/quizzes') data = [{id:'practice',title:'Circuit practice',subject:'Physical Sciences',grade:'Grade 10',questions:practiceQuestions}];
      if (url.pathname === '/rest/v1/quiz_results' && req.method()==='POST') scores.push(req.postDataJSON());
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
    });
    await page.goto(base + '/stem-lab');
    await page.waitForURL('**/login');
    await page.getByPlaceholder('Email address').fill(profile.email);
    await page.getByPlaceholder('Password', { exact: true }).fill('TestPassword123');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.waitForURL('**/student-dashboard');
    await page.goto(base + '/stem-lab');
    await page.getByRole('heading', { name: 'Virtual STEM Lab', exact: true }).waitFor({ timeout: 15000 }).catch(error => { console.error('STEM route:', page.url()); throw error; });
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const query of ['target current', 'resistor challenge', 'current circuit']) {
        await page.getByLabel('Search topic').fill(query);
        await page.getByRole('link', {name:'Try the target current challenge'}).waitFor();
      }
      await page.getByRole('link', {name:'Try the target current challenge'}).click();
      assert.equal(await page.getByRole('button', {name:'Test my circuit'}).isDisabled(), true);
      for (const [resistance, hint] of [[5, 'larger'], [30, 'smaller']]) {
        await page.getByRole('radio', {name:resistance + ' Ω', exact:true}).check();
        if (resistance === 30) await page.getByRole('heading', {name:'Last tested circuit · two 5 Ω resistors'}).waitFor();
        await page.getByRole('button', {name:'Test my circuit'}).click();
        await page.getByRole('status').filter({hasText:hint}).waitFor();
      }
      assert.equal(await page.getByRole('table', {name:'Your readings this round'}).getByRole('row').count(), 3);
      for (const resistance of [20, 10, 30]) {
        await page.getByRole('radio', {name:resistance + ' Ω', exact:true}).check();
        await page.getByRole('button', {name:'Test my circuit'}).click();
        await page.getByRole('status').filter({hasText:'Target reached'}).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.getByRole('button', {name:resistance === 30 ? 'Play again' : 'Next challenge'}).click();
      }
      await page.getByText('Awaiting test', {exact:true}).waitFor();
      assert.equal(await page.getByRole('table').count(), 0);
      await page.getByRole('link', {name:'Virtual STEM Lab', exact:true}).click();
      await page.getByRole('link', {name:'Open circuit bench'}).click();
      await page.waitForURL('**/stem-lab/series-circuits');
      assert.equal(await page.getByRole('button', {name:'Add second resistor'}).isDisabled(), true);
      await page.getByLabel('What will happen to the current?').selectOption('It will double');
      await page.getByRole('button', {name:'Add second resistor'}).click();
      await page.getByText('Ammeter · 0.3 A', {exact:true}).waitFor();
      await page.getByLabel('Which resistor carries more current?').selectOption('Both carry the same current');
      await page.getByRole('button', {name:'Check answer'}).click();
      await page.getByText(/Correct. Both resistors carry 0.3 A/).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByLabel('Explain your result using the meter readings').fill('Doubling resistance halved the current.');
      const trialDownload = page.waitForEvent('download');
      await page.getByRole('button',{name:'Download my trial'}).click();
      const trialStream = await (await trialDownload).createReadStream();
      const trialChunks = [];
      for await (const chunk of trialStream) trialChunks.push(chunk);
      const trialText = Buffer.concat(trialChunks).toString('utf8');
      assert.ok(trialText.includes('Two in series: 0.3 A'));
      assert.ok(trialText.includes('Doubling resistance halved the current.'));
      await page.getByRole('button', {name:'Start another trial'}).click();
      await page.getByText('Ammeter · 0.6 A', {exact:true}).waitFor();
      await page.getByRole('link', {name:'Virtual STEM Lab',exact:true}).click();
      await page.getByRole('checkbox', { name: 'Classroom mode (teacher-led)' }).check();
      await page.getByText('One screen, a whole class', { exact: true }).waitFor();
      for (const grade of ['10', '11', '12']) {
        await page.getByLabel('Grade', { exact: true }).selectOption(grade);
        await page.getByRole('status').filter({ hasText: '1 activity available' }).waitFor();
        const link = page.getByRole('link', { name: 'Open PhET simulation' });
        assert.match(await link.getAttribute('href'), /^https:\/\/phet\.colorado\.edu\/en\/simulations\//);
        assert.equal(await link.getAttribute('target'), '_blank');
      }
      const notes = 'Compare strength at equal concentration.';
      await page.getByLabel('My notes (this visit only)').fill(notes);
      const downloadEvent = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download text worksheet with my notes' }).click();
      const download = await downloadEvent;
      const stream = await download.createReadStream(); const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const text = Buffer.concat(chunks).toString('utf8');
      assert.ok(text.includes(notes)); assert.ok(text.includes('Classroom mode'));
      assert.ok(text.includes('do not replace prescribed physical practical work'));
      await page.getByText('Show explanation after trying', { exact: true }).click();
      await page.getByText('No. Concentration describes', { exact: false }).waitFor();
      await page.getByLabel('Search topic').fill('not-a-topic');
      await page.getByText('No PhET activities match these filters.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
      await page.getByRole('button', { name: 'Grade 10: Explore transverse waves', exact: true }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at ' + width);
      await page.screenshot({ path: '/tmp/smartbridge-stem-' + width + '.png', fullPage: true });
    }
    // Read-only classroom mode does not invoke tutor verification or alter roles.
    assert.equal(profile.role, 'student');
    assert.equal(externalRequests, 0, 'No external simulation loaded before explicit launch');
    assert.deepEqual(errors, []);
    await page.goto(base + '/student-dashboard?section=simulations');
    await page.getByRole('heading', { name: 'Virtual STEM Lab', exact: true }).waitFor();
    profile.role = 'sace_tutor';
    await page.goto(base + '/stem-lab/series-circuits');
    await page.getByRole('link', {name:'Set this circuit quiz for a learner'}).click();
    await page.getByLabel('Assigned learner').selectOption('fixture-learner');
    await page.getByLabel('Opening time').fill('2031-01-01T10:00');
    await page.getByLabel('Due date').fill('2031-02-01T10:00');
    await page.getByRole('button', {name:'Save draft'}).click();
    await page.getByText(/Draft created and sent for admin review/).waitFor();
    assert.equal(assessmentDraft.status, 'draft');
    assert.equal(assessmentDraft.kind, 'quiz');
    assert.equal(assessmentDraft.questions.length, 3);
    assert.equal(assessmentDraft.student_id, 'fixture-learner');
    assert.equal(assessmentDraft.max_marks, 9);
    await page.goto(base + '/tutor-dashboard/quiz-builder');
    for (const [secondAnswer,expected] of [['3 V',2],['6 V',1]]) {
      await page.getByRole('button',{name:'Start',exact:true}).click();
      await page.getByLabel('Half',{exact:true}).check();
      await page.getByLabel(secondAnswer,{exact:true}).check();
      await page.getByRole('button',{name:'Submit Quiz'}).click();
      await page.getByText(expected+'/2',{exact:true}).waitFor();
      await page.getByText('Quiz result saved!',{exact:true}).first().waitFor();
      await page.waitForFunction(()=>!document.querySelector('.animate-spin'));
      assert.equal(scores.at(-1).score,expected);
      assert.equal(scores.at(-1).percentage,expected*50);
      await page.getByRole('button',{name:'Close Quiz'}).click();
    }
    console.log('STEM lab: auth redirect, non-tutor classroom mode, three grades, filters, worksheet download, notes, explanations, dashboard access and mobile/desktop verified.');
  } finally { if (browser) await browser.close(); server.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
