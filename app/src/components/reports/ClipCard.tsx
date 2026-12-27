"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ResultsView } from "@/components/results/ResultsView";
import { WorkOn } from "@/components/results/WorkOn";
import type { ClipReport } from "@/lib/engine/model";

export type CardClip = {
  id: string;
  index: number;
  name: string;
  status: string;
  durationS: number | null;
  reason: string | null;
  report: ClipReport | null;
  videoUrl: string | null;
  videoDeleted: boolean;
};

const STATUS: Record<string, string> = {
  uploading: "Upload not finished",
  queued: "Waiting for a GPU",
  analysing: "Analysing",
  rejected: "Couldn't be analysed",
  failed: "Analysis failed",
};

/** One clip in a report: a summary line, and its full analysis when opened. */
export function ClipCard({ clip: c, startOpen = false }: { clip: CardClip; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const r = c.report;

  // "Showed up in" links point here (#clip-<id>): open and scroll to it.
  useEffect(() => {
    const check = () => {
      if (window.location.hash === `#clip-${c.id}` && r) {
        setOpen(true);
        document.getElementById(`clip-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [c.id, r]);

  const top = r?.issues[0];
  return (
    <section id={`clip-${c.id}`} className="scroll-mt-20 overflow-hidden rounded-xl border border-line bg-surface" data-testid="report-clip">
      <button
        type="button"
        onClick={() => r && setOpen((o) => !o)}
        disabled={!r}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-surface-2"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold tabular">{c.index}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{c.name}</div>
          <div className="text-xs text-text-3 tabular">
            {[c.durationS ? `${c.durationS.toFixed(1)} s` : null, r ? `${r.fights.length} ${r.fights.length === 1 ? "fight" : "fights"} read` : null]
              .filter(Boolean)
              .join(" · ")}
            {r && (top ? <> · Top problem: <span className="text-text-2">{top.name}</span></> : r.hasRanking ? " · No problem found" : "")}
          </div>
        </div>
        {r ? (
          <span className="shrink-0 text-sm font-semibold text-accent">{open ? "Hide" : "Show analysis"}</span>
        ) : (
          <span className={`shrink-0 text-sm ${c.status === "rejected" || c.status === "failed" ? "text-danger" : "text-text-2"}`}>
            {STATUS[c.status] ?? (c.status === "done" ? "Can't be shown" : c.status)}
          </span>
        )}
      </button>
      {!r && c.reason && <p className="border-t border-line px-4 py-2 text-sm text-text-2">{c.reason}</p>}
      {open && r && (
        <div className="space-y-6 border-t border-line p-4">
          {r.stub && (
            <p className="rounded-lg border border-warn/40 bg-surface px-3 py-2 text-sm text-text-2">
              <b className="text-warn">Test result.</b> The analysis engine isn&apos;t connected yet: this is the engine&apos;s sample fight, not a
              reading of your video.
            </p>
          )}
          {c.videoDeleted && <p className="text-sm text-text-3">The video was removed after the retention period; the analysis is kept.</p>}
          <ResultsView report={r} videoUrl={c.videoUrl} duration={c.durationS} />
          <div className="max-w-3xl">
            <h3 className="mb-3 font-semibold">What to work on, in this clip</h3>
            <WorkOn issues={r.issues} hasRanking={r.hasRanking} />
          </div>
          <Link href={`/clips/${c.id}`} className="inline-block text-sm text-text-2 underline">
            Open this clip on its own page
          </Link>
        </div>
      )}
    </section>
  );
}
