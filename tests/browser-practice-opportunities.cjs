const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const quizzes = JSON.parse(readFileSync('db/seeds/practice-20261021/quizzes.json'));
const bursaries = JSON.parse(readFileSync('db/seeds/practice-20261021/bursaries.json'));
const dates = JSON.parse(readFileSync('db/seeds/practice-20261021/nbt-dates.json'));
const pilot = JSON.parse(readFileSync('tests/fixtures/private-practice-pilot.json'));
const todayInSouthAfrica = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const expectedOpenBursaries = bursaries.filter(item => item.deadline && item.deadline >= todayInSouthAfrica && (!item.metadata?.opens_on || item.metadata.opens_on <= todayInSouthAfrica)).length;
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5192';
const project = process.env.TEST_SUPABASE_PROJECT || 'smartbridge-test';
const privateEnabled = process.env.TEST_PRIVATE_PRACTICE_DISABLED !== '1';

(async () => {
  const server = process.env.TEST_BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5192', '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: 'https://smartbridge-test.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', VITE_LEARNER_PRIVATE_PRACTICE_ENABLED: privateEnabled ? 'true' : 'false' }, stdio: 'ignore' });
  let browser;
  try {
    if (server) for (let i = 0; i < 100; i++) {
      try { await fetch(base); break; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      const errors = [], writes = [], queries = [];
      page.on('pageerror', e => errors.push(e.message));
      const profile = { id: '00000000-0000-4000-8000-000000000101', email: 'learner@example.test', full_name: 'Test Learner', role: 'student', onboarding_complete: true, is_active: true, trial_started_at: new Date().toISOString() };
      const authUser = { id: profile.id, email: profile.email, user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name: profile.full_name }, role: 'authenticated', aud: 'authenticated' };
      const session = { access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEiLCJleHAiOjQxMDI0NDQ4MDAsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.test', refresh_token: 'fixture-only', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: authUser };
      await context.addInitScript(({ session, key }) => localStorage.setItem(key, JSON.stringify(session)), { session, key: `sb-${project}-auth-token` });
      let savedDates = [];
      let nextQuizResponse = null;
      await context.route('**/*', route => {
        const host = new URL(route.request().url()).hostname;
        return host === new URL(base).hostname || host.endsWith('.supabase.co') ? route.continue() : route.abort();
      });
      await context.route('https://*.supabase.co/**', async route => {
        const request = route.request(), url = new URL(request.url());
        let data = [];
        if (url.pathname === '/auth/v1/user') data = authUser;
        if (url.pathname === '/auth/v1/token') data = session;
        if (url.pathname === '/rest/v1/users') data = request.headers().accept?.includes('vnd.pgrst.object') ? profile : [profile];
        if (url.pathname === '/rest/v1/rpc/my_feature_access') data = [{ feature_key: 'opportunities', is_enabled: true }];
        if (url.pathname === '/functions/v1/generate-quiz') {
          const body = request.postDataJSON();
          if (body.topic === 'Fixture missing evidence') {
            return route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: 'No verified source for this topic.' }) });
          }
          const sample = pilot.find(row => row.subject === body.subject);
          assert.ok(sample);
          assert.deepEqual(body, { subject: sample.subject, grade: 'Grade 10', topic: sample.topic, question_count: 3, mode: 'private_practice' });
          const basis = sample.subject === 'Mathematics' ? 'official_dbe_web' : 'indexed_caps';
          data = { mode: 'private_practice', basis, resources_used: [{ title: 'DBE curriculum reference', ...(basis === 'official_dbe_web' ? { url: 'https://www.education.gov.za/curriculum.pdf' } : { page: 2 }) }], questions: Array.from({length:3}, (_, n) => ({
            question: n === 0 ? sample.question : 'Fixture-only question ' + (n + 1), options: sample.options, correct_index: 0,
            explanation: sample.explanation, source_indices: [1],
          })), transfer_task: sample.transfer };
        }
        if (url.pathname === '/rest/v1/quizzes') {
          if (nextQuizResponse === 'error') {
            nextQuizResponse = null;
            return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'Fixture unavailable' }) });
          }
          if (nextQuizResponse === 'missing') {
            nextQuizResponse = null;
            return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
          }
          queries.push(url);
          assert.equal(url.searchParams.get('is_published'), 'eq.true');
          assert.equal(url.searchParams.get('quiz_type'), 'eq.practice');
          const { term, set_id } = JSON.parse(url.searchParams.get('metadata').replace('cs.', ''));
          assert.ok(['A', 'B'].includes(set_id));
          data = quizzes.filter(q => `eq.${q.subject}` === url.searchParams.get('subject') && `eq.${q.grade}` === url.searchParams.get('grade') && q.metadata.term === term && q.metadata.set_id === set_id);
        }
        if (url.pathname === '/rest/v1/quiz_results' && request.method() === 'POST') { const body = request.postDataJSON(); writes.push(body); data = { ...body, id: 'fixture-result' }; }
        if (url.pathname === '/rest/v1/bursaries') data = bursaries;
        if (url.pathname === '/rest/v1/nbt_test_dates') data = dates;
        if (url.pathname === '/rest/v1/nbt_registrations') {
          if (request.method() === 'POST') { const body = request.postDataJSON(); assert.equal(body.metadata.tracking_only, true); assert.equal(body.metadata.official_booking_confirmed, false); savedDates = [{ ...body, id: 'fixture-nbt-plan' }]; writes.push(body); }
          data = savedDates;
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
      });
      await page.goto(`${base}/quiz`);
      await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).waitFor();
      if (privateEnabled) {
      const attemptRequests = [];
      context.on('request', request => { if (request.postData()?.includes('Private fixture attempt')) attemptRequests.push(request.url()); });
      for (const sample of pilot) {
        await page.getByRole('button', { name: 'Make a private AI quiz', exact: true }).click();
        await page.getByLabel('AI practice grade', { exact: true }).selectOption('Grade 10');
        await page.getByLabel('AI practice subject', { exact: true }).selectOption(sample.subject);
        await page.getByPlaceholder('e.g. factorising trinomials').fill(sample.topic);
        await page.getByRole('button', { name: 'Generate private quiz', exact: true }).click();
        await page.getByText(sample.subject === 'Mathematics' ? /official DBE website/ : /indexed CAPS material/).waitFor();
        assert.equal(await page.getByText(sample.explanation, { exact: true }).count(), 0);
        for (let index = 0; index < 3; index++) {
          await page.getByRole('button', { name: sample.options[index === 1 ? 1 : 0], exact: true }).click();
          await page.getByText(sample.explanation, { exact: true }).waitFor();
          await page.getByRole('button', { name: index === 2 ? 'See private quiz result' : 'Next AI practice question', exact: true }).click();
        }
        await page.getByRole('status').filter({ hasText: '2 of 3 correctly' }).waitFor();
        const task = page.getByText(sample.transfer.prompt, { exact: true });
        await task.waitFor();
        if (sample.subject === 'isiXhosa HL') assert.equal(await task.getAttribute('lang'), 'xh');
        const reveal = page.getByRole('button', { name: 'Show a worked example' });
        assert.ok(await reveal.isDisabled());
        assert.equal(await page.getByText(sample.transfer.sample_answer, { exact: true }).count(), 0);
        if (sample.subject === 'isiXhosa HL') await page.getByRole('checkbox', { name: 'I tried it on paper' }).check();
        else await page.getByLabel('Your working or explanation').fill('Private fixture attempt');
        await reveal.click();
        await page.getByText(sample.transfer.sample_answer, { exact: true }).waitFor();
        await page.getByText(sample.transfer.criteria[0], { exact: true }).waitFor();
        assert.equal(writes.length, 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.getByRole('button', { name: 'Back to published quizzes', exact: true }).click();
      }
      assert.deepEqual(attemptRequests, []);
      console.log('PASS private transfer pilot: four subjects, no automatic or remote marking, example hidden until attempt', width);

      await page.getByRole('button', { name: 'Make a private AI quiz', exact: true }).click();
      assert.ok(await page.getByRole('heading', { name: 'Make a private practice quiz', exact: true }).evaluate(node => document.activeElement === node));
      await page.getByLabel('AI practice grade', { exact: true }).selectOption('Grade 10');
      await page.getByLabel('AI practice subject', { exact: true }).selectOption('History');
      await page.getByPlaceholder('e.g. factorising trinomials').fill('Fixture missing evidence');
      await page.getByRole('button', { name: 'Generate private quiz', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'No verified source' }).waitFor();
      await page.getByRole('button', { name: 'Open published quizzes for this grade and subject' }).click();
      assert.ok(await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).evaluate(node => document.activeElement === node));
      assert.equal(await page.getByLabel('Subject *', { exact: true }).innerText(), 'History');
      assert.equal(await page.getByLabel('Grade *', { exact: true }).innerText(), 'Grade 10');
      await page.reload();
      await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).waitFor();
      } else {
        assert.equal(await page.getByRole('button', { name: 'Make a private AI quiz', exact: true }).count(), 0);
      }
      assert.equal(await page.getByLabel('Subject *', { exact: true }).innerText(), 'Mathematics');
      assert.equal(await page.getByLabel('Grade *', { exact: true }).innerText(), 'Grade 11');
      await page.getByLabel('Subject *', { exact: true }).click();
      assert.equal(await page.getByRole('option').count(), 15);
      await page.getByRole('option', { name: 'isiZulu HL', exact: true }).click();
      await page.getByLabel('Grade *', { exact: true }).click();
      await page.getByRole('option', { name: 'Grade 12', exact: true }).click();
      await page.getByLabel('Term *', { exact: true }).click();
      await page.getByRole('option', { name: 'Term 3', exact: true }).click();
      await page.getByRole('radio', { name: /Set B/ }).check();
      const start = page.getByRole('button', { name: 'Start Quiz', exact: true });
      nextQuizResponse = 'missing';
      await start.click();
      await page.getByText('No published quiz for Grade 12 isiZulu HL, Term 3, Set B.', { exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Browse study guides' }).getAttribute('href'), '/learn');
      nextQuizResponse = 'error';
      await start.click();
      await page.getByRole('alert').filter({ hasText: 'Your choices are still selected' }).waitFor();
      assert.ok(await page.getByRole('radio', { name: /Set B/ }).isChecked());
      await start.click();
      const quiz = quizzes.find(q => q.subject === 'isiZulu HL' && q.grade === 'Grade 12' && q.metadata.term === 3 && q.metadata.set_id === 'B');
      await page.getByText(quiz.questions[0].question, { exact: true }).waitFor();
      assert.equal(await page.locator('[lang="zu"]').count(), 1);
      assert.ok(await page.locator('blockquote').innerText());
      for (const question of quiz.questions) {
        await page.getByRole('button', { name: question.options[question.correct_index], exact: true }).click();
        await page.getByText(question.explanation, { exact: true }).waitFor();
        await page.getByRole('button', { name: /Next Question|See Results/ }).click();
      }
      await page.getByText('5 out of 5 correct', { exact: true }).waitFor();
      assert.equal(writes[0].metadata.term, 3);
      assert.equal(writes[0].metadata.set_id, 'B');
      await page.getByRole('heading', { name: 'Your cognitive-level feedback' }).waitFor();
      await page.screenshot({ path: `/tmp/quiz-feedback-${width}.png`, fullPage: true });
      assert.equal(writes[0].student_id, profile.id);
      assert.equal(writes[0].quiz_id, quiz.id);
      await page.getByRole('link', { name: 'View the official grade ATP' }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      await page.getByRole('button', { name: 'Try Another' }).click();
      assert.equal(await page.getByLabel('Subject *', { exact: true }).innerText(), 'isiZulu HL');
      assert.equal(await page.getByLabel('Grade *', { exact: true }).innerText(), 'Grade 12');
      await page.getByLabel('Subject *', { exact: true }).click();
      await page.getByRole('option', { name: 'isiZulu HL', exact: true }).click();
      await page.getByLabel('Grade *', { exact: true }).click();
      await page.getByRole('option', { name: 'Grade 12', exact: true }).click();
      await page.getByRole('radio', { name: /Set A/ }).check();
      await page.screenshot({ path: `/tmp/quiz-sets-${width}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Start Quiz', exact: true }).click();
      const setA = quizzes.find(q => q.subject === 'isiZulu HL' && q.grade === 'Grade 12' && q.metadata.term === 3 && q.metadata.set_id === 'A');
      await page.getByText(setA.questions[0].question, { exact: true }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${base}/bursaries`);
      await page.getByRole('heading', { name: 'Find funding for your future.' }).waitFor();
      await page.getByRole('status').filter({ hasText: '8 funding opportunities' }).waitFor();
      await page.getByLabel('Application status').selectOption('Open');
      await page.getByRole('status').filter({ hasText: `${expectedOpenBursaries} funding opportunities` }).waitFor();
      await page.getByLabel('Search bursaries').fill('Funza');
      await page.getByText(/Returning bursars:/).waitFor();
      await page.getByLabel('Search bursaries').fill('');
      await page.getByLabel('Application status').selectOption('Closed');
      assert.equal(await page.getByRole('link', { name: /Apply on the official site/ }).count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `/tmp/practice-bursaries-${width}.png`, fullPage: true });

      await page.goto(`${base}/opportunities`);
      await page.getByRole('tab', { name: 'NBT Schedule' }).click();
      await page.getByRole('button', { name: /Details for .*Jan 2027/ }).waitFor();
      await page.getByText(/6 Dec 2026/).waitFor();
      await page.getByText('14 Dec 2026', { exact: true }).waitFor();
      await page.getByText(/^0?1 Feb 2027$/).waitFor();
      await page.getByText(/^0?8 Feb 2027$/).waitFor();
      await page.getByRole('button', { name: /Details for .*Jan 2027/ }).click();
      await page.getByRole('button', { name: 'Save to my planner', exact: true }).click();
      await page.getByText('In your planner', { exact: true }).waitFor();
      await page.getByRole('button', { name: /Details for .*Jan 2027/ }).click();
      await page.getByText(/Saving here does not book a test/).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Register Now', exact: true }).count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      assert.equal(queries.length, 2);
      console.log(`PASS ${width}px: exact term and language, explanations, owned result, source link, open/closed funding, official NBT deadlines and honest planner save`);
      await context.close();
    }
  } finally { await browser?.close(); server?.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
