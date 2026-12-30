import "server-only";
import { and, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, type ClipStatus, emailDay, subscription, user } from "@/lib/db/schema";
import { isAdminEmail } from "@/lib/access";
import { liveSubscription, planFor, planInfo, type PlanId } from "@/lib/plans";
import type { CurrentUser } from "@/lib/session";
import type { OutOfClipsInfo } from "@/components/app/OutOfClips";

/*
 * The site's limits, counted in one place (docs/OPENING.md):
 * - clips a player may upload in a calendar month: their plan's (src/lib/plans.ts), once open;
 * - clips the site analyses for Free players in a calendar month (MONTHLY_SITE_CLIP_BUDGET, the
 *   owner's costs); paying players aren't counted or stopped;
 * - new accounts (MAX_ACCOUNTS, 0 = no limit);
 * - emails a day (EMAIL_DAILY_LIMIT), keeping a reserve for sign-in emails.
 * Months and days are UTC.
 */

/** Clips that count: uploading or analysed. Clips that failed the checks or that the engine
 * couldn't read ("rejected", "failed") don't count, as the plans page promises. */
export const COUNTED_STATUSES: ClipStatus[] = ["uploading", "queued", "analysing", "done"];

export function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function nextMonthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** Clips this calendar month: one player's, or the whole site's. */
export async function clipsThisMonth(userId?: string): Promise<number> {
  const db = await getDb();
  const where = and(
    inArray(clip.status, COUNTED_STATUSES),
    gte(clip.createdAt, monthStart()),
    userId ? eq(clip.userId, userId) : undefined,
  );
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(clip).where(where);
  return n;
}

/** Clips this calendar month from players on the Free plan (what MONTHLY_SITE_CLIP_BUDGET counts). */
export async function freeClipsThisMonth(): Promise<number> {
  const db = await getDb();
  const paying = db.select({ id: subscription.userId }).from(subscription).where(liveSubscription());
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(clip)
    .where(and(inArray(clip.status, COUNTED_STATUSES), gte(clip.createdAt, monthStart()), notInArray(clip.userId, paying)));
  return n;
}

/** Clips the site may still analyse this month for Free players (Infinity without a budget). */
export async function siteClipsLeft(): Promise<number> {
  if (!config.MONTHLY_SITE_CLIP_BUDGET) return Infinity;
  return Math.max(0, config.MONTHLY_SITE_CLIP_BUDGET - (await freeClipsThisMonth()));
}

export type Usage = {
  plan: PlanId;
  used: number;
  /** The player's monthly limit (Infinity while closed, and for admins). */
  limit: number;
  /** The month's budget for Free players is used up (never true for admins or paying players). */
  siteFull: boolean;
  resetsOn: Date;
};

export async function usageFor(u: Pick<CurrentUser, "id" | "email">): Promise<Usage> {
  const [used, plan] = await Promise.all([clipsThisMonth(u.id), planFor(u.id)]);
  const admin = isAdminEmail(u.email);
  const limit = admin || config.ACCESS_MODE === "closed" ? Infinity : planInfo(plan).clipsPerMonth;
  const siteFull = !admin && plan === "free" && (await siteClipsLeft()) <= 0;
  return { plan, used, limit, siteFull, resetsOn: nextMonthStart() };
}

const NEXT_PLAN: Record<PlanId, PlanId | null> = { free: "pro", pro: "elite", elite: null };

/** What the out-of-uploads message says for this player (src/components/app/OutOfClips.tsx). */
export function outOfClipsInfo(usage: Usage): OutOfClipsInfo {
  const plan = planInfo(usage.plan);
  const next = NEXT_PLAN[usage.plan] ? planInfo(NEXT_PLAN[usage.plan]!) : null;
  return {
    planName: plan.name,
    limit: Number.isFinite(usage.limit) ? usage.limit : plan.clipsPerMonth,
    resets: dayAndMonth(usage.resetsOn),
    siteFull: usage.siteFull,
    next: next ? { name: next.name, clips: next.clipsPerMonth } : null,
  };
}

/** "1 clip", "5 clips" */
export function clipCount(n: number): string {
  return `${n} clip${n === 1 ? "" : "s"}`;
}

/** "1 February" */
export function dayAndMonth(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

/** Accounts that count toward MAX_ACCOUNTS: everyone but invited and admin addresses. */
export async function accountCount(): Promise<number> {
  const db = await getDb();
  const invited = [...config.ALLOWED_EMAILS, ...config.ADMIN_EMAILS];
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(user)
    .where(invited.length ? notInArray(sql`lower(${user.email})`, invited) : undefined);
  return n;
}

/** New accounts are paused (MAX_ACCOUNTS reached) and this address isn't invited. */
export async function signUpsPausedFor(email: string): Promise<boolean> {
  if (config.ACCESS_MODE !== "open" || !config.MAX_ACCOUNTS) return false;
  const e = email.trim().toLowerCase();
  if (config.ALLOWED_EMAILS.includes(e) || config.ADMIN_EMAILS.includes(e)) return false;
  return (await accountCount()) >= config.MAX_ACCOUNTS;
}

export type EmailKind = "sign_in" | "notice";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Takes one of today's email slots, or says no. Notices ("report ready") stop while fewer than
 * EMAIL_RESERVED_FOR_SIGN_IN slots are left; sign-in links can use the whole allowance.
 */
export async function takeEmailSlot(kind: EmailKind): Promise<boolean> {
  if (!config.EMAIL_DAILY_LIMIT) return true;
  const cap = kind === "sign_in" ? config.EMAIL_DAILY_LIMIT : Math.max(0, config.EMAIL_DAILY_LIMIT - config.EMAIL_RESERVED_FOR_SIGN_IN);
  if (cap <= 0) return false;
  const db = await getDb();
  const rows = await db
    .insert(emailDay)
    .values({ day: today(), sent: 1 })
    .onConflictDoUpdate({ target: emailDay.day, set: { sent: sql`${emailDay.sent} + 1` }, setWhere: sql`${emailDay.sent} < ${cap}` })
    .returning({ sent: emailDay.sent });
  return rows.length > 0;
}

export async function emailsSentToday(): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ sent: emailDay.sent }).from(emailDay).where(eq(emailDay.day, today()));
  return row?.sent ?? 0;
}
