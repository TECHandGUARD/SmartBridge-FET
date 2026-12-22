const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');

const base = 'http://127.0.0.1:5197';
const backend = 'https://smartbridge-test.supabase.co';
const parent = {
  id: '00000000-0000-4000-8000-000000001101', email: 'parent@example.invalid',
  role: 'parent', is_active: true, onboarding_complete: true, full_name: 'Fixture Parent',
};
const learnerId = '00000000-0000-4000-8000-000000001102';
const auth = { id: parent.id, email: parent.email, user_metadata: {}, aud: 'authenticated', role: 'authenticated' };
const session = {
  access_token: 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ sub: auth.id, exp: 4102444800, role: auth.role })).toString('base64url') + '.test',
  refresh_token: 'fixture-only', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: auth,
};

(async () => {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5197', '--strictPort'], {
    env: { ...process.env, VITE_SUPABASE_URL: backend, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }, stdio: 'ignore',
  });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 150; i++) {
      try { ready = (await fetch(base)).ok; if (ready) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'isolated test server started');
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      let linkStatus = 'approved';
      let reportReads = 0;
      await context.route(backend + '/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        let data = [];
        if (url.pathname === '/auth/v1/token') data = session;
        if (url.pathname === '/auth/v1/user') data = auth;
        if (url.pathname === '/rest/v1/users') data = request.headers().accept?.includes('vnd.pgrst.object') ? parent : [parent];
        if (url.pathname === '/rest/v1/subscriptions') data = [{ id: 'fixture-paid', status: 'active', end_date: '2099-12-31' }];
        if (url.pathname.endsWith('/rpc/get_parent_links')) data = [{
          id: 'fixture-link', parent_id: parent.id, parent_email: parent.email,
          student_id: learnerId, student_email: 'learner@example.invalid', status: linkStatus,
        }];
        if (url.pathname === '/rest/v1/study_progress') {
          reportReads++;
          assert.equal(url.searchParams.get('student_id'), 'eq.' + learnerId);
          data = [{ subject: 'History', study_sessions: 6 }, { subject: 'Mathematics', study_sessions: 1 }];
        }
        if (url.pathname === '/rest/v1/quiz_results') {
          assert.equal(url.searchParams.get('student_id'), 'eq.' + learnerId);
          data = [{ id: 'fixture-quiz', subject: 'Mathematics', percentage: 0, score: 0, total_questions: 5, created_at: '2026-12-01' }];
        }
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
      });
      const page = await context.newPage();
      await page.goto(base + '/login');
      await page.getByPlaceholder('Email address').fill(parent.email);
      await page.getByPlaceholder('Password', { exact: true }).fill('fixture-only-password');
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await page.waitForURL('**/parent-dashboard');
      await page.goto(base + '/parent-dashboard?section=progress');
      await page.getByRole('heading', { name: 'Practice by subject' }).waitFor();
      await page.getByText('6 recorded study sessions', { exact: true }).waitFor();
      await page.getByText('No scored quizzes yet', { exact: true }).waitFor();
      await page.getByText('0% average across 1 recent quiz', { exact: true }).waitFor();
      assert.equal(await page.getByText('Subject Mastery', { exact: true }).count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const priorReads = reportReads;
      linkStatus = 'revoked';
      await page.reload();
      await page.getByText('Reports become available after the learner approves your request.', { exact: true }).waitFor();
      await page.getByText('revoked', { exact: true }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Practice by subject' }).count(), 0);
      assert.equal(reportReads, priorReads);
      await context.close();
      console.log('PASS: signed-in parent practice evidence, no invented scores, revoked link hides report', width);
    }
  } finally { await browser?.close(); server.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
