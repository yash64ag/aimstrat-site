import "server-only";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { job, result } from "@/lib/db/schema";

/*
 * Monitoring, on the server's own disk (no paid services):
 * - a small error log (data/monitor/errors.jsonl, about 1 MB at most), shown on /admin;
 * - when the daily clean-up last ran (the 30-day video retention depends on it);
 * - health(): what /api/health answers. A GitHub check outside the server reads it every 10 minutes
 *   (deploy/site/.github/workflows/uptime.yml) and opens an alert issue, which emails the owner.
 */

const MAX_LOG_BYTES = 512 * 1024; // two files of this size: the current one and the one before
const CLEANUP_LATE_HOURS = 50; // runs daily at 04:17; two missed runs is a problem

function monitorDir(): string | null {
  if (config.LOCAL_DATA_DIR === ":memory:") return null;
  const dir = path.join(config.LOCAL_DATA_DIR, "monitor");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export type ErrorEntry = { at: string; where: string; message: string };

/** Keeps a server error for the owner. Never throws: monitoring must not break the request. */
export function recordError(where: string, err: unknown): void {
  console.error(`[${where}]`, err);
  try {
    const dir = monitorDir();
    if (!dir) return;
    const e = err instanceof Error ? err : new Error(String(err));
    const frame = e.stack?.split("\n").find((l) => l.trim().startsWith("at "))?.trim();
    const entry: ErrorEntry = {
      at: new Date().toISOString(),
      where,
      message: `${e.name}: ${e.message}`.slice(0, 400) + (frame ? ` (${frame.slice(0, 200)})` : ""),
    };
    const file = path.join(dir, "errors.jsonl");
    if (fs.existsSync(file) && fs.statSync(file).size > MAX_LOG_BYTES) fs.renameSync(file, path.join(dir, "errors.old.jsonl"));
    fs.appendFileSync(file, JSON.stringify(entry) + "\n");
  } catch {
    /* the disk is full or read-only: the console line above is all we can do */
  }
}

/** The most recent server errors, newest first. */
export function recentErrors(limit = 30): ErrorEntry[] {
  const dir = monitorDir();
  if (!dir) return [];
  const lines: string[] = [];
  for (const f of ["errors.old.jsonl", "errors.jsonl"]) {
    try {
      lines.push(...fs.readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean));
    } catch {
      /* not there yet */
    }
  }
  return lines
    .slice(-limit)
    .reverse()
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as ErrorEntry];
      } catch {
        return [];
      }
    });
}

type CleanupState = { lastRun?: string; watchingSince?: string };

function readCleanup(dir: string): CleanupState {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "cleanup.json"), "utf8")) as CleanupState;
  } catch {
    return {};
  }
}

/** Called by the clean-up route after it finished. */
export type BackupState = { lastRun?: string; file?: string; bytes?: number; offServer?: string; recent: boolean };

/** The last nightly backup, if any (shown on /admin); recent = within the last 36 hours. */
export function lastBackup(): BackupState {
  try {
    const dir = monitorDir();
    if (!dir) return { recent: false };
    const s = JSON.parse(fs.readFileSync(path.join(dir, "backup.json"), "utf8")) as Omit<BackupState, "recent">;
    return { ...s, recent: s.lastRun ? Date.now() - Date.parse(s.lastRun) < 36 * 3600e3 : false };
  } catch {
    return { recent: false };
  }
}

export function backupRan(r: { file: string; bytes: number; offServer: string }): void {
  try {
    const dir = monitorDir();
    if (dir) fs.writeFileSync(path.join(dir, "backup.json"), JSON.stringify({ lastRun: new Date().toISOString(), file: r.file, bytes: r.bytes, offServer: r.offServer }));
  } catch {
    /* see recordError */
  }
}

export function cleanupRan(): void {
  try {
    const dir = monitorDir();
    if (dir) fs.writeFileSync(path.join(dir, "cleanup.json"), JSON.stringify({ lastRun: new Date().toISOString() }));
  } catch {
    /* see recordError */
  }
}

let commit: string | null | undefined;
/** The source commit this build came from (deploy/publish.sh writes BUILD_COMMIT next to server.js). */
export function buildCommit(): string | null {
  if (commit === undefined) {
    try {
      commit = fs.readFileSync(path.join(process.cwd(), "BUILD_COMMIT"), "utf8").trim().slice(0, 12) || null;
    } catch {
      commit = null;
    }
  }
  return commit;
}

export const alertFreeDiskGb = () => config.ALERT_FREE_DISK_GB ?? config.MIN_FREE_DISK_GB + 25;

export type Check = "ok" | "failing" | "low" | "late" | "waiting" | "unknown";
export type Health = {
  ok: boolean;
  checks: { database: Check; disk: Check; cleanup: Check };
  commit: string | null;
  /** Numbers, only for the owner (admin page, or the clean-up secret). */
  details?: {
    freeDiskGb: number | null;
    alertBelowGb: number;
    uploadsPauseBelowGb: number;
    lastCleanup: string | null;
    jobsWaiting: number | null;
    jobsWaitingOver30Min: number | null;
    jobsFailedLast24h: number | null;
    errorsLastHour: number;
  };
};

