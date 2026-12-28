// End-to-end check of paid plans in a real browser, against scripts/fake-stripe.cjs in place of
// Stripe: a Free player sees My aim's paid parts held back, buys Pro through checkout, the webhook
// turns Pro on, My aim opens up, switching plan and Manage billing go to the portal, cancelling keeps
// Pro to the end of the period, and the period ending moves them back to Free.
//   node scripts/fake-stripe.cjs   (with FAKE_STRIPE_PORT=12111 APP_WEBHOOK=http://localhost:3102/api/stripe/webhook WEBHOOK_SECRET=whsec_e2e)
//   APP_URL=http://localhost:3102 ACCESS_MODE=open ADMIN_EMAILS=owner@example.com PAID_PLANS=true \
//     STRIPE_SECRET_KEY=sk_test_fake STRIPE_WEBHOOK_SECRET=whsec_e2e STRIPE_API_BASE=http://localhost:12111 npx next dev -p 3102
//   node scripts/e2e-payments.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3102';
const FAKE = process.env.FAKE_STRIPE || 'http://localhost:12111';
const log = (...a) => console.log('•', ...a);
const seen = (loc) => loc.first().waitFor({ timeout: 20000 }).then(() => true, () => false);
const must = (ok, what) => { if (!ok) throw new Error('expected: ' + what); log('ok:', what); };
const PW = 'paying-player-1';

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  const goto = p.goto.bind(p);
  p.goto = async (url, o) => { const r = await goto(url, o); await p.waitForLoadState('networkidle').catch(() => {}); return r; };

  // Signed out, the paid buttons lead to sign-up.
  await p.goto(BASE + '/pricing');
  must((await p.getByTestId('plan-cards').innerText()).includes('$9.99'), 'plans show the decided prices');
  must(await seen(p.getByRole('link', { name: 'Get Pro' })), 'signed out, "Get Pro" is a link to sign up');

  // A new player.
  await p.goto(BASE + '/sign-up');
  await p.fill('#name', 'Payer');
  await p.fill('#email', 'payer@example.com');
  await p.fill('#password', PW);
  await p.getByTestId('agree').check();
  await p.click('button[type=submit]');
  await p.getByText('Check your inbox').waitFor();
  await p.goto(BASE + '/dev/outbox');
  await p.goto(await p.locator('[data-testid=outbox-link]').first().getAttribute('href'));
  await p.waitForURL((u) => u.pathname === '/profile');
  log('ok: signed up and confirmed');

  await p.goto(BASE + '/my-aim');
  must(await seen(p.getByTestId('my-aim-locked')), 'on Free, progress over time is held back with a way to upgrade');

  // Buy Pro.
  await p.goto(BASE + '/pricing');
  must(await seen(p.getByTestId('checkout-note')), 'the plans page says what paying means (renews, cancel anytime, no refunds)');
  await p.getByRole('button', { name: 'Get Pro' }).click();
  await p.waitForURL((u) => u.pathname === '/billing');
  must(new URL(p.url()).searchParams.get('checkout') === 'done', 'checkout sends the player back to Billing');
  must((await p.getByTestId('billing-plan').innerText()).includes('Pro'), 'the webhook turned Pro on: ' + (await p.getByTestId('billing-plan').innerText()).replace(/\n/g, ' '));
  must((await p.getByTestId('billing-standing').innerText()).startsWith('Renews on'), 'billing says when it renews');
  must((await p.getByTestId('billing-usage').innerText()).includes('of 100 clips'), 'Pro has 100 clips a month');
  const state = await (await fetch(FAKE + '/test/state')).json();
  const keys = Object.values(state.prices).map((x) => x.lookup_key);
  must(keys.includes('aimstrat_pro_monthly_usd_999') && Object.keys(state.products).includes('aimstrat_pro'), 'the Stripe price and product were made from the settings: ' + keys.join(', '));
  must(state.products.aimstrat_pro.tax_code === 'txcd_10103000', 'the product has AimStrat\'s tax category (needed for Managed Payments)');
  await p.screenshot({ path: '/tmp/aimstrat-billing-pro.png' });

  await p.goto(BASE + '/my-aim');
  must(!(await p.getByTestId('my-aim-locked').count()), 'on Pro, My aim is open');

  // Already paying: switching plan goes to the portal, not a second checkout.
  await p.goto(BASE + '/pricing');
  must((await p.getByTestId('plan-cards').innerText()).includes('Your plan'), 'the plans page marks Pro as theirs');
  await p.getByRole('button', { name: 'Switch to Elite' }).click();
  await p.waitForURL((u) => u.href.startsWith(FAKE + '/portal/'));
  log('ok: switching plan opens the portal');
  await p.goto(BASE + '/billing');
  await p.getByTestId('manage-billing').click();
  await p.waitForURL((u) => u.href.startsWith(FAKE + '/portal/'));
  log('ok: Manage billing opens the portal');
  {
    const st = await (await fetch(FAKE + '/test/state')).json();
    const f = st.portals.at(-1).form;
    must(f['features[subscription_update][proration_behavior]'] === 'always_invoice', 'switching to a bigger plan is charged at once, not added to the next bill');
    must(f['features[subscription_update][schedule_at_period_end][conditions][0][type]'] === 'decreasing_item_amount', 'a smaller plan starts when the paid period ends');
  }

  // Cancel in the portal: Pro stays to the end of the period. Then the period ends.
  await fetch(FAKE + '/test/cancel/last', { method: 'POST' });
  await p.goto(BASE + '/billing');
  must((await p.getByTestId('billing-standing').innerText()).startsWith('Cancelled'), 'after cancelling, billing says Pro stays on until the period ends');
  must((await p.getByTestId('billing-plan').innerText()).includes('Pro'), 'and it is still Pro');
  await fetch(FAKE + '/test/end/last', { method: 'POST' });
  await p.goto(BASE + '/billing');
  must((await p.getByTestId('billing-plan').innerText()).includes('Free'), 'when the period ends, the player is back on Free');

  // A forged webhook is refused.
  const forged = await fetch(BASE + '/api/stripe/webhook', { method: 'POST', body: '{"type":"customer.subscription.created"}', headers: { 'Stripe-Signature': 't=1,v1=bad' } });
  must(forged.status === 400, 'a webhook without a valid signature is refused (' + forged.status + ')');

  must(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
  await b.close();
})().catch((e) => { console.error('E2E FAILED', e); process.exit(1); });
