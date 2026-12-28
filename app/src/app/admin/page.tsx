import type { Metadata } from "next";
import Link from "next/link";
import fs from "node:fs";
import { sql } from "drizzle-orm";
import { Page, PageHead, PreviewBanner, Soon } from "@/components/site";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { clip, job, user } from "@/lib/db/schema";
import { bankCounts } from "@/lib/feedback";
import { type Check, health, lastBackup, recentErrors, workerSummary } from "@/lib/monitor";
import { currentUser } from "@/lib/session";
import { discordEnabled } from "@/lib/auth";
import { offServerConfigured } from "@/lib/backup";
import { legalGaps } from "@/lib/legal";
import { accountCount, clipCount, emailsSentToday, freeClipsThisMonth } from "@/lib/usage";
import { subscription } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { grantPlanAction } from "./actions";
import { checkoutOpen, stripeConfigured } from "@/lib/stripe";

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
    monthClips: await one(sql`select count(*)::int as n from ${clip} where status in ('uploading','queued','analysing','done') and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'`),
    freeMonthClips: await freeClipsThisMonth(),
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

type Item = { name: string; done: boolean; note: string };

/** What has to be true before ACCESS_MODE=open, and how the limits stand (docs/OPENING.md). */
async function OpeningChecklist({ freeMonthClips }: { freeMonthClips: number }) {
  const [accounts, emails] = await Promise.all([accountCount(), emailsSentToday()]);
  const gaps = legalGaps();
  const backup = lastBackup();
  const w = await workerSummary();
  const open = config.ACCESS_MODE === "open";
  const cap = (n: number, of: number, what: string) => (of ? `${n} of ${of} ${what}` : `${n} ${what} (no limit)`);
  const items: Item[] = [
    {
      name: "GPU analysis",
      done: Boolean(config.WORKER_WAKE_URL) && w.last?.status === "done",
      note: config.WORKER_WAKE_URL
        ? w.last
          ? `Last clip ${when(w.last.at)} (${w.last.status}${w.last.engineVersion ? `, engine ${w.last.engineVersion}` : ""})`
          : "Wake address set, but no clip analysed yet"
        : "No wake address (WORKER_WAKE_URL): clips wait for a polling worker",
    },
    {
      name: "Sign-in",
      done: config.EMAIL_DRIVER === "resend",
      note: `Email links ${config.EMAIL_DRIVER === "resend" ? "on (Resend)" : "only in the development outbox"} · Discord ${discordEnabled ? "on" : "off"}`,
    },
    {
      name: "Terms and Privacy",
      done: gaps.length === 0,
      note: gaps.length ? `Missing: ${gaps.join(", ")}` : `Set · minimum age ${config.MIN_AGE}`,
    },
    {
      name: "Nightly backup",
      done: backup.recent,
      note: backup.lastRun
        ? `Last ${when(backup.lastRun)} · ${((backup.bytes ?? 0) / 1024 ** 2).toFixed(1)} MB · keeps ${config.BACKUP_KEEP_DAYS} days · off the server: ${offServerConfigured() ? (backup.offServer ?? "?") : "not set up"}`
        : "Not run yet (runs at 03:41 UTC)",
    },
    {
      name: "Limits",
      done: Boolean(config.MONTHLY_SITE_CLIP_BUDGET && config.EMAIL_DAILY_LIMIT),
      note: `Free plan ${clipCount(config.MONTHLY_CLIP_LIMIT)} a month · ${cap(freeMonthClips, config.MONTHLY_SITE_CLIP_BUDGET, "Free clips this month")} · ${cap(accounts, config.MAX_ACCOUNTS, "accounts")} · ${cap(emails, config.EMAIL_DAILY_LIMIT, "emails today")}`,
    },
    {
      name: "Plans and payments",
      done: checkoutOpen(),
      note: checkoutOpen()
        ? "Stripe connected: paid plans can be bought"
        : stripeConfigured()
          ? "Stripe keys set; PAID_PLANS=true turns checkout on (test it first, docs/OPENING.md)"
          : "Stripe not set up yet: paid plans show but can't be bought (docs/OPENING.md, Payments)",
    },
  ];
  const ready = items.every((i) => i.done);
  return (
    <div className="mt-8 rounded-xl border border-line bg-surface p-5" data-testid="opening-checklist">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Opening to the public</h2>
        <span className={`text-sm font-semibold ${open ? "text-accent" : "text-text-2"}`}>
          {open ? "Open: anyone can sign up" : ready ? "Closed · ready to open" : "Closed · not ready yet"}
        </span>
      </div>
      <p className="mt-1 text-xs text-text-3">
        To open: set ACCESS_MODE=open in /etc/aimstrat/app.env and restart (steps in docs/OPENING.md).
      </p>
      <ul className="mt-3 text-sm">
        {items.map((i) => (
          <li key={i.name} className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-0">
            <span>
              {i.name}
              <span className="block text-xs text-text-3">{i.note}</span>
            </span>
            <span className={`shrink-0 font-semibold ${i.done ? "text-accent" : "text-text-2"}`}>{i.done ? "Ready" : "To do"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Players on a paid plan, and a form to give one (testers, friends) or take a granted one back. */
async function PlansCard({ message }: { message?: string }) {
  const db = await getDb();
  const rows = await db
    .select({ email: user.email, plan: subscription.plan, status: subscription.status, source: subscription.source, periodEnd: subscription.periodEnd })
    .from(subscription)
    .innerJoin(user, eq(user.id, subscription.userId))
    .orderBy(desc(subscription.updatedAt))
    .limit(50);
  return (
    <div id="plans" className="mt-8 scroll-mt-20 rounded-xl border border-line bg-surface p-5" data-testid="admin-plans">
      <h2 className="font-semibold">Paid plans</h2>
      <p className="mt-1 text-xs text-text-3">
        Everyone else is on Free. Give a plan to a tester or a friend; it never touches a plan someone pays for.
      </p>
      {message && (
        <p className="mt-2 text-sm text-accent" role="status">
          {message}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="mt-3 text-sm">
          {rows.map((r) => (
            <li key={r.email} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
              <span className="truncate">{r.email}</span>
              <span className="shrink-0 text-text-2">
                {r.plan} · {r.source === "granted" ? "given" : r.source} · {r.status}
                {r.periodEnd ? ` · until ${when(r.periodEnd.toISOString())}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      <form action={grantPlanAction} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-text-3">Player&apos;s email</span>
          <input name="email" type="email" required className="w-64 rounded-lg border border-line bg-bg px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-text-3">Plan</span>
          <select name="plan" className="rounded-lg border border-line bg-bg px-3 py-2">
            <option value="pro">Pro</option>
            <option value="elite">Elite</option>
            <option value="free">Back to Free</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-text-3">Until (optional)</span>
          <input name="until" type="date" className="rounded-lg border border-line bg-bg px-3 py-2" />
        </label>
        <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink">
          Save
        </button>
      </form>
    </div>
  );
}

/** The owner's page: users, clips, the queue, disk space. Example numbers for anyone else. */
export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const { plan: planMessage } = await searchParams;
  const me = await currentUser();
  const real = me?.isAdmin ? await realNumbers() : null;
  const n = real ?? { users: 0, clips: 0, waiting: 0, failed: 0, monthClips: 0, freeMonthClips: 0, freeGb: null };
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
        <Stat
          label="Clips this month"
          value={real ? String(n.monthClips) : "XX"}
          note={`${n.freeMonthClips} from Free players${config.MONTHLY_SITE_CLIP_BUDGET ? ` (budget ${config.MONTHLY_SITE_CLIP_BUDGET})` : ""} · about 1¢ of GPU each (estimate; Modal's free credit is $1 a month)`}
        />
      </div>
      {real && <OpeningChecklist freeMonthClips={n.freeMonthClips} />}
      {real && <PlansCard message={typeof planMessage === "string" ? planMessage : undefined} />}
      {real && <FeedbackCard />}
      {real && <Monitoring />}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 font-semibold">
            Revenue <Soon />
          </div>
          <p className="mt-1 text-text-3">From Stripe, once players pay. Until then, Stripe&apos;s own dashboard has it.</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 font-semibold">
            Invites <Soon />
          </div>
          <p className="mt-1 text-text-3">Access mode: {config.ACCESS_MODE}. Invited addresses are set in ALLOWED_EMAILS on the server for now.</p>
        </div>
      </div>
    </Page>
  );
}
