import Stripe from "stripe";
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { subscription, user } from "@/lib/db/schema";
import { myAimUnlocked } from "@/lib/features";
import { grantPlan, planFor, plans } from "@/lib/plans";
import { appStatus, BillingError, billingProblem, checkoutUrl, handleStripeEvent, lookupKey, portalUrl, setStripeClientForTests, verifyWebhook } from "@/lib/stripe";

vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const saved = { ...config };
const real = new Stripe("sk_test_fake");
const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);

/** Stripe subscriptions the fake knows, by id. */
const subs = new Map<string, Stripe.Subscription>();
const calls: {
  checkout: Stripe.Checkout.SessionCreateParams[];
  taxCodes: Record<string, string | null>; // products Stripe has, with their tax category
  productCreates: string[];
  portalConfigs: Stripe.BillingPortal.ConfigurationCreateParams[];
} = { checkout: [], taxCodes: {}, productCreates: [], portalConfigs: [] };

const stripeError = (code: string, message: string, param?: string) =>
  new Stripe.errors.StripeInvalidRequestError({ type: "invalid_request_error", code, message, param, statusCode: code === "resource_missing" ? 404 : 400 });
const tick = () => new Promise((r) => setTimeout(r, 5));

function fakeSub(id: string, userId: string | null, plan: "pro" | "elite", over: Partial<Stripe.Subscription> = {}): Stripe.Subscription {
  const s = {
    id,
    object: "subscription",
    customer: `cus_${userId ?? "x"}`,
    status: "active",
    cancel_at_period_end: false,
    cancel_at: null,
    metadata: userId ? { userId, plan } : {},
    items: { data: [{ current_period_end: now() + 30 * DAY, price: { id: `price_${plan}`, lookup_key: `aimstrat_${plan}_monthly_usd_999`, metadata: { plan } } }] },
    ...over,
  } as unknown as Stripe.Subscription;
  subs.set(id, s);
  return s;
}

const fake = {
  webhooks: real.webhooks,
  prices: { list: async () => ({ data: [{ id: "price_found" }] }) },
  // Like Stripe: a product made twice is refused, and answers take a moment (so calls overlap).
  products: {
    retrieve: async (id: string) => {
      await tick();
      if (!(id in calls.taxCodes)) throw stripeError("resource_missing", `No such product: '${id}'`, "id");
      return { id, tax_code: calls.taxCodes[id] };
    },
    create: async (p: { id: string; tax_code: string }) => {
      await tick();
      if (p.id in calls.taxCodes) throw stripeError("resource_already_exists", "Product already exists.");
      calls.productCreates.push(p.id);
      calls.taxCodes[p.id] = p.tax_code;
      return { id: p.id };
    },
    update: async (id: string, p: { tax_code: string }) => void (calls.taxCodes[id] = p.tax_code),
  },
  checkout: {
    sessions: {
      create: async (p: Stripe.Checkout.SessionCreateParams) => {
        if (p.customer === "cus_gone") throw stripeError("resource_missing", "No such customer: 'cus_gone'", "customer");
        calls.checkout.push(p);
        return { url: "https://checkout.example/session" };
      },
    },
  },
  billingPortal: {
    configurations: {
      list: async () => ({ data: [] }),
      create: async (p: Stripe.BillingPortal.ConfigurationCreateParams) => (calls.portalConfigs.push(p), { id: "bpc_1" }),
    },
    sessions: {
      create: async (p: { customer: string }) => {
        if (p.customer === "cus_gone") throw stripeError("resource_missing", "No such customer: 'cus_gone'", "customer");
        return { url: "https://portal.example/session" };
      },
    },
  },
  subscriptions: { retrieve: async (id: string) => subs.get(id) },
} as unknown as Stripe;

const event = (type: string, object: object) => ({ id: `evt_${Math.random()}`, type, data: { object } }) as unknown as Stripe.Event;

async function newUser(id: string, isAdmin = false) {
  const db = await getDb();
  await db.insert(user).values({ id, name: "P", email: `${id}@example.com`, emailVerified: true });
  return { id, email: `${id}@example.com`, isAdmin };
}

