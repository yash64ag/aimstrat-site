import "server-only";
import { and, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { subscription } from "@/lib/db/schema";

/*
 * The plans, in one place: what each includes and costs. Pages, limits and checkout all read from
 * here. Sizes and prices come from settings (PRO_CLIPS_PER_MONTH, PRICE_PRO_MONTHLY, ...), so the
 * owner's decisions are a settings change. A price left empty shows as "price coming soon".
 */

export type PlanId = "free" | "pro" | "elite";
export const PAID_PLAN_IDS: PlanId[] = ["pro", "elite"];

export type Plan = {
  id: PlanId;
  name: string;
  blurb: string;
  clipsPerMonth: number;
  /** Shown prices ("$6.99"), or null while not decided. */
  monthly: string | null;
  yearly: string | null;
  features: string[];
  highlight: boolean;
};

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", CAD: "CA$", AUD: "A$" };

function price(v: string): string | null {
  if (!v.trim()) return null;
  const sym = SYMBOLS[config.PRICE_CURRENCY.toUpperCase()];
  return sym ? `${sym}${v.trim()}` : `${v.trim()} ${config.PRICE_CURRENCY.toUpperCase()}`;
}

const clips = (n: number) => `${n} clip${n === 1 ? "" : "s"} a month`;

export function plans(): Plan[] {
  return [
    {
      id: "free",
      name: "Free",
      blurb: "Try it on your own clips.",
      clipsPerMonth: config.MONTHLY_CLIP_LIMIT,
      monthly: price("0"),
      yearly: price("0"),
      features: [
        clips(config.MONTHLY_CLIP_LIMIT),
        `Clips up to ${config.MAX_CLIP_SECONDS} s`,
        "Full analysis of every fight",
        "Gap graph in step with your clip",
        "Reports across several clips",
      ],
      highlight: false,
    },
    {
      id: "pro",
      name: "Pro",
      blurb: "For players grinding to rank up.",
      clipsPerMonth: config.PRO_CLIPS_PER_MONTH,
      monthly: price(config.PRICE_PRO_MONTHLY),
      yearly: price(config.PRICE_PRO_YEARLY),
      features: [clips(config.PRO_CLIPS_PER_MONTH), "Everything in Free", "My aim: your top issues across all your clips", "Progress over time"],
      highlight: true,
    },
    {
      id: "elite",
      name: "Elite",
      blurb: "For serious competitive players.",
      clipsPerMonth: config.ELITE_CLIPS_PER_MONTH,
      monthly: price(config.PRICE_ELITE_MONTHLY),
      yearly: price(config.PRICE_ELITE_YEARLY),
      features: [clips(config.ELITE_CLIPS_PER_MONTH), "Everything in Pro", "First access to new features"],
      highlight: false,
    },
  ];
}

export function planInfo(id: PlanId): Plan {
  return plans().find((p) => p.id === id)!;
}

/** Statuses that still give the plan (until periodEnd, if any). */
const LIVE = ["active", "canceled", "past_due"];

/** The condition for a subscription row that still gives its plan now. */
export function liveSubscription() {
  return and(inArray(subscription.status, LIVE), or(isNull(subscription.periodEnd), gt(subscription.periodEnd, new Date())));
}

/** The player's plan right now: Free unless a paid plan is live. */
export async function planFor(userId: string): Promise<PlanId> {
  const db = await getDb();
  const [row] = await db
    .select({ plan: subscription.plan })
    .from(subscription)
    .where(and(eq(subscription.userId, userId), liveSubscription()));
  return row && (PAID_PLAN_IDS as string[]).includes(row.plan) ? (row.plan as PlanId) : "free";
}

export type SubscriptionInfo = typeof subscription.$inferSelect;

export async function subscriptionFor(userId: string): Promise<SubscriptionInfo | null> {
  const db = await getDb();
  const [row] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  return row ?? null;
}

/**
 * The owner gives a player a paid plan (testers, friends, a refund made good), or takes a granted
 * one back with plan = "free". Never touches a plan the player pays for.
 */
export async function grantPlan(userId: string, plan: PlanId, opts: { until?: Date | null; note?: string } = {}): Promise<void> {
  const db = await getDb();
  const current = await subscriptionFor(userId);
  const paying = current && current.source !== "granted" && LIVE.includes(current.status) && (!current.periodEnd || current.periodEnd > new Date());
  if (paying) throw new Error("This player pays for their plan; change it at the payment provider.");
  if (plan === "free") {
    if (current?.source === "granted") await db.delete(subscription).where(eq(subscription.userId, userId));
    return;
  }
  // Over an ended paid plan, the Stripe customer is kept (old invoices, and a later checkout reuses it).
  const values = { plan, status: "active", source: "granted", periodEnd: opts.until ?? null, note: opts.note ?? null, providerSubscriptionId: null };
  await db.insert(subscription).values({ userId, ...values }).onConflictDoUpdate({ target: subscription.userId, set: values });
}
