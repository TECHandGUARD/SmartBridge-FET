const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const quizzes = JSON.parse(readFileSync('db/seeds/practice-20261021/quizzes.json'));
const bursaries = JSON.parse(readFileSync('db/seeds/practice-20261021/bursaries.json'));
const dates = JSON.parse(readFileSync('db/seeds/practice-20261021/nbt-dates.json'));
const todayInSouthAfrica = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const expectedOpenBursaries = bursaries.filter(item => !['closed', 'suspended'].includes(item.metadata?.application_status) && item.deadline && item.deadline >= todayInSouthAfrica && (!item.metadata?.opens_on || item.metadata.opens_on <= todayInSouthAfrica)).length;
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5192';
const project = process.env.TEST_SUPABASE_PROJECT || 'smartbridge-test';

(async () => {
  const server = process.env.TEST_BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5192', '--strictPort'], { env: { ...process.env, VITE_SUPABASE_URL: 'https://smartbridge-test.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }, stdio: 'ignore' });
  let browser;
  try {
    if (server) for (let i = 0; i < 100; i++) {
      try { await fetch(base); break; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [320, 390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      const errors = [], writes = [], queries = [];
      page.on('pageerror', e => errors.push(e.message));
      const profile = { id: '00000000-0000-4000-8000-000000000101', email: 'learner@example.test', full_name: 'Test Learner', role: 'student', onboarding_complete: true, is_active: true, trial_started_at: new Date().toISOString() };
      const authUser = { id: profile.id, email: profile.email, user_metadata:{learner_study_profile:{grade:'Grade 11',subjects:['math']},full_name: profile.full_name }, role: 'authenticated', aud: 'authenticated' };
      const session = { access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAxMDEiLCJleHAiOjQxMDI0NDQ4MDAsInJvbGUiOiJhdXRoZW50aWNhdGVkIn0.test', refresh_token: 'fixture-only', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: authUser };
      await context.addInitScript(({ session, key }) => localStorage.setItem(key, JSON.stringify(session)), { session, key: `sb-${project}-auth-token` });
      let savedDates = [];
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
        if (url.pathname === '/rest/v1/quizzes') {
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
          if (request.method() === 'POST') { const body = request.postDataJSON(); assert.equal(body.metadata.tracking_only, true); assert.equal(body.metadata.official_booking_confirmed, false); savedDates = [body]; writes.push(body); }
          data = request.headers().accept?.includes('vnd.pgrst.object')?(savedDates[0]||null):savedDates;
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
      });
      await page.goto(`${base}/quiz`);
      await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).waitFor();
      await page.getByLabel('Subject *', { exact: true }).click();
      assert.equal(await page.getByRole('option').count(), 15);
      await page.getByRole('option', { name: 'isiZulu HL', exact: true }).click();
      await page.getByLabel('Grade *', { exact: true }).click();
      await page.getByRole('option', { name: 'Grade 12', exact: true }).click();
      // Term 1 must not create a quiz, result, or false success when no set exists.
      await page.getByLabel('Term *', { exact: true }).click();
      await page.getByRole('option', { name: 'Term 1', exact: true }).click();
      await page.getByText('Term 1 practice availability.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Start Quiz', exact: true }).click();
      await page.getByRole('status').filter({ hasText: 'No published practice quiz is available' }).waitFor();
      assert.equal(writes.length, 0);
      assert.equal(await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).count(), 1);
      assert.equal(JSON.parse(queries.at(-1).searchParams.get('metadata').replace('cs.', '')).term, 1);
      await page.getByRole('link', { name: 'Browse official curriculum references', exact: true }).waitFor();
      await page.getByRole('radio', { name: /Set B/ }).check();
      assert.equal(await page.getByRole('status').filter({ hasText: 'No published practice quiz is available' }).count(), 0);
      await page.getByRole('button', { name: 'Start Quiz', exact: true }).click();
      await page.getByRole('status').filter({ hasText: 'No published practice quiz is available' }).waitFor();
      assert.equal(writes.length, 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

      // Updated curriculum link is separate from the historical quiz metadata.
      await page.getByLabel('Subject *', { exact: true }).click();
      await page.getByRole('option', { name: 'Physical Sciences', exact: true }).click();
      await page.getByLabel('Grade *', { exact: true }).click();
      await page.getByRole('option', { name: 'Grade 11', exact: true }).click();
      await page.getByText('Grade 11 Physical Sciences: 2027 guidance.', { exact: true }).waitFor();
      assert.match(await page.getByRole('link', { name: 'Read the current Grade 11 Physical Sciences teaching plan', exact: true }).getAttribute('href'), /2027%20ATPs/);
      await page.getByLabel('Subject *', { exact: true }).click();
      await page.getByRole('option', { name: 'isiZulu HL', exact: true }).click();
      await page.getByLabel('Grade *', { exact: true }).click();
      await page.getByRole('option', { name: 'Grade 12', exact: true }).click();
      await page.getByLabel('Term *', { exact: true }).click();
      await page.getByRole('option', { name: 'Term 3', exact: true }).click();
      await page.getByRole('radio', { name: /Set B/ }).check();
      await page.getByRole('button', { name: 'Start Quiz', exact: true }).click();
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
      // At the smallest viewport verify actionable remedial feedback, not just full marks.
      if (width === 320) {
        const missed = setA.questions[0];
        const wrongIndex = missed.options.map((option, index) => ({ option, index }))
          .filter(({ index }) => index !== missed.correct_index)
          .sort((a, b) => b.option.length - a.option.length)[0].index;
        for (const [index, question] of setA.questions.entries()) {
          await page.getByRole('button', { name: question.options[index === 0 ? wrongIndex : question.correct_index], exact: true }).click();
          await page.getByText(question.explanation, { exact: true }).waitFor();
          await page.getByRole('button', { name: /Next Question|See Results/ }).click();
        }
        await page.getByText(`${setA.questions.length - 1} out of ${setA.questions.length} correct`, { exact: true }).waitFor();
        await page.getByText('Your next revision step', { exact: true }).waitFor();
        const revision = page.getByText('Rework the questions you missed before retrying. Write each step and compare your reasoning with the explanation.', { exact: true });
        const answerReview = page.locator('div.rounded-xl.border.p-4').filter({ has: page.getByText(`1. ${missed.question}`, { exact: true }) });
        assert.equal(await answerReview.count(), 1);
        const feedback = answerReview.locator('p').filter({ hasText: 'Your answer:' });
        assert.ok((await feedback.innerText()).includes(`Your answer: ${missed.options[wrongIndex]}`));
        assert.ok((await feedback.innerText()).includes(`Correct: ${missed.options[missed.correct_index]}`));
        const explanation = answerReview.getByText(missed.explanation, { exact: true });
        const back = page.getByRole('button', { name: 'Back to Quiz Hub', exact: true });
        for (const target of [revision, feedback, explanation, back]) {
          await target.scrollIntoViewIfNeeded();
          assert.ok(await target.isVisible());
          const box = await target.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1, 'Remedial feedback must fit the viewport');
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(writes[1].quiz_id, setA.id);
        assert.equal(writes[1].student_id, profile.id);
        await page.screenshot({ path: '/tmp/quiz-remedial-feedback-320.png', fullPage: true });
        await back.click();
        await page.getByRole('heading', { name: 'Practice Quiz', exact: true }).waitFor();
        console.log('PASS 320px: missed answer, explicit correction, explanation, revision step and return to hub fit the viewport');
      }
      await page.goto(`${base}/bursaries`);
      await page.getByRole('heading', { name: 'Find funding for your future.' }).waitFor();
      await page.getByRole('heading',{name:'Applied for 2027 funding or study?',exact:true}).waitFor();
      assert.equal(await page.getByRole('link',{name:'Open myNSFAS',exact:true}).getAttribute('href'),'https://my.nsfas.org.za/');
      assert.equal(await page.getByRole('link',{name:'CAS status',exact:true}).getAttribute('href'),'https://www.cas.ac.za/');
      if(todayInSouthAfrica<='2027-01-10')await page.getByText(/15 days from their individual result/).waitFor();
      await page.getByRole('status').filter({ hasText: '8 funding opportunities' }).waitFor();
      await page.getByLabel('Application status').selectOption('Open');
      await page.getByRole('status').filter({ hasText: `${expectedOpenBursaries} funding opportunities` }).waitFor();
      await page.getByLabel('Application status').selectOption('Suspended');
      await page.getByRole('heading', { name: /SAAFoST Foundation Undergraduate Bursary/ }).waitFor();
      await page.getByText('Applications are suspended. Check the provider’s official notice for updates.', { exact: true }).waitFor();
      assert.equal(await page.getByRole('link', { name: /Apply on the official site/ }).count(), 0);
      await page.getByLabel('Application status').selectOption('all');
      await page.getByLabel('Search bursaries').fill('Funza');
      await page.getByText(/Returning bursars:/).waitFor();
      await page.getByLabel('Search bursaries').fill('');
      await page.getByLabel('Application status').selectOption('Closed');
      assert.equal(await page.getByRole('link', { name: /Apply on the official site/ }).count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: `/tmp/practice-bursaries-${width}.png`, fullPage: true });

      await page.goto(`${base}/opportunities`);
      await page.getByRole('heading',{name:'Applied for 2027 funding or study?',exact:true}).waitFor();
      await page.getByRole('tab',{name:'My Applications',exact:true}).click();
      await page.getByRole('heading',{name:'SmartBridge APS & admissions planning'}).waitFor();
      const countBeforeMarks=writes.length;
      await page.getByLabel('Home Language',{exact:true}).fill('80');
      await page.getByText('1 of 6 academic marks entered',{exact:true}).waitFor();
      assert.equal(await page.getByText('NSC-level total',{exact:true}).count(),0,'No result for partial marks');
      await page.getByLabel('First Additional Language',{exact:true}).fill('70');
      await page.getByLabel('Mathematics',{exact:true}).fill('60');
      await page.getByLabel('Elective subject 1',{exact:true}).fill('50');
      await page.getByLabel('Elective subject 2',{exact:true}).fill('40');
      await page.getByLabel('Elective subject 3',{exact:true}).fill('0');
      await page.getByText('26 / 42',{exact:true}).waitFor();
      await page.getByText('300 / 600',{exact:true}).waitFor();
      await page.getByLabel('Life Orientation (optional reference)',{exact:true}).fill('100');
      await page.getByText('26 / 42',{exact:true}).waitFor();
      assert.equal(writes.length,countBeforeMarks);
      await page.getByLabel('Mathematics subject',{exact:true}).selectOption('Mathematical Literacy');
      await page.getByText('5 of 6 academic marks entered',{exact:true}).waitFor();
      assert.equal(await page.getByText('26 / 42',{exact:true}).count(),0);
      await page.getByRole('button',{name:'Clear marks',exact:true}).click();
      await page.getByText('0 of 6 academic marks entered',{exact:true}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log('PASS: private APS planning, partial marks withheld, 0% counted, LO excluded, maths selection reset and no mark transmission');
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
      assert.equal(queries.length, 4);
      console.log(`PASS ${width}px: exact term and language, explanations, owned result, source link, open/closed funding, official NBT deadlines and honest planner save`);
      await context.close();
    }
  } finally { await browser?.close(); server?.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