beforeAll(async () => void (await getDb()));
beforeEach(async () => {
  Object.assign(config, { PAID_PLANS: true, STRIPE_SECRET_KEY: "sk_test_fake", STRIPE_WEBHOOK_SECRET: "whsec_test", ACCESS_MODE: "open" });
  setStripeClientForTests(fake);
  subs.clear();
  Object.assign(calls, { checkout: [], taxCodes: { aimstrat_pro: null }, productCreates: [], portalConfigs: [] }); // Pro exists, without a tax category
  const db = await getDb();
  await db.delete(subscription);
  await db.execute(sql`delete from ${user} where ${user.id} like 'bill%'`);
});
afterEach(() => {
  Object.assign(config, saved);
  setStripeClientForTests(null);
});

describe("prices and plans", () => {
  it("uses the owner's decided prices and clips by default", () => {
    Object.assign(config, saved);
    const [free, pro, elite] = plans();
    expect([free.clipsPerMonth, pro.clipsPerMonth, elite.clipsPerMonth]).toEqual([10, 100, 200]);
    expect([pro.monthly, pro.yearly, elite.monthly, elite.yearly]).toEqual(["$9.99", "$89.99", "$19.99", "$159"]);
    expect(config.MIN_AGE).toBe(13);
  });

  it("names each Stripe price by plan, period and amount, so a price change makes a new one", () => {
    expect(lookupKey("pro", "monthly")).toBe("aimstrat_pro_monthly_usd_999");
    expect(lookupKey("elite", "yearly")).toBe("aimstrat_elite_yearly_usd_15900");
    Object.assign(config, { PRICE_PRO_MONTHLY: "12" });
    expect(lookupKey("pro", "monthly")).toBe("aimstrat_pro_monthly_usd_1200");
  });
});

describe("checkout", () => {
  it("is closed until paid plans are on and Stripe is set up", async () => {
    const u = await newUser("bill1");
    Object.assign(config, { PAID_PLANS: false });
    await expect(checkoutUrl(u, "pro", "monthly")).rejects.toThrow("can't be bought yet");
    Object.assign(config, { PAID_PLANS: true, STRIPE_WEBHOOK_SECRET: "" });
    await expect(checkoutUrl(u, "pro", "monthly")).rejects.toThrow("can't be bought yet");
  });

  it("opens Stripe's checkout for the player, carrying who they are and the plan", async () => {
    const u = await newUser("bill2");
    Object.assign(config, { STRIPE_MANAGED_PAYMENTS: false });
    expect(await checkoutUrl(u, "pro", "yearly")).toBe("https://checkout.example/session");
    const p = calls.checkout[0];
    expect(p).toMatchObject({
      mode: "subscription",
      client_reference_id: "bill2",
      customer_email: "bill2@example.com",
      line_items: [{ price: "price_found", quantity: 1 }],
      subscription_data: { metadata: { userId: "bill2", plan: "pro" } },
      cancel_url: expect.stringContaining("/pricing"),
      success_url: expect.stringContaining("/billing?checkout=done"),
    });
    expect((p.custom_text?.submit as { message: string }).message).toContain("aren't refunded");
    expect(p.managed_payments).toEqual({ enabled: false });
  });

  it("uses Managed Payments by default (the owner's choice) and leaves out what it doesn't allow", async () => {
    const u = await newUser("bill9");
    expect(saved.STRIPE_MANAGED_PAYMENTS).toBe(true);
    Object.assign(config, { STRIPE_AUTOMATIC_TAX: true });
    await checkoutUrl(u, "pro", "monthly");
    const p = calls.checkout[0];
    expect(p.managed_payments).toEqual({ enabled: true });
    expect(p.custom_text).toBeUndefined();
    expect(p.automatic_tax).toBeUndefined();
    expect(p.customer_update).toBeUndefined();
    await expect(checkoutUrl(u, "free" as never, "monthly")).rejects.toThrow("Pick Pro or Elite");
    expect(calls.taxCodes.aimstrat_pro).toBe("txcd_10103000"); // an existing product gets the tax category
  });

  it("sends a player who already pays to the portal instead, so nobody pays twice", async () => {
    const u = await newUser("bill3");
    await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_3", "bill3", "pro")));
    expect(await checkoutUrl(u, "elite", "monthly")).toBe("https://portal.example/session");
    expect(calls.checkout).toHaveLength(0);
  });
});

