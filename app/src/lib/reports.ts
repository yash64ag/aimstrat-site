import "server-only";
import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, clipBatch, job, result } from "@/lib/db/schema";
import { parseClipResult } from "@/lib/engine/parse";
import type { ClipReport } from "@/lib/engine/model";
import { ClipError } from "@/lib/errors";
import { getStorage } from "@/lib/storage";
import type { CurrentUser } from "@/lib/session";

/*
 * Reports: the clips a player adds together on the upload page (a folder, several files at once, or
 * one after another) belong to one report. Its page (/reports/[id]) combines their analyses into one
 * list of top problems, then shows each clip. Every function takes the user and only touches their rows.
 */

/** A report takes new clips for this long after it was started; after that, a new one starts. */
export const REPORT_OPEN_HOURS = 24;

export async function createReport(u: CurrentUser): Promise<{ id: string }> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(clipBatch).values({ id, userId: u.id });
  return { id };
}

async function ownReport(u: CurrentUser, id: string) {
  const db = await getDb();
  const [r] = await db.select().from(clipBatch).where(and(eq(clipBatch.id, id), eq(clipBatch.userId, u.id)));
  if (!r) throw new ClipError("No such report.", 404);
  return r;
}

/** The report a new upload joins: the given one if it's the player's, still open and not full; else a new one. */
export async function reportForUpload(u: CurrentUser, id: string | null | undefined): Promise<string> {
  if (!id) return (await createReport(u)).id;
  const r = await ownReport(u, id);
  if (Date.now() - r.createdAt.getTime() > REPORT_OPEN_HOURS * 3600_000) {
    throw new ClipError("This report is closed to new clips. Start a new report.", 409);
  }
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(clip).where(eq(clip.batchId, r.id));
  if (n >= config.MAX_CLIPS_PER_REPORT) {
    throw new ClipError(`A report holds up to ${config.MAX_CLIPS_PER_REPORT} clips. Start a new report for more.`, 429);
  }
  return r.id;
}

export type ReportClipStatus = {
  id: string;
  name: string;
  status: string;
  progress: number;
  stage: string | null;
  ahead: number;
  reason: string | null;
};

/** Each clip's state, for the upload page's list and the report page while clips are still being read. */
export async function reportStatus(u: CurrentUser, id: string) {
  const r = await ownReport(u, id);
  const db = await getDb();
  const clips = await db
    .select({ id: clip.id, name: clip.originalName, status: clip.status, rejectReason: clip.rejectReason, error: clip.error })
    .from(clip)
    .where(eq(clip.batchId, r.id))
    .orderBy(asc(clip.createdAt));
  const ids = clips.map((c) => c.id);
  const jobs = ids.length
    ? await db
        .select({ clipId: job.clipId, status: job.status, progress: job.progress, stage: job.stage, createdAt: job.createdAt })
        .from(job)
        .where(inArray(job.clipId, ids))
        .orderBy(desc(job.createdAt))
    : [];
  const latest = new Map<string, (typeof jobs)[number]>();
  for (const j of jobs) if (!latest.has(j.clipId)) latest.set(j.clipId, j);
  // Queue position: jobs from anyone that are waiting or running and were queued earlier.
  const waiting = await db
    .select({ createdAt: job.createdAt })
    .from(job)
    .where(inArray(job.status, ["queued", "running"]));
  const out: ReportClipStatus[] = clips.map((c) => {
    const j = latest.get(c.id);
    const ahead = c.status === "queued" && j ? waiting.filter((w) => w.createdAt < j.createdAt).length : 0;
    return {
      id: c.id,
      name: c.name,
      status: c.status,
      progress: j?.progress ?? 0,
      stage: j?.stage ?? null,
      ahead,
      reason: c.status === "rejected" ? c.rejectReason : c.status === "failed" ? c.error : null,
    };
  });
  const pending = out.filter((c) => c.status === "uploading" || c.status === "queued" || c.status === "analysing").length;
  return { id: r.id, createdAt: r.createdAt, clips: out, pending, finished: out.length > 0 && pending === 0 };
}

