import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, emailDay, subscription, user } from "@/lib/db/schema";
import { startUpload } from "@/lib/clips";
import { EmailAllowanceUsed, sendEmail } from "@/lib/email";
import { allow } from "@/lib/throttle";
import { accountCount, clipsThisMonth, emailsSentToday, nextMonthStart, signUpsPausedFor, takeEmailSlot, usageFor } from "@/lib/usage";
import { grantPlan, planFor, plans } from "@/lib/plans";
import type { CurrentUser } from "@/lib/session";

vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const saved = { ...config };
/** Runs as the public site with these limits (restored after each test). */
function opened(over: Partial<typeof config> = {}) {
  Object.assign(config, { ACCESS_MODE: "open", MONTHLY_CLIP_LIMIT: 3, MONTHLY_SITE_CLIP_BUDGET: 0, MAX_ACCOUNTS: 0, PRO_CLIPS_PER_MONTH: 40, ELITE_CLIPS_PER_MONTH: 150, ...over });
}

let n = 0;
async function newUser(email = `ob${++n}@example.com`): Promise<CurrentUser> {
  const db = await getDb();
  const id = `obu${++n}`;
  await db.insert(user).values({ id, name: "Player", email, emailVerified: true });
  return { id, email, name: "Player", isAdmin: config.ADMIN_EMAILS.includes(email) };
}

async function addClip(u: CurrentUser, status: "uploading" | "queued" | "analysing" | "done" | "rejected" | "failed", createdAt?: Date) {
  const db = await getDb();
  const id = `obc${++n}`;
  await db.insert(clip).values({
    id, userId: u.id, status, originalName: `clip${n}.mp4`, contentType: "video/mp4",
    sizeBytes: 1000, storageKey: `clips/${u.id}/${id}.mp4`, partSize: 8 << 20, ...(createdAt ? { createdAt } : {}),
  });
}

const upload = (u: CurrentUser) => startUpload(u, { name: "fight.mp4", size: 20 << 20 });

