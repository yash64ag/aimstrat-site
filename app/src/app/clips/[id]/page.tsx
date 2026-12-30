import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipStatus } from "@/components/app/ClipStatus";
import { DeleteClipButton } from "@/components/app/DeleteClipButton";
import { ResultsView } from "@/components/results/ResultsView";
import { WorkOn } from "@/components/results/WorkOn";
import { Page, Soon } from "@/components/site";
import { ClipError, clipStatus, clipWithReport } from "@/lib/clips";
import { reportedFights } from "@/lib/feedback";
import { getPrefs } from "@/lib/preferences";
import { type ClipStep, clipNeighbours } from "@/lib/reports";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Clip", robots: { index: false } };

export default async function ClipPage({ params }: PageProps<"/clips/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  let data;
  try {
    data = await clipWithReport(user, id);
  } catch (e) {
    if (e instanceof ClipError && e.status === 404) notFound();
    throw e;
  }
  const { clip, report, reportError, videoUrl } = data;
  const [prefs, reported, around] = await Promise.all([
    getPrefs(user.id),
    reportedFights(user, [clip.id]),
    clip.batchId ? clipNeighbours(user, clip.batchId, clip.id) : null,
  ]);
  const meta = [
    clip.durationS ? `${clip.durationS.toFixed(1)} s` : null,
    clip.width && clip.height ? `${clip.width}×${clip.height}` : null,
    clip.fps ? `${Math.round(clip.fps)} fps` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const showResults = clip.status === "done" && Boolean(report);

  return (
    <Page fit={showResults}>
    <div className="flex flex-col gap-4 fit:min-h-0 fit:flex-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-full flex-wrap items-baseline gap-x-3 gap-y-0.5 sm:basis-auto">
          {clip.batchId ? (
            <Link href={`/reports/${clip.batchId}`} className="text-sm text-text-3 hover:text-text">
              ← Report
            </Link>
          ) : (
            <Link href="/reports" className="text-sm text-text-3 hover:text-text">
              ← My reports
            </Link>
          )}
          <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight">{clip.originalName}</h1>
          {meta && <p className="whitespace-nowrap text-sm text-text-3 tabular">{meta}</p>}
        </div>
        {around && around.total > 1 && (
          <nav aria-label="Clips in this report" className="flex items-center rounded-lg border border-line bg-surface p-0.5 text-sm" data-testid="clip-steps">
            <Step to={around.prev} label="Previous" />
            <span className="px-2.5 text-text-3 tabular">
              Clip {around.number} of {around.total}
            </span>
            <Step to={around.next} label="Next" />
          </nav>
        )}
        <button type="button" disabled className="rounded-md border border-line px-3 py-1.5 text-sm opacity-70" title="Sharing comes soon">
          Share <Soon />
        </button>
        <DeleteClipButton clipId={clip.id} name={clip.originalName} />
      </div>

      {(clip.status === "queued" || clip.status === "analysing") && (
        <ClipStatus clipId={clip.id} initial={await clipStatus(user, clip.id)} />
      )}

      {clip.status === "uploading" && (
        <Notice title="The upload didn't finish">
          Go back to <Link href="/upload" className="underline">Upload clips</Link> and choose the same file again: it continues where
          it stopped. Unfinished uploads are removed after a day.
        </Notice>
      )}
      {clip.status === "rejected" && <Notice title="This clip can't be analysed">{clip.rejectReason} The video was deleted.</Notice>}
      {clip.status === "failed" && (
        <Notice title="The analysis failed">
          {clip.error ?? "Something went wrong while reading this clip."} You can delete it and try uploading again.
        </Notice>
      )}

      {clip.status === "done" && reportError && (
        <Notice title="This result can't be shown">
          The engine&apos;s output for this clip is in a shape this page doesn&apos;t read yet. It is kept and will show once
          the page is updated.
        </Notice>
      )}

      {clip.status === "done" && report && (
        <>
          {report.stub && (
            <p className="rounded-lg border border-warn/40 bg-surface px-3 py-1.5 text-sm text-text-2">
              <b className="text-warn">Test result.</b> The analysis engine isn&apos;t connected yet: this is the
              engine&apos;s sample fight, not a reading of your video. The timeline and graph show how your results will
              look.
            </p>
          )}
          {clip.videoDeletedAt && (
            <p className="text-sm text-text-3">The video was removed after the retention period; the analysis is kept.</p>
          )}
          {report.view === "spectating" && (
            <p className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-text-2" data-testid="spectated-note">
              This clip is someone else&apos;s view (you were spectating), so this is the aim of the player you watched, not yours. It
              isn&apos;t counted on My aim.
            </p>
          )}
          <ResultsView
            key={clip.id}
            report={report}
            videoUrl={videoUrl}
            duration={clip.durationS}
            fps={clip.fps}
            keys="page"
            fit
            feedback={{ clipId: clip.id, trainingOptIn: prefs.trainingOptIn, reported: reported[clip.id] ?? [] }}
            workOn={<WorkOn issues={report.issues} hasRanking={report.hasRanking} />}
            note={
              report.stub ? null : (
                <>
                  Read by the AimStrat engine (beta), version {report.engineVersion}. A later version may read this clip
                  differently.
                </>
              )
            }
          />
        </>
      )}
    </div>
    </Page>
  );
}

/** The previous or next analysed clip in the report (clips that couldn't be analysed are skipped). */
function Step({ to, label }: { to: ClipStep | null; label: "Previous" | "Next" }) {
  const arrow = (
    <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 ${label === "Next" ? "" : "rotate-180"}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m6 3.5 4.5 4.5L6 12.5" />
    </svg>
  );
  const inside =
    label === "Next" ? (
      <>
        Next {arrow}
      </>
    ) : (
      <>
        {arrow} Previous
      </>
    );
  const shape = "inline-flex items-center gap-1 rounded-md px-2.5 py-1";
  if (!to) {
    return (
      <span className={`${shape} text-text-3 opacity-50`} aria-disabled="true">
        {inside}
      </span>
    );
  }
  return (
    <Link
      href={`/clips/${to.id}`}
      title={`Clip ${to.number}: ${to.name}`}
      className={`${shape} font-medium text-text-2 hover:bg-surface-2 hover:text-text`}
      data-testid={label === "Next" ? "next-clip" : "prev-clip"}
    >
      {inside}
    </Link>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-text-2">{children}</p>
    </div>
  );
}
