import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { account } from "@/lib/db/schema";
import { isAdminEmail, mayEnter } from "@/lib/access";

export type CurrentUser = { id: string; email: string; name: string; isAdmin: boolean };

async function fromHeaders(h: Headers): Promise<CurrentUser | null> {
  await getDb(); // the development database is migrated before the first read
  const s = await getAuth().api.getSession({ headers: h });
  if (!s?.user) return null;
  // Checked on every request, so taking an address off the allow-list locks it out at once.
  if (!mayEnter(s.user.email)) return null;
  return { id: s.user.id, email: s.user.email, name: s.user.name, isAdmin: isAdminEmail(s.user.email) };
}

/** The signed-in user in a page or server action, or null. */
export async function currentUser(): Promise<CurrentUser | null> {
  return fromHeaders(await headers());
}

/** The signed-in user in a page; sends everyone else to sign in. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  return u;
}

/** The signed-in user in a route handler, or null (answer 401). */
export async function userFromRequest(req: Request): Promise<CurrentUser | null> {
  return fromHeaders(req.headers);
}

/** How this user can sign in besides an email link: a password, Discord. */
export async function signInMethods(userId: string): Promise<{ password: boolean; discord: boolean }> {
  const db = await getDb();
  const rows = await db.select({ provider: account.providerId, password: account.password }).from(account).where(eq(account.userId, userId));
  return { password: rows.some((r) => r.provider === "credential" && r.password), discord: rows.some((r) => r.provider === "discord") };
}

/** Whether a Discord account is linked to this user (it is when they signed in with Discord). */
export async function hasDiscord(userId: string): Promise<boolean> {
  return (await signInMethods(userId)).discord;
}
