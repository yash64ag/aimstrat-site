import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import { and, desc, eq, inArray, isNull, lt, not, sql } from "drizzle-orm";
import { config, limits } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, clipBatch, job, result, user, type ClipStatus } from "@/lib/db/schema";
import { clipCount, dayAndMonth, usageFor } from "@/lib/usage";
import { getStorage, clipKey } from "@/lib/storage";
import { probeVideo } from "@/lib/upload/mp4";
import { checkFile, checkVideo, contentTypeFor, extensionOf, partSizeFor } from "@/lib/upload/rules";
import { enqueue } from "@/lib/jobs";
import { ClipError } from "@/lib/errors";
import { notifyIfReportFinished } from "@/lib/notify";
import { reportForUpload } from "@/lib/reports";
import { keptForTraining } from "@/lib/feedback";
import { parseClipResult } from "@/lib/engine/parse";
import type { ClipReport } from "@/lib/engine/model";
import type { CurrentUser } from "@/lib/session";

/* Everything a player does with their clips. Every function takes the user and only touches their rows. */

export { ClipError };

const PART_URL_SECONDS = 60 * 60;

export async function startUpload(u: CurrentUser, input: { name: string; size: number; reportId?: string | null }) {
  const name = input.name.slice(0, 200);
  const problems = checkFile(name, input.size, limits);
  if (problems.length) throw new ClipError(problems.join(" "));

  if (config.STORAGE_DRIVER !== "s3" && config.LOCAL_DATA_DIR !== ":memory:") {
    try {
      const s = fs.statfsSync(config.LOCAL_DATA_DIR);
      if ((s.bavail * s.bsize) / 1024 ** 3 < config.MIN_FREE_DISK_GB) {
        throw new ClipError("Uploads are paused for a moment while we free up space. Try again later.", 503);
      }
    } catch (e) {
      if (e instanceof ClipError) throw e; // a disk we can't measure doesn't block uploads
    }
  }
  const db = await getDb();
  const usage = await usageFor(u);
  if (usage.siteFull) {
    throw new ClipError(
      `Free uploads are full for this month. They open again on ${dayAndMonth(usage.resetsOn)}, or straight away on a paid plan.`,
      429,
      "site_full",
    );
  }
  if (usage.used >= usage.limit) {
    throw new ClipError(
      `You've used this month's ${clipCount(usage.limit)}. You get ${usage.limit} more on ${dayAndMonth(usage.resetsOn)}${usage.plan === "elite" ? "" : ", or more now with a bigger plan"}.`,
      429,
      "out_of_clips",
    );
  }

  // The report it joins: the one the upload page is filling, or a new one.
  const batchId = await reportForUpload(u, input.reportId);
  const id = crypto.randomUUID();
  const ext = extensionOf(name);
  const key = clipKey(u.id, id, ext === "m4v" ? "mp4" : ext);
  const contentType = contentTypeFor(ext);
  const { uploadId } = await getStorage().createMultipart(key, contentType);
  const partSize = partSizeFor(input.size);
  await db.insert(clip).values({
    id,
    userId: u.id,
    batchId,
    originalName: name,
    contentType,
    sizeBytes: input.size,
    storageKey: key,
    multipartUploadId: uploadId,
    partSize,
  });
  return { clipId: id, reportId: batchId, partSize, partCount: Math.ceil(input.size / partSize) };
}

async function ownClip(u: CurrentUser, clipId: string) {
  const db = await getDb();
  const [c] = await db.select().from(clip).where(and(eq(clip.id, clipId), eq(clip.userId, u.id)));
  if (!c) throw new ClipError("No such clip.", 404);
  return c;
}

async function uploading(u: CurrentUser, clipId: string) {
  const c = await ownClip(u, clipId);
  if (c.status !== "uploading" || !c.multipartUploadId) throw new ClipError("This clip isn't being uploaded.", 409);
  return c as typeof c & { multipartUploadId: string };
}

export async function signParts(u: CurrentUser, clipId: string, partNumbers: number[]) {
  const c = await uploading(u, clipId);
  const count = Math.ceil(c.sizeBytes / c.partSize);
  const storage = getStorage();
  const urls: Record<number, string> = {};
  for (const n of partNumbers.slice(0, 50)) {
    if (!Number.isInteger(n) || n < 1 || n > count) throw new ClipError("Bad part number.");
    urls[n] = await storage.signPart(c.storageKey, c.multipartUploadId, n, PART_URL_SECONDS);
  }
  return urls;
}

