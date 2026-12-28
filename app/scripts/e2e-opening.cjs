// End-to-end check of AimStrat opened to the public, in a real browser: plans page, sign-up with
// email and password, confirming the email, the profile, the Free plan's monthly limit, password
// reset, Settings, paused sign-ups, the hourly email limit, a plan given by the owner, and backups.
// Needs the dev server started in open mode:
//   APP_URL=http://localhost:3101 ACCESS_MODE=open ADMIN_EMAILS=owner@example.com MONTHLY_CLIP_LIMIT=1 \
//     MAX_ACCOUNTS=1 AUTH_EMAILS_PER_HOUR=5 PRICE_ELITE_MONTHLY= PRICE_ELITE_YEARLY= npx next dev -p 3101
//   node scripts/e2e-opening.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3101';
const SP = fs.mkdtempSync(path.join(os.tmpdir(), 'aimstrat-open-'));
const clipFile = path.join(SP, 'fight.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=duration=6:size=1280x720:rate=60', '-c:v', 'libx264', '-preset', 'ultrafast', clipFile]);
const log = (...a) => console.log('•', ...a);
const seen = (loc) => loc.first().waitFor({ timeout: 20000 }).then(() => true, () => false);
const must = (ok, what) => { if (!ok) throw new Error('expected: ' + what); log('ok:', what); };
const PW = 'first-password-1';
const PW2 = 'second-password-2';
const PW3 = 'third-password-3';

/** The newest email's link, from the development outbox. */
async function newestLink(p) {
  await p.goto(BASE + '/dev/outbox');
  return p.locator('[data-testid=outbox-link]').first().getAttribute('href');
}

async function linkSignIn(p, email) {
  await p.goto(BASE + '/sign-in');
  await p.getByText('Email me a sign-in link instead').click();
  await p.fill('#email', email);
  await p.click('button[type=submit]');
  await p.getByText(/Check your inbox|Too many|paused/).first().waitFor();
}

