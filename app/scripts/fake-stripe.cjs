// A small stand-in for Stripe's API, for scripts/e2e-payments.cjs only. It answers the calls the app
// makes (prices, products, checkout, portal, subscriptions), "completes" a checkout when its page is
// opened, and sends the app signed webhooks the way Stripe would. Not used by the app itself.
//   FAKE_STRIPE_PORT=12111 APP_WEBHOOK=http://localhost:3102/api/stripe/webhook WEBHOOK_SECRET=whsec_e2e \
//     node scripts/fake-stripe.cjs
const http = require('http');
const Stripe = require('stripe');
const PORT = Number(process.env.FAKE_STRIPE_PORT || 12111);
const BASE = `http://localhost:${PORT}`;
const signer = new Stripe('sk_test_fake').webhooks;
const db = { products: {}, prices: {}, sessions: {}, subs: {}, portals: [] };
let n = 0;
const id = (p) => `${p}_${++n}`;
const now = () => Math.floor(Date.now() / 1000);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Request-Id': id('req'), ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
const list = (data, url) => ({ object: 'list', data, has_more: false, url });
const notFound = (res, what) => send(res, 404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such ${what}` } });

async function webhook(type, object) {
  const payload = JSON.stringify({ id: id('evt'), object: 'event', type, created: now(), data: { object } });
  const header = signer.generateTestHeaderString({ payload, secret: process.env.WEBHOOK_SECRET });
  const r = await fetch(process.env.APP_WEBHOOK, { method: 'POST', body: payload, headers: { 'Content-Type': 'application/json', 'Stripe-Signature': header } });
  console.log('[fake-stripe] webhook', type, r.status, await r.text());
}

function subscriptionFor(session) {
  const price = db.prices[session['line_items[0][price]']];
  const sub = {
    id: id('sub'), object: 'subscription', status: 'active', cancel_at_period_end: false, cancel_at: null,
    customer: session.customer || id('cus'),
    metadata: { userId: session['subscription_data[metadata][userId]'], plan: session['subscription_data[metadata][plan]'] },
    items: { object: 'list', data: [{ id: id('si'), current_period_end: now() + (price.recurring.interval === 'year' ? 365 : 30) * 86400, price }] },
  };
  db.subs[sub.id] = sub;
  return sub;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  let raw = '';
  for await (const c of req) raw += c;
  const form = Object.fromEntries(new URLSearchParams(raw));
  const q = Object.fromEntries(url.searchParams);
  const p = url.pathname;
  const m = (re) => p.match(re);
  try {
    if (req.method === 'GET' && p === '/v1/prices') {
      return send(res, 200, list(Object.values(db.prices).filter((x) => x.lookup_key === q['lookup_keys[0]'] && x.active), p));
    }
    if (req.method === 'POST' && p === '/v1/prices') {
      const price = { id: id('price'), object: 'price', active: true, product: form.product, currency: form.currency, unit_amount: Number(form.unit_amount),
        recurring: { interval: form['recurring[interval]'] }, lookup_key: form.lookup_key, metadata: { plan: form['metadata[plan]'], period: form['metadata[period]'] } };
      db.prices[price.id] = price;
      return send(res, 200, price);
    }
    if (m(/^\/v1\/products\/(.+)$/) && req.method === 'GET') {
      const pr = db.products[m(/^\/v1\/products\/(.+)$/)[1]];
      return pr ? send(res, 200, pr) : notFound(res, 'product');
    }
    if (m(/^\/v1\/products\/(.+)$/) && req.method === 'POST') {
      const pr = db.products[m(/^\/v1\/products\/(.+)$/)[1]];
      if (!pr) return notFound(res, 'product');
      Object.assign(pr, form);
      return send(res, 200, pr);
    }
    if (req.method === 'POST' && p === '/v1/products') {
      if (db.products[form.id]) return send(res, 400, { error: { type: 'invalid_request_error', code: 'resource_already_exists', message: 'Product already exists.' } });
      db.products[form.id] = { id: form.id, object: 'product', name: form.name, tax_code: form.tax_code };
      return send(res, 200, db.products[form.id]);
    }
    if (req.method === 'POST' && p === '/v1/checkout/sessions') {
      // Like a Stripe account with Managed Payments on by default: our note isn't allowed with it.
      if (form['managed_payments[enabled]'] !== 'false' && form['custom_text[submit][message]']) {
        return send(res, 400, { error: { type: 'invalid_request_error', message: 'custom_text cannot be used with Managed Payments' } });
      }
      const s = { ...form, id: id('cs') };
      db.sessions[s.id] = s;
      return send(res, 200, { id: s.id, object: 'checkout.session', mode: 'subscription', url: `${BASE}/pay/${s.id}` });
    }
    if (req.method === 'GET' && m(/^\/pay\/(.+)$/)) {
      // The player "pays": Stripe makes the subscription, tells the app, and sends the player back.
      const s = db.sessions[m(/^\/pay\/(.+)$/)[1]];
      const sub = subscriptionFor(s);
      await webhook('checkout.session.completed', { id: s.id, object: 'checkout.session', mode: 'subscription', subscription: sub.id, customer: sub.customer });
      res.writeHead(303, { Location: s.success_url });
      return res.end();
    }
    if (p === '/v1/billing_portal/configurations') {
      if (req.method === 'GET') return send(res, 200, list(db.portals, p));
      const metadata = Object.fromEntries(Object.entries(form).filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]));
      const c = { id: id('bpc'), object: 'billing_portal.configuration', active: true, metadata, form };
      db.portals.push(c);
      return send(res, 200, c);
    }
    if (req.method === 'POST' && p === '/v1/billing_portal/sessions') {
      return send(res, 200, { id: id('bps'), object: 'billing_portal.session', url: `${BASE}/portal/${form.customer}?configuration=${form.configuration}` });
    }
    if (req.method === 'GET' && m(/^\/portal\//)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<h1>Fake Stripe portal</h1>');
    }
    if (req.method === 'GET' && m(/^\/v1\/subscriptions\/(.+)$/)) {
      const sub = db.subs[m(/^\/v1\/subscriptions\/(.+)$/)[1]];
      return sub ? send(res, 200, sub) : notFound(res, 'subscription');
    }
    // Test controls: the player cancels in the portal, or the period runs out.
    if (req.method === 'POST' && m(/^\/test\/(cancel|end)\/(.+)$/)) {
      const [, what, email] = m(/^\/test\/(cancel|end)\/(.+)$/);
      const sub = Object.values(db.subs).find((s) => s.metadata.userId === decodeURIComponent(email)) || Object.values(db.subs).at(-1);
      if (what === 'cancel') sub.cancel_at_period_end = true;
      else sub.status = 'canceled';
      await webhook(what === 'cancel' ? 'customer.subscription.updated' : 'customer.subscription.deleted', sub);
      return send(res, 200, { ok: true });
    }
    if (p === '/test/state') return send(res, 200, db);
    notFound(res, `route ${req.method} ${p}`);
  } catch (e) {
    console.error('[fake-stripe]', e);
    send(res, 500, { error: { type: 'api_error', message: String(e) } });
  }
}).listen(PORT, () => console.log('[fake-stripe] listening on', BASE));
