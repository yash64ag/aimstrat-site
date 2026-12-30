// End-to-end check of the whole flow in a real browser: closed sign-in, a refused clip, an upload
// that drops a part and resumes, the queue, the stub worker, the report and the clip's results in
// step with the video, the "ready" email, the training opt-in, and deleting a clip. Then several
// clips at once, one more right after, and a folder, all read into one report.
//
// Needs: Playwright with Chromium (npm i -D playwright && npx playwright install chromium), ffmpeg,
// Python 3, and the dev server started with the owner allowed and a matching APP_URL:
//   APP_URL=http://localhost:3100 ADMIN_EMAILS=owner@example.com npx next dev -p 3100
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
fs.mkdirSync(SP + '/clips/batch'); fs.mkdirSync(SP + '/clips/folder');
for (const n of ['a_first.mp4', 'b_second.mp4', 'c_third.mp4', 'd_later.mp4']) ff('testsrc2=duration=6:size=1280x720:rate=60', 'batch/' + n);
for (const n of ['clip_1.mp4', 'clip_2.mp4']) ff('testsrc2=duration=6:size=1280x720:rate=30', 'folder/' + n);
fs.writeFileSync(SP + '/clips/folder/notes.txt', 'not a clip');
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
  await p.getByText('Email me a sign-in link instead').click();
  await p.fill('#email', 'stranger@example.com');
  await p.click('button[type=submit]');
  await p.getByText('Check your inbox').waitFor();
  await p.goto(BASE + '/dev/outbox');
  log('outbox links after stranger:', await p.locator('[data-testid=outbox-link]').count());

  // 2. the owner signs in
  await p.goto(BASE + '/sign-in');
  await p.getByText('Email me a sign-in link instead').click();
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
  const refused = p.locator('[data-testid=upload-row][data-state=refused]');
  await refused.waitFor();
  log('small clip refused:', (await refused.innerText()).replace(/\s+/g, ' ').slice(0, 140));
  await refused.getByRole('button', { name: 'Remove' }).click();

  // 4. upload with a dropped part, then resume by choosing the file again
  let fails = 0;
  await p.route('**/api/storage/part?*', async route => {
    const n = new URL(route.request().url()).searchParams.get('n');
    if (n === '3') { fails++; return route.abort('connectionreset'); }
    return route.continue();
  });
  await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/my_clip.mp4');
  await p.getByText('Retry to continue where it stopped').waitFor({ timeout: 120000 });
  log('part 3 blocked', fails, 'times; upload stopped with a Retry');
  await p.unroute('**/api/storage/part?*');
  await p.getByRole('button', { name: 'Retry' }).click();
  await p.getByText('resumed').waitFor({ timeout: 30000 }).then(() => log('resumed: yes')).catch(() => log('resumed label not seen'));
  await p.locator('[data-testid=upload-row][data-state=queued]').waitFor({ timeout: 120000 });
  log('queued; the page stayed on', new URL(p.url()).pathname);
  await p.screenshot({ path: SP + '/shots/app-queued.png' });

  // 5. the stub worker does the job; the upload page follows it, then the report shows it
  const py = process.platform === 'win32' ? 'py' : 'python3';
  const out = execFileSync(py, [process.env.REPO + '/worker/stub_worker.py', '--url', BASE, '--once', '--stage-seconds', '0.6']).toString();
  log('worker:', out.trim().split('\n').join(' | '));
  await p.getByText('Your report is ready').waitFor({ timeout: 30000 });
  log('upload page says the report is ready');
  await p.getByRole('link', { name: 'See the report' }).click();
  await p.waitForURL('**/reports/*');
  const reportUrl = p.url();
  await p.getByText('Test result.').first().waitFor({ timeout: 30000 });
  log('report with one clip, opened:', await p.locator('[data-testid=report-clip]').count(), 'clip;', 'top problems listed:', await p.locator('[data-testid=top-problems] > li').count());
  const clipUrl = BASE + (await p.locator('[data-testid=open-clip-page]').getAttribute('href'));
  const vid = p.locator('video');
  await vid.evaluate(v => new Promise(r => v.readyState >= 1 ? r() : v.addEventListener('loadedmetadata', r, { once: true })));
  log('video duration', await vid.evaluate(v => v.duration.toFixed(2)));
  await p.getByRole('button', { name: 'Play fight 1' }).click();
  await p.waitForTimeout(1500);
  log('video time after Play fight 1:', await vid.evaluate(v => v.currentTime.toFixed(2)));
  // The fight timeline is the one to scrub with: press anywhere and drag; keys move the playhead.
  await vid.evaluate(v => v.pause());
  log('browser controls on the video:', await vid.evaluate(v => v.controls), '| own control bar:', await p.locator('[data-testid=player-toggle]').count());
  // Smooth scrubbing: every frame is built in the background, then dragging paints those.
  await p.waitForFunction(() => document.querySelector('[data-scrub-frames]')?.getAttribute('data-scrub-frames')?.endsWith('done'), null, { timeout: 60000 })
    .catch(() => {});
  log('scrub frames:', await p.locator('[data-testid=scrub-canvas]').first().getAttribute('data-scrub-frames'));
  const tl = p.locator('[data-testid=timeline]').first();
  const tb = await tl.boundingBox();
  const vdur = await vid.evaluate(v => v.duration);
  await p.mouse.move(tb.x + tb.width * 0.2, tb.y + tb.height / 2);
  await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(tb.x + tb.width * (0.2 + i * 0.05), tb.y + tb.height / 2); await p.waitForTimeout(16); }
  await p.mouse.up();
  await p.waitForTimeout(500);
  log('dragged the timeline from 20% to 70%: video at', Math.round((await vid.evaluate(v => v.currentTime)) / vdur * 100) + '%',
    '| quick frames painted:', await p.locator('[data-testid=scrub-canvas]').first().getAttribute('data-draws'),
    '| quick frame hidden after:', await p.locator('[data-testid=scrub-canvas]').first().evaluate(c => c.style.visibility));
  const before = await vid.evaluate(v => v.currentTime);
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(400);
  log('← moved the video back', (before - await vid.evaluate(v => v.currentTime)).toFixed(2), 's');
  await p.keyboard.press('.');
  await p.waitForTimeout(400);
  log('. stepped forward', ((await vid.evaluate(v => v.currentTime)) - before + 1).toFixed(3), 's (one frame at 60 fps is 0.017)');
  await p.getByRole('tab', { name: 'What to work on' }).first().click();
  log('What to work on tab shows its panel:', await p.locator('[data-testid=work-panel]').first().isVisible());
  await p.getByRole('tab', { name: /Fights/ }).first().click();
  await p.screenshot({ path: SP + '/shots/app-results.png', fullPage: true });

  // 6. list, settings, email
  await p.goto(BASE + '/reports');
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
  log('clip page links back to', await p.getByRole('link', { name: '← Report' }).getAttribute('href'), '(report was', new URL(reportUrl).pathname + ')');
  await p.getByRole('button', { name: 'Delete clip' }).click();
  await p.waitForURL(BASE + '/reports');
  log('after delete, clips listed:', await p.locator('a[href^="/clips/"]').count());
  log('storage objects left:', fs.readdirSync(path.resolve(process.env.REPO, process.env.LOCAL_DATA_DIR || '.data', 'storage/objects'), { recursive: true }).filter(f => f.endsWith('.mp4')).length);

  // 8. several clips at once, one more right after, and a folder: one report
  await p.goto(BASE + '/upload');
  const startNew = p.getByRole('button', { name: 'Start a new report' });
  if (await startNew.count()) await startNew.click();
  const worker = require('child_process').spawn(py, [process.env.REPO + '/worker/stub_worker.py', '--url', BASE, '--stage-seconds', '0.3', '--poll', '1'], { stdio: 'ignore' });
  try {
    await p.setInputFiles('[data-testid=clip-input]', ['a_first.mp4', 'b_second.mp4', 'c_third.mp4'].map(n => SP + '/clips/batch/' + n));
    await p.waitForTimeout(300);
    await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/batch/d_later.mp4'); // while the others upload
    await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/batch/a_first.mp4'); // the same file again
    await p.setInputFiles('[data-testid=folder-input]', SP + '/clips/folder');
    log('rows:', await p.locator('[data-testid=upload-row]').count(), '| note:', await p.locator('p[role=status]').first().innerText().catch(() => ''));
    await p.screenshot({ path: SP + '/shots/multi-uploading.png' });
    await p.getByText('Your report is ready').waitFor({ timeout: 180000 });
    log('row states:', (await p.locator('[data-testid=upload-row]').evaluateAll(els => els.map(e => e.dataset.state))).join(','));
    await p.screenshot({ path: SP + '/shots/multi-ready.png', fullPage: true });
  } finally {
    worker.kill();
  }
  await p.getByRole('link', { name: 'See the report' }).click();
  await p.waitForURL('**/reports/*');
  log('report: clips', await p.locator('[data-testid=report-clip]').count(), '| top problems', await p.locator('[data-testid=top-problems] > li').count(), '| held up', await p.locator('[data-testid=held-up] > li').count());
  await p.screenshot({ path: SP + '/shots/report.png', fullPage: true });
  await p.locator('[data-testid=toggle-clip]').nth(1).click();
  await p.locator('video').first().waitFor();
  await p.screenshot({ path: SP + '/shots/report-clip-open.png', fullPage: true });
  // The clip's own page steps through the report's clips.
  {
    const q = await ctx.newPage();
    await q.goto(BASE + (await p.locator('[data-testid=open-clip-page]').nth(1).getAttribute('href')));
    const steps = q.locator('[data-testid=clip-steps]');
    const before = (await steps.innerText()).replace(/\s+/g, ' ');
    await q.locator('[data-testid=next-clip]').click();
    await q.getByText(/Clip 3 of/).waitFor();
    const after = (await steps.innerText()).replace(/\s+/g, ' ');
    await q.locator('[data-testid=prev-clip]').click();
    await q.getByText(/Clip 2 of/).waitFor();
    log('clip page steps:', before, '→ next:', after, '→ previous: back to clip 2');
    await q.close();
  }

  // 9. report a misread fight and a missed one, then review them as the owner (ADMIN_EMAILS)
  const card = p.locator('[data-testid=report-clip]').nth(1);
  await card.locator('[data-testid=report-misread]').click();
  await card.locator('[data-kind=not_enemy]').check();
  await card.locator('[data-testid=misread-description]').fill('That was a Sova recon dart, not an enemy.');
  await p.screenshot({ path: SP + '/shots/misread-form.png', fullPage: true });
  await card.locator('[data-testid=misread-send]').click();
  await card.getByText('Reported.').waitFor();
  log('fight reported; tab flag shown:', await card.getByText('Reported.').isVisible());
  await card.locator('[data-testid=report-problem]').click();
  log('report a problem offers:', (await card.locator('[data-testid=problem-chooser] button[data-testid]').allInnerTexts()).map(t => t.split('\n')[0]).join(' / '));
  await card.locator('[data-testid=problem-missed]').click();
  await card.locator('[data-testid=misread-description]').fill('An enemy peeked from the left here.');
  await card.locator('[data-testid=misread-send]').click();
  await card.getByText('Reported, thanks.').waitFor();
  log('missed fight reported');
  await p.goto(BASE + '/admin');
  log('admin links to the bank:', await p.locator('[data-testid=admin-feedback-link]').innerText());
  await p.goto(BASE + '/admin/feedback');
  log('bank items to review:', await p.locator('[data-testid=bank-item]').count());
  await p.screenshot({ path: SP + '/shots/feedback-bank.png', fullPage: true });
  await p.locator('[data-testid=bank-item]').first().locator('[data-testid=bank-approved]').click();
  await p.waitForTimeout(1000);
  log('after approving one, to review:', await p.locator('[data-testid=bank-item]').count());
  const exported = await p.evaluate(async () => (await (await fetch('/api/admin/feedback/export')).json()).points);
  log('training points exported:', exported.length, exported[0] ? exported[0].kinds.join(',') + ' | ' + exported[0].description : '');
  await p.goto(BASE + '/dev/outbox');
  log('newest email:', (await p.locator('li .font-medium').first().innerText()));
  await p.goto(BASE + '/reports');
  log('my reports lists reports:', await p.locator('main a[href^="/reports/"]').count(), '| clips:', await p.locator('main a[href^="/clips/"]').count());
  await p.goto(BASE + '/my-aim');
  log('my aim lists reports:', await p.locator('main a[href^="/reports/"]').count(), '(they moved to My reports)');
  // 10. out of uploads: what a Free player sees (admin preview; nothing uploads)
  await p.goto(BASE + '/upload?preview=out-of-uploads');
  log('out of uploads, on opening:', (await p.locator('[data-testid=upload-paused] h2').innerText()), '| upgrade links to', await p.locator('[data-testid=upgrade-plan]').getAttribute('href'));
  await p.goto(BASE + '/upload?preview=popup');
  await p.setInputFiles('[data-testid=clip-input]', SP + '/clips/my_clip.mp4');
  await p.locator('[data-testid=out-of-clips]').waitFor();
  log('adding a clip with none left opens:', await p.locator('[data-testid=out-of-clips] h2').innerText(), '| note:', await p.getByText(/out of uploads for this month/).innerText());
  await p.getByRole('button', { name: 'Not now' }).click();
  log('pop-up closed:', (await p.locator('[data-testid=out-of-clips]').count()) === 0);

  log('page errors (5 connection resets are the dropped part):', errs.length, errs.map(e => e.slice(0, 160)));
  log('screenshots in', SP + '/shots');
  await b.close();
})().catch(e => { console.error('E2E FAILED', e); process.exit(1); });
