import type { Metadata } from "next";
import Link from "next/link";
import fs from "node:fs";
import { sql } from "drizzle-orm";
import { Page, PageHead, PreviewBanner, Soon } from "@/components/site";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, job, user } from "@/lib/db/schema";
import { bankCounts } from "@/lib/feedback";
import { type Check, health, recentErrors, workerSummary } from "@/lib/monitor";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Owner", robots: { index: false, follow: false } };

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="text-sm text-text-3">{label}</div>
      <div className="mt-1 text-3xl font-bold tabular">{value}</div>
      {note && <div className="mt-1 text-xs text-text-3">{note}</div>}
    </div>
  );
}

async function realNumbers() {
  const db = await getDb();
  const one = async (q: ReturnType<typeof sql>) => {
    const r = (await db.execute(q)) as unknown;
    const rows = Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? []);
    return Number((rows[0] as { n?: number })?.n ?? 0);
  };
  let freeGb: number | null = null;
  try {
    const s = fs.statfsSync(config.LOCAL_DATA_DIR === ":memory:" ? "." : config.LOCAL_DATA_DIR);
    freeGb = (s.bavail * s.bsize) / 1024 ** 3;
  } catch {
    /* not available */
  }
  return {
    users: await one(sql`select count(*)::int as n from ${user}`),
    clips: await one(sql`select count(*)::int as n from ${clip}`),
    waiting: await one(sql`select count(*)::int as n from ${job} where status in ('queued','running')`),
    failed: await one(sql`select count(*)::int as n from ${job} where status = 'failed'`),
    freeGb,
  };
}

const CHECK_WORDS: Record<Check, [string, string]> = {
  ok: ["OK", "text-accent"],
  failing: ["Failing", "text-danger"],
  low: ["Low", "text-danger"],
  late: ["Late", "text-danger"],
  waiting: ["Not run yet", "text-text-2"],
  unknown: ["Can't tell", "text-text-3"],
};

function CheckRow({ name, state, note }: { name: string; state: Check; note: string }) {
  const [word, cls] = CHECK_WORDS[state];
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-0">
      <span>
        {name}
        <span className="block text-xs text-text-3">{note}</span>
      </span>
      <span className={`shrink-0 font-semibold ${cls}`}>{word}</span>
    </li>
  );
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC" : "never";
}

async function Monitoring() {
  const h = await health(true);
  const d = h.details!;
  const errors = recentErrors(20);
  const w = await workerSummary();
  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Monitoring</h2>
          <span className={`text-sm font-semibold ${h.ok ? "text-accent" : "text-danger"}`}>{h.ok ? "All good" : "Needs attention"}</span>
        </div>
        <p className="mt-1 text-xs text-text-3">
          Checked from outside every 10 minutes by GitHub; a problem sends an alert email (set up in the deploy repo&apos;s secrets) and
          opens an issue there as a record. Build {h.commit ?? "dev"}.
        </p>
        <ul className="mt-3 text-sm">
          <CheckRow name="Database" state={h.checks.database} note="Accounts, clips and results answer" />
          <CheckRow
            name="Free disk space"
            state={h.checks.disk}
            note={`${d.freeDiskGb ?? "?"} GB free · alert below ${d.alertBelowGb} GB · uploads pause below ${d.uploadsPauseBelowGb} GB`}
          />
          <CheckRow name="Daily clean-up" state={h.checks.cleanup} note={`Deletes videos after ${config.CLIP_RETENTION_DAYS} days · last ran ${when(d.lastCleanup)}`} />
        </ul>
        <p className="mt-3 text-xs text-text-3">
          Queue: {d.jobsWaiting ?? "?"} waiting ({d.jobsWaitingOver30Min ?? "?"} for over 30 min) · {d.jobsFailedLast24h ?? "?"} failed in the last
          24 h. Not an alert until the GPU worker is connected.
        </p>
        <p className="mt-2 text-xs text-text-3">
          GPU worker:{" "}
          {w.running.length > 0
            ? w.running.map((r) => `${r.workerId ?? "?"} ${r.stage ?? ""} ${Math.round(r.progress * 100)}%`).join(" · ")
            : "nothing running"}
          {w.last
            ? ` · last clip ${when(w.last.at)} by ${w.last.workerId ?? "?"} (${w.last.status}${w.last.seconds != null ? `, ${w.last.seconds} s` : ""}${w.last.engineVersion ? `, engine ${w.last.engineVersion}` : ""})`
            : " · no clip analysed yet"}
          {config.WORKER_WAKE_URL ? "" : " · no wake address set (WORKER_WAKE_URL), so only a polling worker takes clips"}
        </p>
      </div>
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Recent server errors</h2>
          <span className="text-sm text-text-3">{d.errorsLastHour} in the last hour</span>
        </div>
        {errors.length === 0 ? (
          <p className="mt-3 text-sm text-text-2">None recorded.</p>
        ) : (
          <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto text-xs">
            {errors.map((e, i) => (
              <li key={i} className="rounded-md bg-surface-2 p-2">
                <div className="text-text-3">
                  {when(e.at)} · {e.where}
                </div>
                <div className="mt-0.5 break-words font-mono text-text-2">{e.message}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

async function FeedbackCard() {
  const c = await bankCounts();
  return (
    <Link
      href="/admin/feedback"
      className="mt-8 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-5 hover:bg-surface-2"
      data-testid="admin-feedback-link"
    >
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Feedback bank</div>
        <p className="text-sm text-text-3">
          Fights players reported as misread. {c.approved} approved for training · {c.rejected} rejected.
        </p>
      </div>
      <span className={`text-sm font-semibold ${c.new ? "text-accent" : "text-text-2"}`}>
        {c.new ? `${c.new} to review →` : "Nothing to review →"}
      </span>
    </Link>
  );
}

/** The owner's page: users, clips, the queue, disk space. Example numbers for anyone else. */
export default async function AdminPage() {
  const me = await currentUser();
  const real = me?.isAdmin ? await realNumbers() : null;
  const n = real ?? { users: 0, clips: 0, waiting: 0, failed: 0, freeGb: null };
  return (
    <Page>
      <PageHead label="Owner" title="Dashboard" />
      {!real && <PreviewBanner>Owner-only page. Sign in with an admin address to see the real numbers.</PreviewBanner>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Players" value={real ? String(n.users) : "XX"} />
        <Stat label="Clips uploaded" value={real ? String(n.clips) : "XX"} />
        <Stat label="Waiting for analysis" value={real ? String(n.waiting) : "XX"} />
        <Stat label="Failed analyses" value={real ? String(n.failed) : "XX"} />
        <Stat label="Free disk space" value={real && n.freeGb != null ? `${n.freeGb.toFixed(0)} GB` : "XX GB"} note={`Uploads pause below ${config.MIN_FREE_DISK_GB} GB`} />
        <Stat label="GPU spend this month" value="$XX" note="Modal isn't connected yet" />
      </div>
      {real && <FeedbackCard />}
      {real && <Monitoring />}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 font-semibold">
            Revenue <Soon />
          </div>
          <p className="mt-1 text-text-3">From Stripe, once checkout is connected.</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 font-semibold">
            Access <Soon />
          </div>
          <p className="mt-1 text-text-3">Mode: {config.ACCESS_MODE}. Allow-list and invites will be managed here.</p>
        </div>
      </div>
    </Page>
  );
}