export async function health(withDetails: boolean): Promise<Health> {
  const checks: Health["checks"] = { database: "unknown", disk: "unknown", cleanup: "unknown" };

  let counts: { waiting: number; stale: number; failed: number } | null = null;
  try {
    const db = await getDb();
    const r = (await db.execute(sql`select
        count(*) filter (where status in ('queued','running'))::int as waiting,
        count(*) filter (where status = 'queued' and created_at < now() - interval '30 minutes')::int as stale,
        count(*) filter (where status = 'failed' and finished_at > now() - interval '24 hours')::int as failed
      from ${job}`)) as unknown;
    const rows = Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? []);
    const row = (rows[0] ?? {}) as { waiting?: number; stale?: number; failed?: number };
    counts = { waiting: Number(row.waiting ?? 0), stale: Number(row.stale ?? 0), failed: Number(row.failed ?? 0) };
    checks.database = "ok";
  } catch (e) {
    recordError("health/database", e);
    checks.database = "failing";
  }

  let freeGb: number | null = null;
  try {
    const s = fs.statfsSync(config.LOCAL_DATA_DIR === ":memory:" ? "." : config.LOCAL_DATA_DIR);
    freeGb = (s.bavail * s.bsize) / 1024 ** 3;
    checks.disk = freeGb < alertFreeDiskGb() ? "low" : "ok";
  } catch {
    checks.disk = "unknown";
  }

  let lastCleanup: string | null = null;
  try {
    const dir = monitorDir();
    if (dir) {
      const state = readCleanup(dir);
      lastCleanup = state.lastRun ?? null;
      const now = Date.now();
      if (state.lastRun) {
        checks.cleanup = now - Date.parse(state.lastRun) > CLEANUP_LATE_HOURS * 3600e3 ? "late" : "ok";
      } else {
        // Never ran yet (new install): start the clock, and call it late if it still hasn't run in time.
        const since = state.watchingSince ?? new Date(now).toISOString();
        if (!state.watchingSince) fs.writeFileSync(path.join(dir, "cleanup.json"), JSON.stringify({ watchingSince: since }));
        checks.cleanup = now - Date.parse(since) > CLEANUP_LATE_HOURS * 3600e3 ? "late" : "waiting";
      }
    }
  } catch {
    checks.cleanup = "unknown";
  }

  const ok = checks.database === "ok" && checks.disk !== "low" && checks.cleanup !== "late";
  const out: Health = { ok, checks, commit: buildCommit() };
  if (withDetails) {
    const hourAgo = Date.now() - 3600e3;
    out.details = {
      freeDiskGb: freeGb == null ? null : Math.round(freeGb * 10) / 10,
      alertBelowGb: alertFreeDiskGb(),
      uploadsPauseBelowGb: config.MIN_FREE_DISK_GB,
      lastCleanup,
      jobsWaiting: counts?.waiting ?? null,
      jobsWaitingOver30Min: counts?.stale ?? null,
      jobsFailedLast24h: counts?.failed ?? null,
      errorsLastHour: recentErrors(200).filter((e) => Date.parse(e.at) > hourAgo).length,
    };
  }
  return out;
}

export type WorkerSummary = {
  /** The last job a worker finished (done or failed for good). */
  last: { at: string; workerId: string | null; status: string; engineVersion: string | null; seconds: number | null } | null;
  running: { workerId: string | null; stage: string | null; progress: number }[];
};

/** What the GPU worker did last, for /admin. */
export async function workerSummary(): Promise<WorkerSummary> {
  const db = await getDb();
  const rowsOf = (r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? [])) as Record<string, unknown>[];
  const last = rowsOf(
    await db.execute(sql`select j.finished_at, j.worker_id, j.status, r.engine_version,
        extract(epoch from (j.finished_at - j.started_at))::float as seconds
      from ${job} j left join ${result} r on r.clip_id = j.clip_id
      where j.status in ('done', 'failed') and j.worker_id is not null
      order by j.finished_at desc nulls last limit 1`),
  )[0];
  const running = rowsOf(
    await db.execute(sql`select worker_id, stage, progress from ${job} where status = 'running' and lease_until > now() order by started_at`),
  );
  return {
    last: last
      ? {
          at: new Date(last.finished_at as string).toISOString(),
          workerId: (last.worker_id as string) ?? null,
          status: String(last.status),
          engineVersion: (last.engine_version as string) ?? null,
          seconds: last.seconds == null ? null : Math.round(Number(last.seconds)),
        }
      : null,
    running: running.map((r) => ({ workerId: (r.worker_id as string) ?? null, stage: (r.stage as string) ?? null, progress: Number(r.progress ?? 0) })),
  };
}
