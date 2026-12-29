import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { FIGHT_REPORT_STATUSES, type FightReportStatus } from "@/lib/db/schema";
import { type BankItem, bankCounts, listBank } from "@/lib/feedback";
import { MOMENT_OTHER, NOT_A_FIGHT_KINDS, kindLabel } from "@/lib/feedback-kinds";
import { currentUser } from "@/lib/session";
import { review } from "./actions";

export const metadata: Metadata = { title: "Feedback bank", robots: { index: false, follow: false } };

const TABS: Record<FightReportStatus, string> = { new: "To review", approved: "Approved", rejected: "Rejected" };

function when(d: Date) {
  return d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC";
}

function Action({ id, status, label, primary, disabled }: { id: string; status: FightReportStatus; label: string; primary?: boolean; disabled?: boolean }) {
  return (
    <form action={review}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        disabled={disabled}
        className={`rounded-md px-3 py-1.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
          primary ? "bg-accent text-accent-ink" : "border border-line bg-surface hover:bg-surface-2"
        }`}
        data-testid={`bank-${status}`}
      >
        {label}
      </button>
    </form>
  );
}

function Item({ r }: { r: BankItem }) {
  const missed = r.fightIndex == null;
  const notAFight = r.kinds.some((k) => NOT_A_FIGHT_KINDS.includes(k));
  const start = Math.max(0, r.fromS - (missed ? 2 : 0.5));
  const end = r.toS + (missed ? 2 : 0.5);
  const cantTrain = !r.trainingAllowed ? "The player doesn't allow training use" : !r.videoUrl ? "The video was deleted" : null;
  return (
    <li className="grid gap-4 rounded-xl border border-line bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]" data-testid="bank-item">
      <div className="overflow-hidden rounded-lg border border-line bg-black">
        {r.videoUrl ? (
          <video src={`${r.videoUrl}#t=${start.toFixed(2)},${end.toFixed(2)}`} controls preload="metadata" playsInline className="aspect-video w-full" />
        ) : (
          <div className="flex aspect-video items-center justify-center p-6 text-center text-sm text-white/60">The video is gone (deleted or past its retention).</div>
        )}
      </div>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-semibold">
            {missed
              ? `${r.kinds.includes(MOMENT_OTHER) ? "Something wrong" : "Missed fight"} at ${r.fromS.toFixed(1)} s`
              : `Fight ${r.fightIndex}, ${r.fromS.toFixed(2)}–${r.toS.toFixed(2)} s`}
          </span>
          {notAFight && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-medium text-danger">Not a fight</span>}
          <span className="text-xs text-text-3">
            {r.clipName} · {r.email} · {when(r.createdAt)}
          </span>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {r.kinds.map((k) => (
            <li key={k} className="rounded-md border border-line bg-surface-2 px-2 py-0.5 text-xs">
              {kindLabel(k)}
            </li>
          ))}
        </ul>
        <blockquote className="rounded-lg border-l-2 border-accent bg-surface-2 px-3 py-2 text-sm whitespace-pre-wrap">
          {r.description || <span className="text-text-3">No description.</span>}
        </blockquote>
        <p className="text-xs text-text-3">
          Engine {r.engineVersion ?? "?"} · training use {r.trainingAllowed ? "allowed" : "not allowed"}
          {r.reviewedAt ? ` · reviewed ${when(r.reviewedAt)}` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {r.status !== "approved" && <Action id={r.id} status="approved" label="Approve for training" primary disabled={Boolean(cantTrain)} />}
          {r.status !== "rejected" && <Action id={r.id} status="rejected" label="Reject" />}
          {r.status !== "new" && <Action id={r.id} status="new" label="Back to review" />}
          {cantTrain && r.status !== "approved" && <span className="text-xs text-text-3">Can&apos;t approve: {cantTrain.toLowerCase()}.</span>}
        </div>
      </div>
    </li>
  );
}

/**
 * The feedback bank: players' misread reports. Only what the owner approves (from players who allow
 * training use) goes to the engine's training; the download is the same list the worker reads.
 */
export default async function FeedbackBankPage({ searchParams }: PageProps<"/admin/feedback">) {
  const me = await currentUser();
  const sp = await searchParams;
  const status = (FIGHT_REPORT_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as FightReportStatus) : "new";
  if (!me?.isAdmin) {
    return (
      <Page>
        <PageHead label="Owner" title="Feedback bank" />
        <PreviewBanner>Owner-only page. Sign in with an admin address to review misread reports.</PreviewBanner>
      </Page>
    );
  }
  const [counts, items] = await Promise.all([bankCounts(), listBank(status)]);
  return (
    <Page>
      <PageHead label="Owner" title="Feedback bank">
        <p className="max-w-3xl text-text-2">
          Fights players reported as misread, with what really happened. Approve the ones the engine should learn from: only approved
          reports from players who allow training use go to training, and their videos are kept until then.
        </p>
      </PageHead>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {FIGHT_REPORT_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/feedback?status=${s}`}
            className={`rounded-md px-3 py-1.5 text-sm ${s === status ? "bg-text font-semibold text-bg" : "border border-line bg-surface text-text-2"}`}
          >
            {TABS[s]} <span className="tabular">({counts[s]})</span>
          </Link>
        ))}
        <a href="/api/admin/feedback/export" className="ml-auto text-sm text-text-2 underline hover:text-text">
          Download approved training points (JSON)
        </a>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-5 text-text-2">
          {status === "new" ? "Nothing to review. Reports show up here when players flag a fight." : `No ${TABS[status].toLowerCase()} reports.`}
        </p>
      ) : (
        <ul className="space-y-4">
          {items.map((r) => (
            <Item key={r.id} r={r} />
          ))}
        </ul>
      )}
    </Page>
  );
}