describe("Stripe's webhook", () => {
  it("accepts only events signed with the webhook secret", () => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", data: { object: {} } });
    const header = real.webhooks.generateTestHeaderString({ payload, secret: "whsec_test" });
    expect(verifyWebhook(payload, header).id).toBe("evt_1");
    expect(() => verifyWebhook(payload, real.webhooks.generateTestHeaderString({ payload, secret: "whsec_other" }))).toThrow("Bad signature");
    expect(() => verifyWebhook(payload, null)).toThrow("Missing signature");
  });

  it("turns a plan on, keeps it to the end after cancelling, keeps it while a card is retried, then ends it", async () => {
    const u = await newUser("bill4");
    expect(await planFor(u.id)).toBe("free");
    const s = fakeSub("sub_4", "bill4", "pro");
    expect(await handleStripeEvent(event("checkout.session.completed", { mode: "subscription", subscription: "sub_4" }))).toBe("saved");
    expect(await planFor(u.id)).toBe("pro");
    const db = await getDb();
    const [row] = await db.select().from(subscription).where(eq(subscription.userId, u.id));
    expect(row).toMatchObject({ source: "stripe", status: "active", providerCustomerId: "cus_bill4", providerSubscriptionId: "sub_4" });
    expect(row.periodEnd!.getTime()).toBeGreaterThan(Date.now() + 29 * DAY * 1000);

    Object.assign(s, { cancel_at_period_end: true });
    await handleStripeEvent(event("customer.subscription.updated", s));
    expect(await planFor(u.id)).toBe("pro"); // cancelled, but paid until the period ends

    Object.assign(s, { cancel_at_period_end: false, status: "past_due" });
    await handleStripeEvent(event("invoice.payment_failed", { parent: { subscription_details: { subscription: "sub_4" } } }));
    expect(await planFor(u.id)).toBe("pro"); // Stripe retries the card meanwhile

    Object.assign(s, { status: "canceled" });
    await handleStripeEvent(event("customer.subscription.deleted", s));
    expect(await planFor(u.id)).toBe("free");
  });

  it("moves a plan given by the owner over to the paid one, and an old subscription ending doesn't undo a new one", async () => {
    const u = await newUser("bill5");
    await grantPlan(u.id, "pro");
    await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_new", "bill5", "elite")));
    expect(await planFor(u.id)).toBe("elite");
    await expect(grantPlan(u.id, "pro")).rejects.toThrow("pays for their plan");
    const old = fakeSub("sub_old", "bill5", "pro", { status: "canceled" });
    expect(await handleStripeEvent(event("customer.subscription.deleted", old))).toBe("ignored");
    expect(await planFor(u.id)).toBe("elite");

    // Once the paid plan has ended, the owner can give one again, and the old one ending again changes nothing.
    Object.assign(subs.get("sub_new")!, { status: "canceled" });
    await handleStripeEvent(event("customer.subscription.deleted", subs.get("sub_new")!));
    expect(await planFor(u.id)).toBe("free");
    await grantPlan(u.id, "pro");
    expect(await planFor(u.id)).toBe("pro");
    expect(await handleStripeEvent(event("customer.subscription.deleted", subs.get("sub_new")!))).toBe("ignored");
    expect(await planFor(u.id)).toBe("pro");
  });

  it("switching plan: a bigger plan is charged now, a smaller one waits for the period to end", async () => {
    const u = await newUser("bill10");
    await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_10", "bill10", "pro")));
    await portalUrl(u.id);
    const update = calls.portalConfigs[0].features.subscription_update!;
    expect(update.proration_behavior).toBe("always_invoice");
    expect(update.schedule_at_period_end?.conditions?.map((c) => c.type)).toEqual(["decreasing_item_amount", "shortening_interval"]);
    expect(calls.portalConfigs[0].metadata?.aimstrat_portal).toMatch(/^v2:/); // a new set-up, not the old one with the old rules
  });

  it("makes each product once even when the portal asks for every price at the same time", async () => {
    const u = await newUser("bill11");
    await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_11", "bill11", "pro")));
    await portalUrl(u.id); // was: "Product already exists" from the Elite product made twice at once
    expect(calls.productCreates).toEqual(["aimstrat_elite"]);
    expect(calls.taxCodes).toEqual({ aimstrat_pro: "txcd_10103000", aimstrat_elite: "txcd_10103000" });
  });

  it("clears a payment record Stripe doesn't know (e.g. from test mode) and starts afresh", async () => {
    const db = await getDb();
    const paid = await newUser("bill12");
    await db.insert(subscription).values({ userId: paid.id, plan: "elite", status: "canceled", source: "stripe", providerCustomerId: "cus_gone", providerSubscriptionId: "sub_gone" });
    await expect(portalUrl(paid.id)).rejects.toThrow("no longer uses");
    expect(await planFor(paid.id)).toBe("free");

    await db.insert(subscription).values({ userId: paid.id, plan: "elite", status: "active", source: "stripe", providerCustomerId: "cus_gone" });
    expect(await checkoutUrl(paid, "pro", "monthly")).toBe("https://checkout.example/session"); // not the portal
    expect(calls.checkout.at(-1)).toMatchObject({ customer_email: paid.email });

    const granted = await newUser("bill13");
    await db.insert(subscription).values({ userId: granted.id, plan: "pro", status: "active", source: "granted", providerCustomerId: "cus_gone" });
    expect(await checkoutUrl(granted, "elite", "monthly")).toBe("https://checkout.example/session");
    expect(calls.checkout.at(-1)).toMatchObject({ customer_email: granted.email });
    const [row] = await db.select().from(subscription).where(eq(subscription.userId, granted.id));
    expect(row).toMatchObject({ plan: "pro", source: "granted", providerCustomerId: null }); // the owner's grant stays
  });

  it("opens the portal even while a plan has no price yet", async () => {
    const u = await newUser("bill8");
    await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_8", "bill8", "pro")));
    Object.assign(config, { PRICE_ELITE_MONTHLY: "", PRICE_ELITE_YEARLY: "" });
    expect(await portalUrl(u.id)).toBe("https://portal.example/session");
  });

  it("ignores events it can't tie to a player or a plan", async () => {
    expect(await handleStripeEvent(event("customer.subscription.created", fakeSub("sub_x", null, "pro")))).toBe("ignored");
    expect(await handleStripeEvent(event("checkout.session.completed", { mode: "payment", subscription: null }))).toBe("ignored");
    expect(await handleStripeEvent(event("customer.created", {}))).toBe("ignored");
  });

  it("reads Stripe's statuses as the app's", () => {
    const st = (status: string, cancel = false) => appStatus({ status, cancel_at_period_end: cancel, cancel_at: null } as never);
    expect([st("active"), st("trialing"), st("active", true), st("past_due"), st("unpaid"), st("incomplete"), st("canceled")]).toEqual([
      "active",
      "active",
      "canceled",
      "past_due",
      "ended",
      "ended",
      "ended",
    ]);
  });
});

