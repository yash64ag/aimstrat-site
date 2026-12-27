import "server-only";
import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, job, result } from "@/lib/db/schema";
import { parseClipResult } from "@/lib/engine/parse";
import { recordError } from "@/lib/monitor";
import { notifyIfReportFinished } from "@/lib/notify";

/*
 * The analysis queue: a table in Postgres. A worker claims the oldest waiting job with
 * FOR UPDATE SKIP LOCKED (two workers never get the same one) and holds it on a lease it renews
 * with heartbeats. A worker that disappears loses the lease and the job goes back to the queue,
 * up to JOB_MAX_ATTEMPTS tries. Workers talk to this over HTTP (src/app/api/worker), so a GPU
 * machine never holds database credentials. See docs/WORKER_CONTRACT.md.
 */

/** db.execute() returns { rows } with PGlite and a plain array with postgres.js. */
function rowsOf<T>(r: unknown): T[] {
  return Array.isArray(r) ? (r as T[]) : ((r as { rows?: T[] }).rows ?? []);
}

export type ClaimedJob = { jobId: string; clipId: string; attempt: number; storageKey: string };

export async function enqueue(clipId: string): Promise<string> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(job).values({ id, clipId, maxAttempts: config.JOB_MAX_ATTEMPTS });
  await db.update(clip).set({ status: "queued", error: null }).where(eq(clip.id, clipId));
  void wakeIfRoom(id);
  return id;
}

/** Jobs a worker holds right now (running, lease not run out). */
async function runningCount(): Promise<number> {
  const db = await getDb();
  const r = await db.execute(sql`SELECT count(*)::int AS n FROM ${job} WHERE status = 'running' AND lease_until >= now()`);
  return rowsOf<{ n: number }>(r)[0]?.n ?? 0;
}

/**
 * Wakes a worker for a newly queued job, unless WORKER_MAX_PARALLEL workers are already busy: a
 * busy worker takes the next job when it finishes its own, so a batch of clips is read by a few
 * GPUs one after another instead of one GPU per clip (each GPU is billed for starting and idling).
 */
async function wakeIfRoom(jobId: string): Promise<void> {
  try {
    if ((await runningCount()) >= config.WORKER_MAX_PARALLEL) return;
  } catch (e) {
    recordError("jobs/wake check", e);
  }
  await wakeWorker({ job_id: jobId });
}

let lastWarmAt = 0;

/**
 * When an upload starts: wake a GPU so it is ready by the time the clip is uploaded, unless one is
 * already busy or was woken in the last 90 s (several clips uploading in a row need one warm-up).
 */
export async function warmForUpload(): Promise<void> {
  if (!config.WORKER_WAKE_URL || Date.now() - lastWarmAt < 90_000) return;
  try {
    if ((await runningCount()) > 0) return;
  } catch {
    /* warm anyway */
  }
  lastWarmAt = Date.now();
  await wakeWorker({ warm: true });
}

/**
 * How many more workers would be useful now: the jobs waiting, but no more than WORKER_MAX_PARALLEL
 * workers in all. Answered to the worker's safety check (GET /api/worker/queue, field `waiting`).
 */
export async function workersWanted(): Promise<number> {
  const [waiting, running] = await Promise.all([waitingCount(), runningCount()]);
  return Math.max(0, Math.min(waiting, config.WORKER_MAX_PARALLEL - running));
}

/**
 * Tells a serverless worker there is work (Modal, RunPod...). Best effort: the worker also checks the
 * queue every few minutes (GET /api/worker/queue). { warm: true } when an upload begins, so a GPU is
 * starting while the clip uploads; { job_id } when the clip is queued.
 */
export async function wakeWorker(message: { job_id: string } | { warm: true }): Promise<void> {
  if (!config.WORKER_WAKE_URL) return;
  try {
    const res = await fetch(config.WORKER_WAKE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.WORKER_WAKE_TOKEN ? { Authorization: `Bearer ${config.WORKER_WAKE_TOKEN}` } : {}),
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) recordError("jobs/wake worker", new Error(`the worker's wake address answered ${res.status}`));
  } catch (e) {
    recordError("jobs/wake worker", e);
  }
}

/** Jobs a worker could claim right now (the same test as claim()). For the worker's safety check. */
export async function waitingCount(): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    sql`SELECT count(*)::int AS n FROM ${job} j
        WHERE (j.status = 'queued' AND j.run_after <= now())
           OR (j.status = 'running' AND j.lease_until < now() AND j.attempts < j.max_attempts)`,
  );
  return rowsOf<{ n: number }>(r)[0]?.n ?? 0;
}

/** Jobs whose lease ran out after their last allowed try are failed for good. */
async function expireAbandoned(): Promise<void> {
  const db = await getDb();
  const dead = await db
    .update(job)
    .set({ status: "failed", error: "The worker stopped responding.", finishedAt: sql`now()` })
    .where(and(eq(job.status, "running"), sql`${job.leaseUntil} < now()`, sql`${job.attempts} >= ${job.maxAttempts}`))
    .returning({ clipId: job.clipId });
  for (const d of dead) {
    await db.update(clip).set({ status: "failed", error: "The analysis stopped responding. Try uploading again." }).where(eq(clip.id, d.clipId));
    await notifyIfReportFinished(d.clipId).catch((e) => recordError("jobs/report email", e));
  }
}

