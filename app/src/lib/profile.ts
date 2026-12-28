import "server-only";
import { and, count, eq, min } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { clip, profile, user } from "@/lib/db/schema";

/*
 * The player's profile: who they are as a player, kept with their account. It shapes nothing in the
 * analysis (the engine reads only the clip); it's for the player's own record, and later for
 * comparing against players of the same rank. Deleting the account deletes it (cascade).
 */

export const REGIONS = ["EU", "NA", "AP", "KR", "LATAM", "BR"] as const;
export const ROLES = ["Duelist", "Initiator", "Controller", "Sentinel", "Flex"] as const;
export const RANK_TIERS = ["Iron", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ascendant", "Immortal"] as const;
/** Every rank a player can pick: "Iron 1" … "Immortal 3", then "Radiant". */
export const RANKS = [...RANK_TIERS.flatMap((t) => [1, 2, 3].map((n) => `${t} ${n}`)), "Radiant"] as const;

const optional = (schema: z.ZodString) =>
  z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(schema.nullable());

const oneOf = (values: readonly string[]) =>
  z
    .string()
    .trim()
    .transform((v) => v || null)
    .refine((v) => v === null || values.includes(v), "Pick one from the list.");

export const profileInput = z.object({
  name: z.string().trim().min(1, "Give a name.").max(60, "Keep it under 60 characters."),
  riotId: optional(z.string().max(40).regex(/^[^#]{3,16}#[A-Za-z0-9]{3,5}$/, "Write it as Name#TAG, like it shows in the game.")),
  region: oneOf(REGIONS),
  rank: oneOf(RANKS),
  peakRank: oneOf(RANKS),
  role: oneOf(ROLES),
  mainAgents: optional(z.string().max(80, "Keep it under 80 characters.")),
  goal: optional(z.string().max(200, "Keep it under 200 characters.")),
});

export type Profile = {
  name: string;
  riotId: string | null;
  region: string | null;
  rank: string | null;
  peakRank: string | null;
  role: string | null;
  mainAgents: string | null;
  goal: string | null;
};

export async function getProfile(userId: string): Promise<Profile> {
  const db = await getDb();
  const [row] = await db
    .select({
      name: user.name,
      riotId: profile.riotId,
      region: profile.region,
      rank: profile.rank,
      peakRank: profile.peakRank,
      role: profile.role,
      mainAgents: profile.mainAgents,
      goal: profile.goal,
    })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(eq(user.id, userId));
  return row ?? { name: "", riotId: null, region: null, rank: null, peakRank: null, role: null, mainAgents: null, goal: null };
}

export type ProfileResult = { ok: true } | { ok: false; errors: Record<string, string> };

export async function saveProfile(userId: string, raw: Record<string, unknown>): Promise<ProfileResult> {
  const parsed = profileInput.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, errors };
  }
  const { name, ...rest } = parsed.data;
  const db = await getDb();
  await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
  const values = { userId, ...rest, updatedAt: new Date() };
  await db.insert(profile).values(values).onConflictDoUpdate({ target: profile.userId, set: values });
  return { ok: true };
}

/** The player's record so far: when they joined, how many clips were analysed, when the first was. */
export async function playerRecord(userId: string): Promise<{ joined: Date | null; clipsAnalysed: number; firstClip: Date | null }> {
  const db = await getDb();
  const [[u], [c]] = await Promise.all([
    db.select({ joined: user.createdAt }).from(user).where(eq(user.id, userId)),
    db
      .select({ n: count(), first: min(clip.createdAt) })
      .from(clip)
      .where(and(eq(clip.userId, userId), eq(clip.status, "done"))),
  ]);
  return { joined: u?.joined ?? null, clipsAnalysed: Number(c?.n ?? 0), firstClip: c?.first ?? null };
}