describe("limits once AimStrat is open", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.delete(clip);
    await db.delete(subscription);
    await db.delete(emailDay);
    await db.execute(sql`delete from ${user} where ${user.id} like 'obu%'`);
  });
  afterEach(() => Object.assign(config, saved));

  it("counts only clips that uploaded or were analysed, this month", async () => {
    const u = await newUser();
    await addClip(u, "done");
    await addClip(u, "queued");
    await addClip(u, "rejected"); // failed the checks: doesn't count
    await addClip(u, "failed"); // the engine couldn't read it: doesn't count
    await addClip(u, "done", new Date(Date.UTC(2020, 0, 15))); // an earlier month
    expect(await clipsThisMonth(u.id)).toBe(2);
    expect(nextMonthStart(new Date(Date.UTC(2027, 11, 31))).toISOString()).toBe("2028-01-01T00:00:00.000Z");
  });

  it("has no limit while closed, and a monthly limit once open", async () => {
    const u = await newUser();
    for (let k = 0; k < 3; k++) await addClip(u, "done");
    expect((await usageFor(u)).limit).toBe(Infinity);
    await expect(upload(u)).resolves.toMatchObject({ clipId: expect.any(String) });

    opened();
    await expect(upload(u)).rejects.toMatchObject({ status: 429, message: expect.stringContaining("this month's 3 clips.") });
    const fresh = await newUser();
    await addClip(fresh, "failed");
    await addClip(fresh, "rejected");
    await expect(upload(fresh)).resolves.toMatchObject({ clipId: expect.any(String) });
  });

  it("pauses uploads for players when the site's monthly budget is used, never for the owner", async () => {
    opened({ MONTHLY_SITE_CLIP_BUDGET: 2, ADMIN_EMAILS: ["owner@example.com"] });
    const a = await newUser();
    const b = await newUser();
    await addClip(a, "done");
    await addClip(b, "analysing");
    expect((await usageFor(a)).siteFull).toBe(true);
    await expect(upload(a)).rejects.toMatchObject({ status: 429, message: expect.stringContaining("They open again on 1 ") });
    const owner = await newUser("owner@example.com");
    expect((await usageFor(owner)).siteFull).toBe(false);
    await expect(upload(owner)).resolves.toMatchObject({ clipId: expect.any(String) });
  });

  it("pauses new accounts past MAX_ACCOUNTS, but invited and admin addresses still get in", async () => {
    const before = await accountCount();
    opened({ MAX_ACCOUNTS: before + 1 });
    expect(await signUpsPausedFor("new@example.com")).toBe(false);
    await newUser();
    expect(await signUpsPausedFor("new@example.com")).toBe(true);
    expect(await signUpsPausedFor("Invited@Example.com")).toBe(false); // ALLOWED_EMAILS
    await newUser("invited@example.com");
    expect(await accountCount()).toBe(before + 1); // invited addresses don't count
    opened({ MAX_ACCOUNTS: 0 });
    expect(await signUpsPausedFor("new@example.com")).toBe(false); // 0 = no cap
    Object.assign(config, { ACCESS_MODE: "closed", MAX_ACCOUNTS: 1 });
    expect(await signUpsPausedFor("new@example.com")).toBe(false); // the cap is an open-site rule
  });

  it("gives a paid plan its own monthly clips, and keeps it out of the Free budget", async () => {
    opened({ MONTHLY_SITE_CLIP_BUDGET: 2 });
    const free = await newUser();
    const pro = await newUser();
    await grantPlan(pro.id, "pro");
    expect(await planFor(pro.id)).toBe("pro");
    for (let k = 0; k < 5; k++) await addClip(pro, "done");
    // The Pro player's 5 clips don't use the Free budget of 2...
    expect((await usageFor(free)).siteFull).toBe(false);
    // ...and Pro has 40 a month, not Free's 3, and no site budget.
    expect(await usageFor(pro)).toMatchObject({ plan: "pro", limit: 40, used: 5, siteFull: false });
    await expect(upload(pro)).resolves.toMatchObject({ clipId: expect.any(String) });
    await addClip(free, "done");
    await addClip(free, "done");
    expect((await usageFor(free)).siteFull).toBe(true);
    expect((await usageFor(pro)).siteFull).toBe(false);
  });

  it("ends a granted plan on its date, and never overwrites a paid one", async () => {
    opened();
    const u = await newUser();
    await grantPlan(u.id, "elite", { until: new Date(Date.UTC(2020, 0, 1)) });
    expect(await planFor(u.id)).toBe("free"); // already past
    await grantPlan(u.id, "elite", { until: new Date(Date.now() + 86400e3) });
    expect(await planFor(u.id)).toBe("elite");
    await grantPlan(u.id, "free");
    expect(await planFor(u.id)).toBe("free");
    const db = await getDb();
    await db.insert(subscription).values({ userId: u.id, plan: "pro", status: "active", source: "stripe" });
    await expect(grantPlan(u.id, "elite")).rejects.toThrow("pays for their plan");
    await db.update(subscription).set({ status: "canceled", periodEnd: new Date(Date.UTC(2020, 0, 1)) });
    expect(await planFor(u.id)).toBe("free"); // cancelled and past the paid period
  });

  it("describes the plans from the settings, with prices only once they're set", () => {
    opened({ MONTHLY_CLIP_LIMIT: 5, PRICE_PRO_MONTHLY: "", PRICE_ELITE_MONTHLY: "12.99", PRICE_CURRENCY: "USD" });
    const [free, pro, elite] = plans();
    expect(free).toMatchObject({ id: "free", clipsPerMonth: 5, monthly: "$0" });
    expect(pro).toMatchObject({ id: "pro", clipsPerMonth: 40, monthly: null });
    expect(elite.monthly).toBe("$12.99");
  });

  it("keeps today's last emails for sign-in links", async () => {
    Object.assign(config, { EMAIL_DAILY_LIMIT: 4, EMAIL_RESERVED_FOR_SIGN_IN: 2 });
    expect(await takeEmailSlot("notice")).toBe(true);
    expect(await takeEmailSlot("notice")).toBe(true);
    expect(await takeEmailSlot("notice")).toBe(false); // the last 2 are kept for sign-in
    expect(await sendEmail({ to: "a@example.com", subject: "Report ready", text: "x", html: "x" })).toBe(false);
    expect(await takeEmailSlot("sign_in")).toBe(true);
    await sendEmail({ to: "a@example.com", subject: "Sign in", text: "x", html: "x" }, "sign_in");
    await expect(sendEmail({ to: "a@example.com", subject: "Sign in", text: "x", html: "x" }, "sign_in")).rejects.toBeInstanceOf(EmailAllowanceUsed);
    expect(await emailsSentToday()).toBe(4);
    Object.assign(config, { EMAIL_DAILY_LIMIT: 0 });
    expect(await takeEmailSlot("notice")).toBe(true); // 0 = no limit
  });

  it("limits sign-in links per address per hour", () => {
    const t = 1_000_000;
    for (let k = 0; k < 5; k++) expect(allow("link:x@example.com", 5, 3600e3, t + k)).toBe(true);
    expect(allow("link:x@example.com", 5, 3600e3, t + 10)).toBe(false);
    expect(allow("link:y@example.com", 5, 3600e3, t + 10)).toBe(true);
    expect(allow("link:x@example.com", 5, 3600e3, t + 3600e3 + 1)).toBe(true); // an hour later
  });
});
