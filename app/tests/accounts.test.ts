import { eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getAuth } from "@/lib/auth";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { account, profile, user } from "@/lib/db/schema";
import { getProfile, profileInput, saveProfile } from "@/lib/profile";
import { signInMethods } from "@/lib/session";

vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const saved = { ...config };
beforeAll(async () => void (await getDb())); // creates the tables before Better Auth's first query
afterEach(() => Object.assign(config, saved));

async function userByEmail(email: string) {
  const db = await getDb();
  const [u] = await db.select().from(user).where(sql`lower(${user.email}) = ${email.toLowerCase()}`);
  return u;
}

describe("email and password accounts", () => {
  it("refuses a password sign-up from an address that isn't invited while closed", async () => {
    await expect(
      getAuth().api.signUpEmail({ body: { name: "Stranger", email: "stranger-pw@example.com", password: "long-enough-1" } }),
    ).rejects.toMatchObject({ body: { code: "NOT_INVITED" } });
    expect(await userByEmail("stranger-pw@example.com")).toBeUndefined();
  });

  it("makes an unconfirmed account for an invited address, and won't sign it in until the email is confirmed", async () => {
    const email = "invited@example.com"; // ALLOWED_EMAILS in vitest.config.mts
    const res = await getAuth().api.signUpEmail({ body: { name: "Invited", email, password: "long-enough-1" } });
    expect(res.token).toBeNull(); // no session before the email is confirmed
    const u = await userByEmail(email);
    expect(u?.emailVerified).toBe(false);
    expect(await signInMethods(u!.id)).toEqual({ password: true, discord: false });
    await expect(getAuth().api.signInEmail({ body: { email, password: "long-enough-1" } })).rejects.toMatchObject({
      body: { code: "EMAIL_NOT_VERIFIED" },
    });
    const db = await getDb();
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, u!.id));
    await expect(getAuth().api.signInEmail({ body: { email, password: "wrong-password" } })).rejects.toMatchObject({
      body: { code: "INVALID_EMAIL_OR_PASSWORD" },
    });
    const ok = await getAuth().api.signInEmail({ body: { email, password: "long-enough-1" } });
    expect(ok.token).toEqual(expect.any(String));
    // the password is stored hashed, never as typed
    const [acc] = await db.select({ password: account.password }).from(account).where(eq(account.userId, u!.id));
    expect(acc.password).not.toContain("long-enough-1");
  });

  it("answers a sign-up for an email that already has an account like any other, without touching it", async () => {
    const email = "invited@example.com"; // made in the test above
    const before = await userByEmail(email);
    const res = await getAuth().api.signUpEmail({ body: { name: "Someone", email, password: "another-pass-1" } });
    expect(res.token).toBeNull();
    expect((await userByEmail(email))?.name).toBe(before?.name);
    await expect(getAuth().api.signInEmail({ body: { email, password: "another-pass-1" } })).rejects.toBeTruthy();
  });

  it("says plainly when new accounts are paused", async () => {
    const db = await getDb();
    await db.insert(user).values({ id: "counted1", name: "Counted", email: "counted@example.com", emailVerified: true });
    Object.assign(config, { ACCESS_MODE: "open", MAX_ACCOUNTS: 1 }); // that account fills the 1 place
    await expect(getAuth().api.signUpEmail({ body: { name: "Late", email: "late@example.com", password: "long-enough-1" } })).rejects.toMatchObject({
      body: { code: "SIGN_UPS_PAUSED" },
    });
  });

  it("refuses passwords shorter than 8 characters", async () => {
    Object.assign(config, { ACCESS_MODE: "open" });
    await expect(getAuth().api.signUpEmail({ body: { name: "Short", email: "short@example.com", password: "1234567" } })).rejects.toMatchObject({
      body: { code: "PASSWORD_TOO_SHORT" },
    });
  });
});

describe("the player profile", () => {
  it("checks what a player types", () => {
    const ok = profileInput.safeParse({ name: "  Ace ", riotId: "Ace#EUW1", region: "EU", rank: "Gold 2", peakRank: "", role: "Duelist", mainAgents: "", goal: "" });
    expect(ok.success && ok.data).toMatchObject({ name: "Ace", riotId: "Ace#EUW1", rank: "Gold 2", peakRank: null, mainAgents: null });
    const bad = profileInput.safeParse({ name: "", riotId: "no-tag", region: "Mars", rank: "Gold 9", peakRank: "", role: "", mainAgents: "", goal: "" });
    expect(bad.success).toBe(false);
    const fields = bad.success ? [] : bad.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["name", "riotId", "region", "rank"]));
  });

  it("saves the profile with the account, and deleting the account deletes it", async () => {
    const db = await getDb();
    await db.insert(user).values({ id: "prof1", name: "Old", email: "prof1@example.com", emailVerified: true });
    expect(await getProfile("prof1")).toMatchObject({ name: "Old", rank: null });
    const res = await saveProfile("prof1", { name: "New", riotId: "New#TAG", region: "NA", rank: "Radiant", peakRank: "Radiant", role: "Flex", mainAgents: "x", goal: "stay" });
    expect(res).toEqual({ ok: true });
    expect(await getProfile("prof1")).toMatchObject({ name: "New", riotId: "New#TAG", rank: "Radiant", goal: "stay" });
    expect(await saveProfile("prof1", { name: "New", riotId: "bad" })).toMatchObject({ ok: false, errors: { riotId: expect.any(String) } });
    await db.delete(user).where(eq(user.id, "prof1"));
    expect(await db.select().from(profile).where(eq(profile.userId, "prof1"))).toHaveLength(0);
  });
});
