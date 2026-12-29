import "server-only";
import crypto from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { type FightReportStatus, clip, fightReport, preferences, result, user } from "@/lib/db/schema";
import { readRawClipResult } from "@/lib/engine/raw";
import { ClipError } from "@/lib/errors";
import { DESCRIPTION_MAX, FIGHT_KINDS, MISSED_FIGHT, MOMENT_OTHER } from "@/lib/feedback-kinds";
import { setPrefs } from "@/lib/preferences";
import type { CurrentUser } from "@/lib/session";
import { getStorage } from "@/lib/storage";

/*
 * The feedback bank. A player reports that the engine misread one of their fights (or missed one),
 * saying what really happened; the owner approves or rejects each report on /admin/feedback. Only
 * approved reports from players who allow training use (Settings) are handed to the engine's
 * training, and only while they still allow it.
 */

export type ReportInput = {
  fightId?: string | null;
  at?: number | null;
  kinds: string[];
  description: string;
  allowTraining?: boolean;
};

export async function reportFight(u: CurrentUser, clipId: string, input: ReportInput) {
  const db = await getDb();
  const [c] = await db.select().from(clip).where(and(eq(clip.id, clipId), eq(clip.userId, u.id)));
  if (!c) throw new ClipError("No such clip.", 404);
  const [r] = await db.select().from(result).where(eq(result.clipId, c.id));
  if (c.status !== "done" || !r) throw new ClipError("This clip has no analysis to report on yet.", 409);
  const description = (input.description ?? "").trim().slice(0, DESCRIPTION_MAX);
  const raw = readRawClipResult(r.data);

  let row: { fightId: string | null; fightIndex: number | null; fromS: number; toS: number; kinds: string[]; fight: unknown };
  if (input.fightId) {
    const kinds = [...new Set(input.kinds)].filter((k) => FIGHT_KINDS.includes(k));
    if (kinds.length === 0) throw new ClipError("Pick at least one thing that's wrong.");
    if (kinds.includes("other") && description.length < 3) throw new ClipError("Say what's wrong in the box.");
    const ordered = [...raw.fights].sort((a, b) => a.enemy_seen_from_s - b.enemy_seen_from_s);
    const i = ordered.findIndex((f) => f.fight_id === input.fightId);
    if (i < 0) throw new ClipError("That fight isn't in this clip's analysis.", 404);
    const f = ordered[i];
    row = { fightId: f.fight_id, fightIndex: i + 1, fromS: f.enemy_seen_from_s, toS: f.to_s, kinds, fight: f };
  } else {
    const at = Number(input.at);
    const end = c.durationS ?? raw.clip?.duration_s ?? Infinity;
    if (!Number.isFinite(at) || at < 0 || at > end + 1) throw new ClipError("Pick a moment in the clip.");
    if (description.length < 3) throw new ClipError("Say what happened at this moment.");
    const kind = input.kinds.includes(MOMENT_OTHER) ? MOMENT_OTHER : MISSED_FIGHT;
    row = { fightId: null, fightIndex: null, fromS: at, toS: at, kinds: [kind], fight: null };
  }
  if (input.allowTraining) await setPrefs(u.id, { trainingOptIn: true });
  const id = crypto.randomUUID();
  await db.insert(fightReport).values({
    id,
    userId: u.id,
    clipId: c.id,
    ...row,
    description,
    engineVersion: r.engineVersion,
  });
  return { id };
}

/** The player's own reports on these clips, by clip, so the pages can say which fights they already reported. */
export async function reportedFights(u: CurrentUser, clipIds: string[]) {
  const out: Record<string, { fightId: string | null; fromS: number }[]> = Object.fromEntries(clipIds.map((id) => [id, []]));
  if (!clipIds.length) return out;
  const db = await getDb();
  const rows = await db
    .select({ clipId: fightReport.clipId, fightId: fightReport.fightId, fromS: fightReport.fromS })
    .from(fightReport)
    .where(and(inArray(fightReport.clipId, clipIds), eq(fightReport.userId, u.id)))
    .orderBy(fightReport.createdAt);
  for (const r of rows) out[r.clipId]?.push({ fightId: r.fightId, fromS: r.fromS });
  return out;
}

export type BankItem = Awaited<ReturnType<typeof listBank>>[number];