export type ReportClip = {
  id: string;
  name: string;
  status: string;
  createdAt: Date;
  durationS: number | null;
  fps: number | null;
  reason: string | null;
  report: ClipReport | null;
  videoUrl: string | null;
  videoDeleted: boolean;
};

/** A report with every clip, and each analysed clip's parsed result and a signed video link. */
export async function reportWithClips(u: CurrentUser, id: string) {
  const r = await ownReport(u, id);
  const db = await getDb();
  const rows = await db
    .select({ c: clip, data: result.data })
    .from(clip)
    .leftJoin(result, eq(result.clipId, clip.id))
    .where(eq(clip.batchId, r.id))
    .orderBy(asc(clip.createdAt));
  const storage = getStorage();
  const clips: ReportClip[] = [];
  for (const { c, data } of rows) {
    let report: ClipReport | null = null;
    if (c.status === "done" && data) {
      try {
        report = parseClipResult(data);
      } catch {
        /* an old result the current parser can't read is shown as unreadable, not fatal */
      }
    }
    clips.push({
      id: c.id,
      name: c.originalName,
      status: c.status,
      createdAt: c.createdAt,
      durationS: c.durationS,
      fps: c.fps,
      reason: c.status === "rejected" ? c.rejectReason : c.status === "failed" ? c.error : null,
      report,
      videoUrl: report && !c.videoDeletedAt ? await storage.signGet(c.storageKey, 60 * 60 * 3) : null,
      videoDeleted: Boolean(c.videoDeletedAt),
    });
  }
  const open = Date.now() - r.createdAt.getTime() < REPORT_OPEN_HOURS * 3600_000;
  return { id: r.id, createdAt: r.createdAt, open, clips };
}

export type ClipStep = { id: string; name: string; number: number };

/**
 * Where a clip sits in its report, for the clip page's previous and next buttons: its number (as the
 * report page numbers the clips), how many clips the report has, and the nearest analysed clip on each
 * side (clips that couldn't be analysed are skipped, so the buttons never lead to a dead end).
 */
export async function clipNeighbours(u: CurrentUser, reportId: string, clipId: string) {
  const r = await ownReport(u, reportId);
  const db = await getDb();
  const rows = await db
    .select({ id: clip.id, name: clip.originalName, status: clip.status })
    .from(clip)
    .where(eq(clip.batchId, r.id))
    .orderBy(asc(clip.createdAt));
  const at = rows.findIndex((c) => c.id === clipId);
  const step = (k: number): ClipStep => ({ id: rows[k].id, name: rows[k].name, number: k + 1 });
  let prev: ClipStep | null = null;
  let next: ClipStep | null = null;
  for (let k = at - 1; k >= 0 && !prev; k--) if (rows[k].status === "done") prev = step(k);
  for (let k = at + 1; k < rows.length && !next; k++) if (rows[k].status === "done") next = step(k);
  return { number: at + 1, total: rows.length, prev, next };
}

/** The player's reports, newest first, with how many clips each has and how many are finished. */
export async function listReports(u: CurrentUser) {
  const db = await getDb();
  const rows = await db
    .select({
      id: clipBatch.id,
      createdAt: clipBatch.createdAt,
      clips: sql<number>`count(${clip.id})::int`,
      analysed: sql<number>`count(*) FILTER (WHERE ${clip.status} = 'done')::int`,
      pending: sql<number>`count(*) FILTER (WHERE ${clip.status} IN ('uploading', 'queued', 'analysing'))::int`,
    })
    .from(clipBatch)
    .leftJoin(clip, eq(clip.batchId, clipBatch.id))
    .where(eq(clipBatch.userId, u.id))
    .groupBy(clipBatch.id, clipBatch.createdAt)
    .orderBy(desc(clipBatch.createdAt));
  return rows.filter((r) => r.clips > 0);
}
