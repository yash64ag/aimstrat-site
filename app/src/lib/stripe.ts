import "server-only";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { subscription } from "@/lib/db/schema";
import { PAID_PLAN_IDS, type PlanId } from "@/lib/plans";

/*
 * Payments through Stripe. Stripe's own pages take the card (checkout) and let the player change it,
 * see invoices, switch plan or cancel (the customer portal); AimStrat never sees card numbers.
 *
 * - Prices follow the app's settings (PRICE_PRO_MONTHLY, …): each one is found in Stripe by a lookup
 *   key that includes the amount, and made there if it's missing. Changing a price makes a new one;
 *   current subscribers keep the price they signed up at.
 * - Stripe's webhook tells the app when a subscription starts, renews, fails or ends. Each event only
 *   says "look again": the app fetches the subscription fresh and writes it into the `subscription`
 *   table, so events arriving late or out of order can't leave a stale plan.
 */

export type Period = "monthly" | "yearly";

export class BillingError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function stripeConfigured(): boolean {
  return Boolean(config.STRIPE_SECRET_KEY && config.STRIPE_WEBHOOK_SECRET);
}

/** Checkout is open: the owner turned paid plans on and Stripe is set up. */
export function checkoutOpen(): boolean {
  return config.PAID_PLANS && stripeConfigured();
}

let client: Stripe | null = null;

export function stripe(): Stripe {
  if (client) return client;
  if (!config.STRIPE_SECRET_KEY) throw new BillingError("Payments aren't set up yet.", 503);
  const base = config.STRIPE_API_BASE ? new URL(config.STRIPE_API_BASE) : null;
  client = new Stripe(config.STRIPE_SECRET_KEY, {
    appInfo: { name: "AimStrat" },
    ...(base ? { host: base.hostname, port: Number(base.port) || undefined, protocol: base.protocol === "http:" ? "http" : "https" } : {}),
  });
  return client;
}

/** Tests: use a fake client (or null to go back to the real one). */
export function setStripeClientForTests(c: Stripe | null) {
  client = c;
  priceIds.clear();
  productsReady.clear();
  portalConfig = null;
}

const PLAN_NAMES: Record<PlanId, string> = { free: "Free", pro: "AimStrat Pro", elite: "AimStrat Elite" };
/** Stripe's tax category for AimStrat: software used in the browser, for personal use (eligible for Managed Payments). */
export const TAX_CODE = "txcd_10103000";

function cents(v: string): number {
  const n = Math.round(Number(v.trim()) * 100);
  if (!Number.isFinite(n) || n <= 0) throw new BillingError("That plan has no price yet.", 409);
  return n;
}

function priceSetting(plan: PlanId, period: Period): string {
  const key = `PRICE_${plan.toUpperCase()}_${period.toUpperCase()}` as keyof typeof config;
  return String(config[key] ?? "");
}

export function lookupKey(plan: PlanId, period: Period): string {
  return `aimstrat_${plan}_${period}_${config.PRICE_CURRENCY.toLowerCase()}_${cents(priceSetting(plan, period))}`;
}

const priceIds = new Map<string, Promise<string>>();
const productsReady = new Map<string, Promise<string>>();

/** Shares one call among everyone asking at once (and keeps its answer), so nothing is made twice. */
function shared(cache: Map<string, Promise<string>>, key: string, make: () => Promise<string>): Promise<string> {
  let p = cache.get(key);
  if (!p) {
    p = make();
    cache.set(key, p);
    p.catch(() => cache.delete(key)); // a failure is tried afresh next time
  }
  return p;
}

const isCode = (err: unknown, code: string) => err instanceof Stripe.errors.StripeError && err.code === code;

/** The plan's product in Stripe, made if missing, with AimStrat's tax category set. */
function ensureProduct(plan: PlanId): Promise<string> {
  const productId = `aimstrat_${plan}`;
  return shared(productsReady, productId, async () => {
    const s = stripe();
    let product: Stripe.Product | null = null;
    try {
      product = await s.products.retrieve(productId);
    } catch (err) {
      if (!isCode(err, "resource_missing")) throw err;
    }
    if (!product) {
      try {
        await s.products.create({ id: productId, name: PLAN_NAMES[plan], tax_code: TAX_CODE, metadata: { plan } });
        return productId;
      } catch (err) {
        if (!isCode(err, "resource_already_exists")) throw err; // made meanwhile elsewhere: fine
        product = await s.products.retrieve(productId);
      }
    }
    const code = typeof product.tax_code === "string" ? product.tax_code : product.tax_code?.id;
    if (code !== TAX_CODE) await s.products.update(productId, { tax_code: TAX_CODE });
    return productId;
  });
}