describe("when a billing button fails", () => {
  it("tells the owner Stripe's reason in plain words, and players only a calm message", () => {
    const auth = new Stripe.errors.StripeAuthenticationError({ message: "Invalid API Key provided: sk_test_****abcd", type: "invalid_request_error" });
    const req = new Stripe.errors.StripeInvalidRequestError({ message: "In order to use Checkout, you must set an account or business name.", type: "invalid_request_error" });
    const down = new Stripe.errors.StripeConnectionError({ message: "socket hang up", type: "api_error" });
    expect(billingProblem(auth, true)).toContain("STRIPE_SECRET_KEY");
    expect(billingProblem(req, true)).toBe("Stripe said: In order to use Checkout, you must set an account or business name.");
    expect(billingProblem(down, true)).toContain("couldn't be reached");
    expect(billingProblem(req, false)).not.toContain("business name");
    expect(billingProblem(auth, false)).not.toContain("STRIPE");
    expect(billingProblem(new BillingError("Pick Pro or Elite."), false)).toBe("Pick Pro or Elite.");
  });
});

describe("what paid plans unlock", () => {
  it("holds My aim back for Free players only once paid plans can be bought, never for admins", async () => {
    const free = await newUser("bill6");
    const pro = await newUser("bill7");
    await grantPlan(pro.id, "pro");
    expect(await myAimUnlocked(free)).toBe(false);
    expect(await myAimUnlocked(pro)).toBe(true);
    expect(await myAimUnlocked({ ...free, isAdmin: true })).toBe(true);
    Object.assign(config, { PAID_PLANS: false });
    expect(await myAimUnlocked(free)).toBe(true); // nothing locked that can't be bought
  });
});