export async function uploadedParts(u: CurrentUser, clipId: string) {
  const c = await uploading(u, clipId);
  const parts = await getStorage().listParts(c.storageKey, c.multipartUploadId);
  return { partSize: c.partSize, partCount: Math.ceil(c.sizeBytes / c.partSize), done: parts.map((p) => p.partNumber) };
}

/**
 * The browser says every part is sent. Joins the parts, reads the file's own header, and either
 * queues the clip or refuses it (deleting the video) with the reason.
 */
export async function finishUpload(u: CurrentUser, clipId: string, reportId?: string | null) {
  const c = await uploading(u, clipId);
  // A resumed upload (started on an earlier visit) joins the report the upload page is filling now.
  if (reportId && reportId !== c.batchId) {
    const batchId = await reportForUpload(u, reportId);
    const db = await getDb();
    await db.update(clip).set({ batchId }).where(eq(clip.id, c.id));
  }
  const storage = getStorage();
  const count = Math.ceil(c.sizeBytes / c.partSize);
  const parts = await storage.listParts(c.storageKey, c.multipartUploadId);
  const missing = [];
  for (let n = 1; n <= count; n++) {
    const p = parts.find((x) => x.partNumber === n);
    const want = n < count ? c.partSize : c.sizeBytes - c.partSize * (count - 1);
    if (!p || p.size !== want) missing.push(n);
  }
  if (missing.length) throw new ClipError(`Parts missing or incomplete: ${missing.slice(0, 10).join(", ")}.`, 409);
  await storage.completeMultipart(c.storageKey, c.multipartUploadId, parts);

  const db = await getDb();
  const size = (await storage.size(c.storageKey)) ?? c.sizeBytes;
  let reason: string | null = null;
  let info = null;
  try {
    info = await probeVideo((s, e) => storage.readRange(c.storageKey, s, e), size);
    const { problems } = checkVideo(info, limits);
    if (problems.length) reason = problems.join(" ");
  } catch (e) {
    reason = e instanceof Error ? e.message : "This file couldn't be read as a video.";
  }
  await db
    .update(clip)
    .set({
      multipartUploadId: null,
      uploadedAt: new Date(),
      durationS: info?.durationS ?? null,
      width: info?.width ?? null,
      height: info?.height ?? null,
      fps: info?.fps ?? null,
      codec: info?.codec ?? null,
      ...(reason ? { status: "rejected" as ClipStatus, rejectReason: reason, videoDeletedAt: new Date() } : {}),
    })
    .where(eq(clip.id, c.id));
  if (reason) {
    await storage.delete(c.storageKey);
    await notifyIfReportFinished(c.id).catch(() => undefined); // the last clip of a report may be the refused one
    return { status: "rejected" as const, reason };
  }
  await enqueue(c.id);
  return { status: "queued" as const };
}

export async function cancelUpload(u: CurrentUser, clipId: string) {
  const c = await uploading(u, clipId);
  await getStorage().abortMultipart(c.storageKey, c.multipartUploadId).catch(() => undefined);
  const db = await getDb();
  await db.delete(clip).where(eq(clip.id, c.id));
}

/** Deletes a clip: the video in storage, the analysis, the job. Nothing is kept. */
export async function deleteClip(u: CurrentUser, clipId: string) {
  const c = await ownClip(u, clipId);
  const storage = getStorage();
  if (c.multipartUploadId) await storage.abortMultipart(c.storageKey, c.multipartUploadId).catch(() => undefined);
  await storage.delete(c.storageKey).catch(() => undefined);
  const db = await getDb();
  await db.delete(clip).where(eq(clip.id, c.id));
}

/** Deletes the account and everything in it. */
export async function deleteAccount(u: CurrentUser) {
  const db = await getDb();
  const clips = await db.select().from(clip).where(eq(clip.userId, u.id));
  const storage = getStorage();
  for (const c of clips) {
    if (c.multipartUploadId) await storage.abortMultipart(c.storageKey, c.multipartUploadId).catch(() => undefined);
    await storage.delete(c.storageKey).catch(() => undefined);
  }
  await db.delete(user).where(eq(user.id, u.id)); // clips, jobs, results, sessions follow (cascade)
}

export type ClipRow = Awaited<ReturnType<typeof listClips>>[number];