/** The Stripe price for a plan and period at today's setting, made in Stripe if it isn't there yet. */
export async function priceFor(plan: PlanId, period: Period): Promise<string> {
  if (!PAID_PLAN_IDS.includes(plan)) throw new BillingError("Pick Pro or Elite.");
  const key = lookupKey(plan, period);
  return shared(priceIds, key, async () => {
  const s = stripe();
  const productId = await ensureProduct(plan);
  const found = await s.prices.list({ lookup_keys: [key], active: true, limit: 1 });
  let id = found.data[0]?.id;
  if (!id) {
    const created = await s.prices.create({
      product: productId,
      currency: config.PRICE_CURRENCY.toLowerCase(),
      unit_amount: cents(priceSetting(plan, period)),
      recurring: { interval: period === "yearly" ? "year" : "month" },
      lookup_key: key,
      transfer_lookup_key: true,
      metadata: { plan, period },
    });
    id = created.id;
  }
  return id;
  });
}

/** How switching plan is billed (the portal's rules in portalConfigId). */
export const SWITCH_NOTE =
  "Moving to a bigger plan starts straight away: you pay the difference for the rest of the current period, then the new price. Moving to a smaller plan, or from yearly to monthly, starts when the period you've paid for ends.";

/** What a player agrees to by paying, said beside the buttons and (without Managed Payments) on Stripe's page. */
export const CHECKOUT_NOTE =
  "Your plan starts as soon as you pay and renews automatically until you cancel. Cancel anytime from Billing and keep your plan to the end of the period. Payments aren't refunded, except where the law requires it.";

/** Where "Get Pro" goes: Stripe's checkout page for this player, plan and period. */
export async function checkoutUrl(u: { id: string; email: string }, plan: PlanId, period: Period): Promise<string> {
  if (!checkoutOpen()) throw new BillingError("Paid plans can't be bought yet.", 409);
  const db = await getDb();
  const [current] = await db.select().from(subscription).where(eq(subscription.userId, u.id));
  if (current?.source === "stripe" && ["active", "canceled", "past_due"].includes(current.status)) {
    // Already paying: switching plan happens in the portal, so nobody pays twice.
    try {
      return await portalUrl(u.id);
    } catch (err) {
      if (!(err instanceof StaleStripeRecord)) throw err; // a record Stripe doesn't know: start afresh below
    }
  }
  const price = await priceFor(plan, period);
  const [now] = await db.select().from(subscription).where(eq(subscription.userId, u.id));
  try {
    return await newCheckout(u, plan, price, now?.providerCustomerId ?? undefined);
  } catch (err) {
    if (!now?.providerCustomerId || !missingCustomer(err)) throw err;
    await forgetStripeRecord(u.id);
    return newCheckout(u, plan, price, undefined);
  }
}

async function newCheckout(u: { id: string; email: string }, plan: PlanId, price: string, customer: string | undefined): Promise<string> {
  const managed = config.STRIPE_MANAGED_PAYMENTS;
  const session = await stripe().checkout.sessions.create({
    // Said on every request, so the Stripe account's default can't change who sells.
    managed_payments: { enabled: managed },
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    client_reference_id: u.id,
    ...(customer ? { customer } : { customer_email: u.email }),
    subscription_data: { metadata: { userId: u.id, plan } },
    metadata: { userId: u.id, plan },
    allow_promotion_codes: true,
    // Managed Payments shows Stripe's own terms on its page and takes no note of ours there, nor tax
    // settings (it handles tax itself). The same note is on the plans page beside the buttons.
    ...(managed
      ? {}
      : {
          custom_text: { submit: { message: `${CHECKOUT_NOTE} Terms: ${config.APP_URL}/terms` } },
          ...(config.STRIPE_AUTOMATIC_TAX
            ? { automatic_tax: { enabled: true }, billing_address_collection: "required" as const, ...(customer ? { customer_update: { address: "auto" as const } } : {}) }
            : {}),
        }),
    success_url: `${config.APP_URL}/billing?checkout=done`,
    cancel_url: `${config.APP_URL}/pricing`,
  });
  if (!session.url) throw new BillingError("Stripe didn't return a checkout page. Try again.", 502);
  return session.url;
}

