// End-to-end check of the whole flow in a real browser: closed sign-in, a refused clip, an upload
// that drops a part and resumes, the queue, the stub worker, results in step with the video, the
// "ready" email, the training opt-in, and deleting a clip.
//
// Needs: Playwright with Chromium (npm i -D playwright && npx playwright install chromium), ffmpeg,
// Python 3, and the dev server started with the owner allowed and a matching APP_URL:
//   APP_URL=http://localhost:3100 ALLOWED_EMAILS=owner@example.com npx next dev -p 3100
//   node scripts/e2e-flow.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3100';
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'aimstrat-e2e-'));
process.env.REPO = process.env.REPO || path.resolve(__dirname, '..');
fs.mkdirSync(SP + '/clips'); fs.mkdirSync(SP + '/shots');
const ff = (args, out) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', args, '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '14M', SP + '/clips/' + out]);
ff('testsrc2=duration=12:size=1280x720:rate=60', 'my_clip.mp4');
ff('testsrc2=duration=8:size=640x360:rate=60', 'small.mp4');
const log = (...a) => console.log('•', ...a);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });

  // 1. closed: a stranger gets no link
  await p.goto(BASE + '/sign-in');
  log('sign-in page ->', new URL(p.url()).pathname);
  await p.fill('#email', 'stranger@example.com');
  await p.click('button[type=submit]');
  await p.getByText('Check your inbox').waitFor();
  await p.goto(BASE + '/dev/outbox');
  log('outbox links after stranger:', await p.locator('[data-testid=outbox-link]').count());

  // 2. the owner signs in
  await p.goto(BASE + '/sign-in');
  await p.fill('#email', 'owner@example.com');
  await p.click('button[type=submit]');
  await p.getByText('Check your inbox').waitFor();
  await p.goto(BASE + '/dev/outbox');
  const link = await p.locator('[data-testid=outbox-link]').first().getAttribute('href');
  await p.goto(link);
  await p.waitForURL('**/my-aim');
  log('owner signed in ->', new URL(p.url()).pathname);
  await p.goto(BASE + '/upload');

  // 3. a clip that is too small is refused in the browser
  await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/small.mp4');
  await p.getByText("can't be analysed").waitFor();
  log('small clip refused:', (await p.locator('div[role=alert].rounded-lg').innerText()).replace(/\s+/g, ' ').slice(0, 120));

  // 4. upload with a dropped part, then resume by choosing the file again
  let fails = 0;
  await p.route('**/api/storage/part?*', async route => {
    const n = new URL(route.request().url()).searchParams.get('n');
    if (n === '3') { fails++; return route.abort('connectionreset'); }
    return route.continue();
  });
  await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/my_clip.mp4');
  await p.getByText('Choose the same file again').waitFor({ timeout: 120000 });
  log('part 3 blocked', fails, 'times; upload stopped with resume hint');
  await p.unroute('**/api/storage/part?*');
  await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/my_clip.mp4');
  await p.getByText('resumed').waitFor({ timeout: 30000 }).then(() => log('resumed: yes')).catch(() => log('resumed label not seen'));
  await p.waitForURL('**/clips/*', { timeout: 120000 });
  const clipUrl = p.url();
  await p.getByText('Waiting for a GPU').waitFor();
  log('queued at', new URL(clipUrl).pathname);
  await p.screenshot({ path: SP + '/shots/app-queued.png' });

  // 5. the stub worker does the job; the page updates by itself
  const out = execFileSync(process.platform === 'win32' ? 'py' : 'python3', [process.env.REPO + '/worker/stub_worker.py', '--url', BASE, '--once', '--stage-seconds', '0.6']).toString();
  log('worker:', out.trim().split('\n').join(' | '));
  await p.getByText('Test result.').waitFor({ timeout: 30000 });
  log('results shown without reload');
  const vid = p.locator('video');
  await vid.evaluate(v => new Promise(r => v.readyState >= 1 ? r() : v.addEventListener('loadedmetadata', r, { once: true })));
  log('video duration', await vid.evaluate(v => v.duration.toFixed(2)));
  await p.getByRole('button', { name: 'Play fight 1' }).click();
  await p.waitForTimeout(1500);
  log('video time after Play fight 1:', await vid.evaluate(v => v.currentTime.toFixed(2)));
  await p.screenshot({ path: SP + '/shots/app-results.png', fullPage: true });

  // 6. list, settings, email
  await p.goto(BASE + '/my-aim');
  await p.screenshot({ path: SP + '/shots/app-clips.png', fullPage: true });
  await p.goto(BASE + '/dev/outbox');
  log('outbox subjects:', (await p.locator('li .font-medium').allInnerTexts()).join(' / '));
  await p.goto(BASE + '/settings');
  await p.locator('input[name=trainingOptIn]').check();
  await p.click('text=Save');
  await p.waitForTimeout(800);
  await p.reload();
  log('opt-in saved:', await p.locator('input[name=trainingOptIn]').isChecked());

  // 7. delete the clip
  p.on('dialog', d => d.accept());
  await p.goto(clipUrl);
  await p.getByRole('button', { name: 'Delete clip' }).click();
  await p.waitForURL(BASE + '/my-aim');
  log('after delete, clips listed:', await p.locator('a[href^="/clips/"]').count());
  log('storage objects left:', fs.readdirSync(process.env.REPO + '/.data/storage/objects', { recursive: true }).filter(f => f.endsWith('.mp4')).length);

  log('page errors (5 connection resets are the dropped part):', errs.length, errs.map(e => e.slice(0, 160)));
  log('screenshots in', SP + '/shots');
  await b.close();
})().catch(e => { console.error('E2E FAILED', e); process.exit(1); });
