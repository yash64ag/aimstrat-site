"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ResultsView } from "@/components/results/ResultsView";
import { WorkOn } from "@/components/results/WorkOn";
import type { FeedbackSetup } from "@/components/results/MisreadReport";
import type { ClipReport } from "@/lib/engine/model";
import { ISSUE_INFO, PHASE_INFO } from "@/lib/engine/words";

export type CardClip = {
  id: string;
  index: number;
  name: string;
  status: string;
  durationS: number | null;
  fps: number | null;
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

/**
 * One clip in a report: a summary line, and its full analysis when opened. Open, on screens big enough,
 * it is laid out like the clip's own page and fits the screen below the site's header: the video side
 * and What to work on don't scroll, the Fights tab scrolls on its own, and the page scrolls on to the
 * other clips from anywhere outside that tab.
 */
export function ClipCard({ clip: c, startOpen = false, feedback }: { clip: CardClip; startOpen?: boolean; feedback?: FeedbackSetup }) {
  const [open, setOpen] = useState(startOpen);
  const r = c.report;
  const scrollToMe = useRef(false);
  const toggle = () => {
    if (!r) return;
    if (!open) scrollToMe.current = true;
    setOpen(!open);
  };

  // Opened by hand: bring the whole clip into view, just below the site's header.
  useEffect(() => {
    if (open && scrollToMe.current) {
      scrollToMe.current = false;
      document.getElementById(`clip-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [open, c.id]);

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
  const topColour = top && ISSUE_INFO[top.code] ? PHASE_INFO[ISSUE_INFO[top.code].phase].colour : null;
  const watched = r?.view === "spectating";
  return (
    <section id={`clip-${c.id}`} className="scroll-mt-[4.5rem] overflow-hidden rounded-xl border border-line bg-surface" data-testid="report-clip">
      {/* The whole row opens and closes the clip; the button at its end does the same for keyboards. */}
      <div onClick={toggle} className={`flex items-center gap-3 px-4 py-3 ${r ? "cursor-pointer hover:bg-surface-2" : ""}`}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-sm font-semibold tabular">{c.index}</span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium">{c.name}</span>
            {watched && (
              <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-text-2" data-testid="spectated-badge">
                Spectated view
              </span>
            )}
          </div>
          <div className="truncate text-xs text-text-3 tabular">
            {[c.durationS ? `${c.durationS.toFixed(1)} s` : null, r ? `${r.fights.length} ${r.fights.length === 1 ? "fight" : "fights"} read` : null]
              .filter(Boolean)
              .join(" · ")}
            {r &&
              (top ? (
                <>
                  {" "}
                  · Top problem:{" "}
                  <span className="inline-flex items-center gap-1 text-text-2">
                    {topColour && <span className="h-1.5 w-1.5 rounded-full" style={{ background: topColour }} aria-hidden />}
                    {top.name}
                  </span>
                </>
              ) : r.hasRanking ? (
                " · No problem found"
              ) : (
                ""
              ))}
          </div>
        </div>
        {r ? (
          <>
            <Link
              href={`/clips/${c.id}`}
              onClick={(e) => e.stopPropagation()}
              title="Open this clip on its own page"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-sm font-medium text-text-2 transition-colors hover:border-accent/60 hover:text-accent"
              data-testid="open-clip-page"
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9.5 2.5h4v4M13.5 2.5 8 8M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3" />
              </svg>
              <span className="hidden sm:inline">Open clip page</span>
              <span className="sr-only sm:hidden">Open clip page</span>
            </Link>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggle();
              }}
              aria-expanded={open}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-accent"
              data-testid="toggle-clip"
            >
              {open ? "Hide" : "Show analysis"}
              <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
          </>
        ) : (
          <span className={`shrink-0 text-sm ${c.status === "rejected" || c.status === "failed" ? "text-danger" : "text-text-2"}`}>
            {STATUS[c.status] ?? (c.status === "done" ? "Can't be shown" : c.status)}
          </span>
        )}
      </div>
      {!r && c.reason && <p className="border-t border-line px-4 py-2 text-sm text-text-2">{c.reason}</p>}
      {open && r && (
        // Screen height less the site's header (3.5rem), this card's top row and a little space above and below.
        <div className="flex flex-col gap-3 border-t border-line bg-bg p-4 fit:h-[calc(100dvh-10rem)] fit:min-h-0">
          {r.stub && (
            <p className="shrink-0 rounded-lg border border-warn/40 bg-surface px-3 py-1.5 text-sm text-text-2">
              <b className="text-warn">Test result.</b> The analysis engine isn&apos;t connected yet: this is the engine&apos;s sample fight, not a
              reading of your video.
            </p>
          )}
          {c.videoDeleted && <p className="shrink-0 text-sm text-text-3">The video was removed after the retention period; the analysis is kept.</p>}
          {watched && (
            <p className="shrink-0 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-text-2">
              This clip is someone else&apos;s view (you were spectating), so this is the aim of the player you watched, not yours.
            </p>
          )}
          <ResultsView
            report={r}
            videoUrl={c.videoUrl}
            duration={c.durationS}
            fps={c.fps}
            fit
            feedback={feedback}
            workOn={<WorkOn issues={r.issues} hasRanking={r.hasRanking} />}
          />
        </div>
      )}
    </section>
  );
}