/** The owner's review list: newest first, with a link to the moment of the video when it still exists. */
export async function listBank(status: FightReportStatus, limit = 100) {
  const db = await getDb();
  const rows = await db
    .select({
      id: fightReport.id,
      clipId: fightReport.clipId,
      clipName: clip.originalName,
      storageKey: clip.storageKey,
      videoDeletedAt: clip.videoDeletedAt,
      email: user.email,
      fightIndex: fightReport.fightIndex,
      fromS: fightReport.fromS,
      toS: fightReport.toS,
      kinds: fightReport.kinds,
      description: fightReport.description,
      engineVersion: fightReport.engineVersion,
      status: fightReport.status,
      createdAt: fightReport.createdAt,
      reviewedAt: fightReport.reviewedAt,
      trainingOptIn: preferences.trainingOptIn,
    })
    .from(fightReport)
    .innerJoin(clip, eq(clip.id, fightReport.clipId))
    .innerJoin(user, eq(user.id, fightReport.userId))
    .leftJoin(preferences, eq(preferences.userId, fightReport.userId))
    .where(eq(fightReport.status, status))
    .orderBy(desc(fightReport.createdAt))
    .limit(limit);
  const storage = getStorage();
  return Promise.all(
    rows.map(async ({ storageKey, ...r }) => ({
      ...r,
      trainingAllowed: Boolean(r.trainingOptIn),
      videoUrl: r.videoDeletedAt ? null : await storage.signGet(storageKey, 60 * 60 * 3),
    })),
  );
}

export async function bankCounts(): Promise<Record<FightReportStatus, number>> {
  const db = await getDb();
  const rows = await db
    .select({ status: fightReport.status, n: sql<number>`count(*)::int` })
    .from(fightReport)
    .groupBy(fightReport.status);
  const out = { new: 0, approved: 0, rejected: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

export async function reviewReport(id: string, status: FightReportStatus) {
  const db = await getDb();
  const [r] = await db
    .update(fightReport)
    .set({ status, reviewedAt: status === "new" ? null : new Date() })
    .where(eq(fightReport.id, id))
    .returning({ id: fightReport.id });
  if (!r) throw new ClipError("No such report.", 404);
}

/**
 * Approved reports the engine's training may use: the player allows training use now, and the
 * video still exists. Each comes with a link to the video (valid for a day) and the fight as the
 * engine read it. Shape documented in docs/FEEDBACK_BANK.md.
 */
export async function trainingPoints() {
  const db = await getDb();
  const rows = await db
    .select({
      id: fightReport.id,
      clipId: fightReport.clipId,
      storageKey: clip.storageKey,
      fightId: fightReport.fightId,
      fightIndex: fightReport.fightIndex,
      fromS: fightReport.fromS,
      toS: fightReport.toS,
      kinds: fightReport.kinds,
      description: fightReport.description,
      engineVersion: fightReport.engineVersion,
      fight: fightReport.fight,
      approvedAt: fightReport.reviewedAt,
    })
    .from(fightReport)
    .innerJoin(clip, eq(clip.id, fightReport.clipId))
    .innerJoin(preferences, eq(preferences.userId, fightReport.userId))
    .where(and(eq(fightReport.status, "approved"), eq(preferences.trainingOptIn, true), sql`${clip.videoDeletedAt} IS NULL`))
    .orderBy(fightReport.reviewedAt);
  const storage = getStorage();
  return Promise.all(
    rows.map(async (r) => ({
      report_id: r.id,
      approved_at: r.approvedAt?.toISOString() ?? null,
      clip_id: r.clipId,
      video_url: await storage.signGet(r.storageKey, 60 * 60 * 24),
      engine_version: r.engineVersion,
      fight_id: r.fightId,
      fight_index: r.fightIndex,
      from_s: r.fromS,
      to_s: r.toS,
      kinds: r.kinds,
      description: r.description,
      fight: r.fight,
    })),
  );
}

/** Clips whose video the daily clean-up keeps: an open or approved report, from a player who allows training use. */
export function keptForTraining() {
  return sql`EXISTS (SELECT 1 FROM ${fightReport} JOIN ${preferences} ON ${preferences.userId} = ${fightReport.userId}
    WHERE ${fightReport.clipId} = ${clip.id} AND ${fightReport.status} IN ('new', 'approved') AND ${preferences.trainingOptIn})`;
}