let portalConfig: { key: string; id: string } | null = null;
const PORTAL_RULES = "v2";

/** A portal set up for AimStrat: card, invoices, cancel at the end of the period, switch plan. */
async function portalConfigId(): Promise<string> {
  const priced = (plan: PlanId, period: Period) => Number(priceSetting(plan, period)) > 0;
  const prices = (
    await Promise.all(
      PAID_PLAN_IDS.map(async (plan) => ({
        plan,
        ids: await Promise.all((["monthly", "yearly"] as const).filter((p) => priced(plan, p)).map((p) => priceFor(plan, p))),
      })),
    )
  ).filter((p) => p.ids.length);
  // Names the set-up: the prices, and the version of its rules (bump it when the features change).
  const key = `${PORTAL_RULES}:${prices.flatMap((p) => p.ids).join(",")}`;
  if (portalConfig?.key === key) return portalConfig.id;
  const s = stripe();
  const existing = await s.billingPortal.configurations.list({ active: true, limit: 100 });
  let id = existing.data.find((c) => c.metadata?.aimstrat_portal === key)?.id;
  if (!id) {
    const created = await s.billingPortal.configurations.create({
      business_profile: { headline: "AimStrat: manage your plan", privacy_policy_url: `${config.APP_URL}/privacy`, terms_of_service_url: `${config.APP_URL}/terms` },
      features: {
        customer_update: { enabled: true, allowed_updates: ["email", "address"] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
        subscription_update: {
          enabled: true,
          default_allowed_updates: ["price"],
          // A bigger plan starts now and the difference for the rest of the period is charged now,
          // so the next bill is just the new plan's price. A smaller plan (or a shorter period)
          // starts when the paid period ends: no credit to carry, nothing to refund.
          proration_behavior: "always_invoice",
          schedule_at_period_end: { conditions: [{ type: "decreasing_item_amount" }, { type: "shortening_interval" }] },
          products: prices.map((p) => ({ product: `aimstrat_${p.plan}`, prices: p.ids })),
        },
      },
      default_return_url: `${config.APP_URL}/billing`,
      metadata: { aimstrat_portal: key },
    });
    id = created.id;
  }
  portalConfig = { key, id };
  return id;
}

/** Stripe's customer portal for this player: card, invoices, switch plan, cancel. */
export async function portalUrl(userId: string): Promise<string> {
  if (!stripeConfigured()) throw new BillingError("Payments aren't set up yet.", 503);
  const db = await getDb();
  const [row] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  if (!row?.providerCustomerId) throw new BillingError("There's no payment on this account yet.", 404);
  const configuration = await portalConfigId();
  try {
    const session = await stripe().billingPortal.sessions.create({ customer: row.providerCustomerId, configuration, return_url: `${config.APP_URL}/billing` });
    return session.url;
  } catch (err) {
    if (!missingCustomer(err)) throw err;
    await forgetStripeRecord(userId);
    throw new StaleStripeRecord();
  }
}

/** Stripe doesn't know the customer we saved: e.g. it was made in test mode and the site now uses live keys. */
function missingCustomer(err: unknown): boolean {
  return isCode(err, "resource_missing") && ((err as Stripe.errors.StripeError).param === "customer" || /no such customer/i.test((err as Error).message));
}

class StaleStripeRecord extends BillingError {
  constructor() {
    super("Your earlier payment record was from a Stripe account this site no longer uses (such as test mode), so it's been cleared. Pick a plan to start again.", 409);
  }
}

/** Drops what we saved from a Stripe account the site no longer uses; a plan the owner granted stays. */
async function forgetStripeRecord(userId: string) {
  const db = await getDb();
  const [row] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  if (!row) return;
  if (row.source === "stripe") await db.delete(subscription).where(eq(subscription.userId, userId));
  else await db.update(subscription).set({ providerCustomerId: null, providerSubscriptionId: null }).where(eq(subscription.userId, userId));
  console.warn(`billing: cleared a Stripe record Stripe doesn't know (user ${userId})`);
}

/** Stripe's status as the app's: active, canceled (still on until the period ends), past_due, ended. */
export function appStatus(sub: Pick<Stripe.Subscription, "status" | "cancel_at_period_end" | "cancel_at">): string {
  switch (sub.status) {
    case "active":
    case "trialing":
      return sub.cancel_at_period_end || sub.cancel_at ? "canceled" : "active";
    case "past_due":
      return "past_due"; // Stripe retries the card; the plan stays on meanwhile
    default:
      return "ended"; // canceled, unpaid, incomplete, incomplete_expired, paused
  }
}

function planOf(price: Stripe.Price): PlanId | null {
  const fromMeta = price.metadata?.plan;
  const fromKey = price.lookup_key?.split("_")[1];
  const plan = (fromMeta || fromKey) as PlanId;
  return PAID_PLAN_IDS.includes(plan) ? plan : null;
}

/** Writes a Stripe subscription into the app's `subscription` table. */
export async function saveSubscription(sub: Stripe.Subscription): Promise<"saved" | "ignored"> {
  const db = await getDb();
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  let userId = sub.metadata?.userId;
  if (!userId) {
    const [row] = await db.select({ userId: subscription.userId }).from(subscription).where(eq(subscription.providerCustomerId, customerId));
    userId = row?.userId;
  }
  if (!userId) return "ignored";
  const item = sub.items.data[0];
  const plan = item ? planOf(item.price) : null;
  if (!plan) return "ignored";
  const status = appStatus(sub);
  const periodEnd = sub.cancel_at ? new Date(sub.cancel_at * 1000) : item.current_period_end ? new Date(item.current_period_end * 1000) : null;

  const [current] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  // A subscription ending only ends itself: not a newer one, nor a plan the owner gave.
  if (status === "ended" && current && current.providerSubscriptionId !== sub.id) return "ignored";
  const values = {
    plan,
    status,
    source: "stripe",
    periodEnd,
    providerCustomerId: customerId,
    providerSubscriptionId: sub.id,
    note: null,
    updatedAt: new Date(),
  };
  await db.insert(subscription).values({ userId, ...values }).onConflictDoUpdate({ target: subscription.userId, set: values });
  return "saved";
}

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/** Handles one verified webhook event. */
export async function handleStripeEvent(event: Stripe.Event): Promise<"saved" | "ignored"> {
  let subscriptionId: string | null = null;
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription" || !session.subscription) return "ignored";
    subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
  } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
    subscriptionId = (event.data.object as Stripe.Subscription).id;
  } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    const invoice = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null };
    const fromParent = invoice.parent?.subscription_details?.subscription;
    const ref = fromParent ?? invoice.subscription ?? null;
    subscriptionId = ref ? (typeof ref === "string" ? ref : ref.id) : null;
  }
  if (!subscriptionId) return "ignored";
  return saveSubscription(await stripe().subscriptions.retrieve(subscriptionId));
}