async function passwordSignIn(p, email, password) {
  await p.goto(BASE + '/sign-in');
  await p.fill('#email', email);
  await p.fill('#password', password);
  await p.click('button[type=submit]');
}

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const fresh = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(String(e)));
    // The dev server compiles a route on its first visit and may reload it: wait until the page settles.
    const goto = p.goto.bind(p);
    p.goto = async (url, o) => { const r = await goto(url, o); await p.waitForLoadState('networkidle').catch(() => {}); return r; };
    return p;
  };

  // Signed out: the plans, with a price only where one is set.
  let p = await fresh();
  await p.goto(BASE + '/pricing');
  const cards = await p.getByTestId('plan-cards').innerText();
  must(cards.includes('$9.99') && cards.includes('Price coming soon') && cards.includes('Pro · coming soon'), 'plans show set prices, "coming soon" for the rest, no checkout yet');
  await p.getByRole('button', { name: /Yearly/ }).click();
  must((await p.getByTestId('plan-cards').innerText()).includes('$89.99'), 'yearly prices switch in');
  await p.screenshot({ path: SP + '/plans.png', fullPage: true });
  const home = await (await p.request.get(BASE + '/')).text();
  must(home.includes('href="/pricing">Plans<') && !/free beta/i.test(home), 'nav says "Plans" and nothing says "free beta"');

  // Sign up with email and password.
  await p.goto(BASE + '/sign-up');
  await p.fill('#name', 'Stranger One');
  await p.fill('#email', 'stranger1@example.com');
  await p.fill('#password', PW);
  await p.click('button[type=submit]');
  must(await seen(p.getByText('Tick the box')), 'the Terms box must be ticked');
  await p.getByTestId('agree').check();
  await p.click('button[type=submit]');
  must(await seen(p.getByText('Check your inbox')), 'sign-up asks to confirm the email');
  await p.screenshot({ path: SP + '/signed-up.png' });

  // The password doesn't work before the email is confirmed; trying sends the link again.
  await passwordSignIn(p, 'stranger1@example.com', PW);
  must(await seen(p.getByText('Confirm your email first')), 'an unconfirmed account cannot sign in yet');
  await p.goto(await newestLink(p));
  await p.waitForURL(u => !u.pathname.startsWith('/api/'));
  must(new URL(p.url()).pathname === '/my-aim', 'the confirmation link signs the player in (' + p.url() + ')');

  // A confirmation link from the sign-up form lands on the welcome profile.
  await p.goto(BASE + '/sign-in?via=confirm');
  await p.waitForURL(u => u.pathname === '/profile');
  must(await seen(p.getByRole('heading', { name: 'Welcome to AimStrat' })), 'a new player is welcomed on their profile');
  await p.fill('#riotId', 'no tag');
  await p.click('[data-testid=profile-form] button[type=submit]');
  must(await seen(p.getByText('Write it as Name#TAG')), 'a badly written Riot ID is explained');
  await p.fill('#riotId', 'StrangerOne#EUW');
  await p.selectOption('#region', 'EU');
  await p.selectOption('#rank', 'Gold 2');
  await p.selectOption('#peakRank', 'Platinum 1');
  await p.selectOption('#role', 'Duelist');
  await p.fill('#mainAgents', 'Jett, Raze');
  await p.fill('#goal', 'Reach Platinum this act');
  await p.click('[data-testid=profile-form] button[type=submit]');
  must(await seen(p.getByRole('status').filter({ hasText: 'Saved' })), 'the profile saves');
  await p.goto(BASE + '/profile');
  must((await p.inputValue('#riotId')) === 'StrangerOne#EUW' && (await p.inputValue('#rank')) === 'Gold 2' && (await p.inputValue('#goal')) === 'Reach Platinum this act', 'the profile is kept');
  await p.screenshot({ path: SP + '/profile.png', fullPage: true });

  // The Free plan: one clip, then uploads pause with a way to get more.
  await p.goto(BASE + '/upload');
  must((await p.getByTestId('clip-usage').innerText()).startsWith('Free plan: 1 of 1 clip left'), 'upload page shows the plan and clips left: ' + (await p.getByTestId('clip-usage').innerText()));
  await p.setInputFiles('[data-testid=clip-input]', clipFile);
  await p.locator('[data-testid=upload-row][data-state=queued]').waitFor({ timeout: 120000 });
  await p.goto(BASE + '/upload');
  must(await seen(p.getByTestId('upload-paused')), 'after the monthly limit, uploads pause');
  must(await seen(p.getByText('Get more clips with a bigger plan')), 'and point to the bigger plans');
  await p.goto(BASE + '/billing');
  must((await p.getByTestId('billing-plan').innerText()).includes('Free') && (await p.getByTestId('billing-usage').innerText()).includes('1 of 1 clip used'), 'billing shows the plan and real usage');

  // Settings: a password is set; change it.
  await p.goto(BASE + '/settings');
  must((await p.getByTestId('sign-in-methods').innerText()).includes('Set'), 'settings shows the password is set');
  await p.getByRole('button', { name: 'Change password' }).click();
  await p.fill('#current-password', PW);
  await p.fill('#new-password', PW2);
  await p.getByRole('button', { name: 'Save password' }).click();
  must(await seen(p.getByText('Password changed')), 'the password changes');

  // Forgot password, from a signed-out browser.
  p = await fresh();
  await p.goto(BASE + '/forgot-password');
  await p.fill('#email', 'stranger1@example.com');
  await p.click('button[type=submit]');
  must(await seen(p.getByText('Check your inbox')), 'a reset link is sent');
  await p.goto(await newestLink(p));
  await p.waitForURL(u => u.pathname === '/reset-password');
  await p.fill('#password', PW3);
  await p.click('button[type=submit]');
  must(await seen(p.getByText('Password changed')), 'a new password is chosen');
  await passwordSignIn(p, 'stranger1@example.com', PW2);
  must(await seen(p.getByText("don't match")), 'the old password no longer works');
  await passwordSignIn(p, 'stranger1@example.com', PW3);
  await p.waitForURL(u => u.pathname === '/my-aim');
  log('ok: signs in with the new password');
  await p.goto(BASE + '/reset-password?error=INVALID_TOKEN');
  must(await seen(p.getByText('expired or was already used')), 'a used reset link is explained');

  // One account is the cap: the next stranger is told sign-ups are paused.
  p = await fresh();
  await p.goto(BASE + '/sign-up');
  await p.fill('#email', 'stranger2@example.com');
  await p.fill('#password', PW);
  await p.getByTestId('agree').check();
  await p.click('button[type=submit]');
  must(await seen(p.getByText('New accounts are paused')), 'past MAX_ACCOUNTS, sign-up says new accounts are paused');

  // Hourly email limit per address: stranger1 has had 3 (confirm x2, reset); 2 links more, then no.
  await linkSignIn(p, 'stranger1@example.com');
  await linkSignIn(p, 'stranger1@example.com');
  await linkSignIn(p, 'stranger1@example.com');
  must(await seen(p.getByText('Too many sign-in emails')), 'too many emails for one address are refused');

  // The owner gives stranger1 the Pro plan; the backup runs.
  p = await fresh();
  await linkSignIn(p, 'owner@example.com');
  await p.goto(await newestLink(p));
  await p.waitForURL(u => !u.pathname.startsWith('/api/'));
  const bk = await p.request.get(BASE + '/api/cron/backup', { headers: { Authorization: 'Bearer dev-cron-secret' } });
  must(bk.ok() && (await bk.json()).ok, 'backup ran');
  await p.goto(BASE + '/admin');
  const list = await p.getByTestId('opening-checklist').innerText();
  must(list.includes('Opening to the public') && list.includes('Plans and payments'), 'admin shows the opening checklist');
  await p.fill('#plans input[name=email]', 'stranger1@example.com');
  await p.selectOption('#plans select[name=plan]', 'pro');
  await p.click('#plans button[type=submit]');
  must(await seen(p.getByText('stranger1@example.com now has pro')), 'the owner gives a plan');
  await p.getByTestId('admin-plans').screenshot({ path: SP + '/admin-plans.png' });

  p = await fresh();
  await passwordSignIn(p, 'stranger1@example.com', PW3);
  await p.waitForURL(u => u.pathname === '/my-aim');
  await p.goto(BASE + '/upload');
  must((await p.getByTestId('clip-usage').innerText()).startsWith('Pro plan:'), 'the player now has Pro clips: ' + (await p.getByTestId('clip-usage').innerText()));
  await p.goto(BASE + '/pricing');
  must((await p.getByTestId('plan-cards').innerText()).includes('Your plan'), 'the plans page marks their plan');

  must(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  log('screenshots in', SP);
  await b.close();
})().catch(e => { console.error('E2E FAILED', e); process.exit(1); });