export async function listClips(u: CurrentUser) {
  const db = await getDb();
  return db
    .select({
      id: clip.id,
      name: clip.originalName,
      status: clip.status,
      batchId: clip.batchId,
      createdAt: clip.createdAt,
      durationS: clip.durationS,
      rejectReason: clip.rejectReason,
      error: clip.error,
      videoDeletedAt: clip.videoDeletedAt,
    })
    .from(clip)
    .where(eq(clip.userId, u.id))
    .orderBy(desc(clip.createdAt));
}

export async function clipStatus(u: CurrentUser, clipId: string) {
  const c = await ownClip(u, clipId);
  const db = await getDb();
  const [j] = await db.select().from(job).where(eq(job.clipId, c.id)).orderBy(desc(job.createdAt)).limit(1);
  let ahead = 0;
  if (c.status === "queued" && j) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(job)
      .where(and(inArray(job.status, ["queued", "running"]), lt(job.createdAt, j.createdAt)));
    ahead = n;
  }
  return {
    id: c.id,
    status: c.status,
    rejectReason: c.rejectReason,
    error: c.error,
    progress: j?.progress ?? 0,
    stage: j?.stage ?? null,
    attempts: j?.attempts ?? 0,
    ahead,
  };
}

export async function clipWithReport(u: CurrentUser, clipId: string) {
  const c = await ownClip(u, clipId);
  const db = await getDb();
  const [r] = await db.select().from(result).where(eq(result.clipId, c.id));
  let report: ClipReport | null = null;
  let reportError: string | null = null;
  if (r) {
    try {
      report = parseClipResult(r.data);
    } catch (e) {
      reportError = e instanceof Error ? e.message : String(e);
    }
  }
  const videoUrl = c.videoDeletedAt || c.status === "uploading" ? null : await getStorage().signGet(c.storageKey, 60 * 60 * 3);
  return { clip: c, report, reportError, videoUrl };
}

/** Every finished clip's report, oldest first (for "what to work on" and progress). */
export async function allReports(u: CurrentUser) {
  const db = await getDb();
  const rows = await db
    .select({ id: clip.id, name: clip.originalName, createdAt: clip.createdAt, data: result.data })
    .from(clip)
    .innerJoin(result, eq(result.clipId, clip.id))
    .where(and(eq(clip.userId, u.id), eq(clip.status, "done")))
    .orderBy(clip.createdAt);
  const out: { clipId: string; name: string; when: Date; report: ClipReport }[] = [];
  for (const r of rows) {
    try {
      out.push({ clipId: r.id, name: r.name, when: r.createdAt, report: parseClipResult(r.data) });
    } catch {
      /* an old result the current parser can't read is skipped, not fatal */
    }
  }
  return out;
}

/**
 * Privacy clean-up (run daily): deletes videos older than CLIP_RETENTION_DAYS (the analysis
 * stays until the player deletes it), and uploads abandoned for over a day. A video is kept while it
 * has a misread report waiting for review or approved for training, and only while the player allows
 * training use (Settings says such clips may be kept longer).
 */
export async function cleanUp() {
  const db = await getDb();
  const storage = getStorage();
  const cutoff = new Date(Date.now() - config.CLIP_RETENTION_DAYS * 86400_000);
  const old = await db
    .select()
    .from(clip)
    .where(
      and(
        isNull(clip.videoDeletedAt),
        lt(clip.createdAt, cutoff),
        inArray(clip.status, ["done", "failed", "rejected"]),
        not(keptForTraining()),
      ),
    );
  for (const c of old) {
    await storage.delete(c.storageKey).catch(() => undefined);
    await db.update(clip).set({ videoDeletedAt: new Date() }).where(eq(clip.id, c.id));
  }
  const stale = await db
    .select()
    .from(clip)
    .where(and(eq(clip.status, "uploading"), lt(clip.createdAt, new Date(Date.now() - 86400_000))));
  for (const c of stale) {
    if (c.multipartUploadId) await storage.abortMultipart(c.storageKey, c.multipartUploadId).catch(() => undefined);
    await db.delete(clip).where(eq(clip.id, c.id));
  }
  // Reports left empty for a day (every clip deleted, or none ever finished uploading).
  const empty = await db
    .delete(clipBatch)
    .where(
      and(
        lt(clipBatch.createdAt, new Date(Date.now() - 86400_000)),
        sql`NOT EXISTS (SELECT 1 FROM ${clip} WHERE ${clip.batchId} = ${clipBatch.id})`,
      ),
    )
    .returning({ id: clipBatch.id });
  return { videosDeleted: old.length, abandonedUploads: stale.length, emptyReports: empty.length };
}