export async function claim(workerId: string): Promise<ClaimedJob | null> {
  await expireAbandoned();
  const db = await getDb();
  const rows = await db.execute(sql`
    UPDATE ${job} SET
      status = 'running',
      attempts = ${job.attempts} + 1,
      worker_id = ${workerId},
      lease_until = now() + make_interval(secs => ${config.JOB_LEASE_SECONDS}),
      started_at = coalesce(${job.startedAt}, now()),
      progress = 0,
      stage = 'claimed'
    WHERE ${job.id} = (
      SELECT j.id FROM ${job} j
      WHERE (j.status = 'queued' AND j.run_after <= now())
         OR (j.status = 'running' AND j.lease_until < now() AND j.attempts < j.max_attempts)
      ORDER BY j.created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING ${job.id} AS id, ${job.clipId} AS clip_id, ${job.attempts} AS attempts
  `);
  const [row] = rowsOf<{ id: string; clip_id: string; attempts: number }>(rows);
  if (!row) return null;
  const [c] = await db.update(clip).set({ status: "analysing" }).where(eq(clip.id, row.clip_id)).returning({ key: clip.storageKey });
  return { jobId: row.id, clipId: row.clip_id, attempt: row.attempts, storageKey: c.key };
}

async function owned(jobId: string, workerId: string) {
  const db = await getDb();
  const [j] = await db.select().from(job).where(eq(job.id, jobId));
  if (!j) return { ok: false as const, error: "not_found" as const };
  if (j.status !== "running" || j.workerId !== workerId) return { ok: false as const, error: "lease_lost" as const };
  return { ok: true as const, job: j };
}

export async function heartbeat(jobId: string, workerId: string, progress?: number, stage?: string) {
  const o = await owned(jobId, workerId);
  if (!o.ok) return o;
  const db = await getDb();
  const [j] = await db
    .update(job)
    .set({
      leaseUntil: sql`now() + make_interval(secs => ${config.JOB_LEASE_SECONDS})`,
      ...(progress != null ? { progress: Math.min(1, Math.max(0, progress)) } : {}),
      ...(stage ? { stage: stage.slice(0, 200) } : {}),
    })
    .where(eq(job.id, jobId))
    .returning({ leaseUntil: job.leaseUntil });
  return { ok: true as const, leaseUntil: j.leaseUntil };
}

export async function complete(jobId: string, workerId: string, data: unknown) {
  const o = await owned(jobId, workerId);
  if (!o.ok) return o;
  let report;
  try {
    report = parseClipResult(data); // refuse output the results page could not show
  } catch (e) {
    return { ok: false as const, error: "invalid_result" as const, detail: e instanceof Error ? e.message.slice(0, 2000) : String(e) };
  }
  const raw = data as { schema?: string; engine_version?: string };
  const db = await getDb();
  await db
    .insert(result)
    .values({ clipId: o.job.clipId, schema: report.schema, engineVersion: raw.engine_version ?? report.engineVersion, data })
    .onConflictDoUpdate({ target: result.clipId, set: { schema: report.schema, engineVersion: report.engineVersion, data, createdAt: sql`now()` } });
  await db.update(job).set({ status: "done", progress: 1, stage: "done", finishedAt: sql`now()`, leaseUntil: null }).where(eq(job.id, jobId));
  await db.update(clip).set({ status: "done", error: null }).where(eq(clip.id, o.job.clipId));
  await notifyIfReportFinished(o.job.clipId).catch((e) => recordError("jobs/report email", e));
  return { ok: true as const };
}

export async function fail(jobId: string, workerId: string, message: string, retryable: boolean) {
  const o = await owned(jobId, workerId);
  if (!o.ok) return o;
  const db = await getDb();
  const msg = message.slice(0, 2000);
  if (retryable && o.job.attempts < o.job.maxAttempts) {
    const backoff = 30 * 2 ** (o.job.attempts - 1);
    await db
      .update(job)
      .set({ status: "queued", error: msg, leaseUntil: null, workerId: null, runAfter: sql`now() + make_interval(secs => ${backoff})` })
      .where(eq(job.id, jobId));
    await db.update(clip).set({ status: "queued" }).where(eq(clip.id, o.job.clipId));
    return { ok: true as const, retried: true };
  }
  await db.update(job).set({ status: "failed", error: msg, finishedAt: sql`now()`, leaseUntil: null }).where(eq(job.id, jobId));
  await db.update(clip).set({ status: "failed", error: msg }).where(eq(clip.id, o.job.clipId));
  await notifyIfReportFinished(o.job.clipId).catch((e) => recordError("jobs/report email", e));
  return { ok: true as const, retried: false };
}