/**
 * What to tell someone when a billing button fails, in plain words. Admins get Stripe's own reason
 * (it names the setting to fix); players get a calm message without setup details.
 */
export function billingProblem(e: unknown, isAdmin: boolean): string {
  if (e instanceof BillingError) return e.message;
  if (e instanceof Stripe.errors.StripeConnectionError) return "Stripe couldn't be reached. Try again in a minute.";
  if (!isAdmin) return "Payments aren't working right now. Try again later, or write to us from the Contact page.";
  if (e instanceof Stripe.errors.StripeAuthenticationError) {
    return "Stripe didn't accept the secret key. Check STRIPE_SECRET_KEY in the server's settings: it starts sk_test_ (sandbox) or sk_live_, with no spaces or quotes around it. Then restart.";
  }
  if (e instanceof Stripe.errors.StripePermissionError) {
    return "That Stripe key isn't allowed to do this. Use the standard secret key (sk_…), not a restricted one (rk_…).";
  }
  if (e instanceof Stripe.errors.StripeError) return `Stripe said: ${e.message}`;
  return `Something failed before reaching Stripe: ${e instanceof Error ? e.message : String(e)}`;
}

/** Checks the webhook's signature and returns the event, or throws. */
export function verifyWebhook(payload: string, signature: string | null): Stripe.Event {
  if (!config.STRIPE_WEBHOOK_SECRET) throw new BillingError("Payments aren't set up yet.", 503);
  if (!signature) throw new BillingError("Missing signature.", 400);
  try {
    return stripe().webhooks.constructEvent(payload, signature, config.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new BillingError("Bad signature.", 400);
  }
}
