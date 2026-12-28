import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, clipBatch, preferences, result, user } from "@/lib/db/schema";
import { analysisDoneEmail, reportReadyEmail, sendEmail } from "@/lib/email";

const PENDING = new Set(["uploading", "queued", "analysing"]);

/**
 * Called when a clip finishes (analysed, failed for good, or refused). Once every clip in its report
 * is finished, the player gets one email for the whole report (if they want emails), not one per
 * clip. A clip added later gets the report a new email once everything is finished again.
 * Clips from before reports existed keep their own email.
 */
export async function notifyIfReportFinished(clipId: string): Promise<void> {
  const db = await getDb();
  const [c] = await db
    .select({ batchId: clip.batchId, userId: clip.userId, status: clip.status, name: clip.originalName })
    .from(clip)
    .where(eq(clip.id, clipId));
  if (!c) return;
  const [who] = await db
    .select({ email: user.email, wants: preferences.emailWhenDone })
    .from(user)
    .leftJoin(preferences, eq(preferences.userId, user.id))
    .where(eq(user.id, c.userId));
  if (!who) return;

  if (!c.batchId) {
    if (c.status !== "done" || who.wants === false) return;
    const [r] = await db.select({ data: result.data }).from(result).where(eq(result.clipId, clipId));
    const fights = Array.isArray((r?.data as { fights?: unknown[] } | undefined)?.fights) ? (r!.data as { fights: unknown[] }).fights.length : 0;
    await sendEmail({ ...analysisDoneEmail(c.name, `${config.APP_URL}/clips/${clipId}`, fights), to: who.email }, "notice");
    return;
  }

  const clips = await db.select({ status: clip.status }).from(clip).where(eq(clip.batchId, c.batchId));
  if (clips.some((x) => PENDING.has(x.status))) return;
  const finished = clips.length;
  const analysed = clips.filter((x) => x.status === "done").length;
  // Claim the email atomically, so two workers finishing at once send it once.
  const claimed = await db
    .update(clipBatch)
    .set({ notifiedAt: sql`now()`, notifiedClips: finished })
    .where(and(eq(clipBatch.id, c.batchId), lt(clipBatch.notifiedClips, finished)))
    .returning({ id: clipBatch.id });
  if (!claimed.length || analysed === 0 || who.wants === false) return;
  await sendEmail({ ...reportReadyEmail(finished, analysed, `${config.APP_URL}/reports/${c.batchId}`), to: who.email }, "notice");
}
