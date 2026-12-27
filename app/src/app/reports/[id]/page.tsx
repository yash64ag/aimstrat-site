import Link from "next/link";
import { notFound } from "next/navigation";
import { Stat } from "@/components/MyAimView";
import { ClipCard } from "@/components/reports/ClipCard";
import { reportDate } from "@/components/reports/ReportList";
import { ReportProgress } from "@/components/reports/ReportProgress";
import { HeldUp, TopProblems } from "@/components/reports/TopProblems";
import { Page, Soon } from "@/components/site";
import { ClipError } from "@/lib/errors";
import { headlineStats } from "@/lib/engine/stats";
import { combineIssues, issueByClip, strengths } from "@/lib/engine/summary";
import { reportStatus, reportWithClips } from "@/lib/reports";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Report", robots: { index: false } };

/**
 * A report: the clips added together, read as one. First the problems found across every clip
 * (the main thing a player came for), then what held up, then each clip with its own analysis.
 */
export default async function ReportPage({ params }: PageProps<"/reports/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  let data, status;
  try {
    [data, status] = await Promise.all([reportWithClips(user, id), reportStatus(user, id)]);
  } catch (e) {
    if (e instanceof ClipError && e.status === 404) notFound();
    throw e;
  }
  const analysed = data.clips.filter((c) => c.report).map((c) => ({ clipId: c.id, name: c.name, report: c.report! }));
  const reports = analysed.map((a) => a.report);
  const issues = combineIssues(reports);
  const where = Object.fromEntries(issues.map((i) => [i.code, issueByClip(analysed, i.code)]));
  const held = strengths(reports);
  const s = headlineStats(reports);
  const anyStub = reports.some((r) => r.stub);
  const versions = [...new Set(reports.filter((r) => !r.stub).map((r) => r.engineVersion))];

  return (
    <Page>
      <div className="space-y-10">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1">
            <Link href="/my-aim" className="text-sm text-text-3 hover:text-text">
              ← My aim
            </Link>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Your aim report</h1>
            <p className="text-sm text-text-3 tabular">
              {reportDate(data.createdAt)} · {data.clips.length} {data.clips.length === 1 ? "clip" : "clips"}
              {s.fights ? ` · ${s.fights} ${s.fights === 1 ? "fight" : "fights"} read` : ""}
            </p>
          </div>
          {data.open && (
            <Link href="/upload" className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:bg-surface-2">
              Add more clips
            </Link>
          )}
        </div>

        {status.pending > 0 && <ReportProgress reportId={data.id} initial={status.clips} />}

        {anyStub && (
          <p className="rounded-lg border border-warn/40 bg-surface px-3 py-2 text-sm text-text-2">
            <b className="text-warn">Test results.</b> Some clips got the engine&apos;s sample fight, not a reading of your own video.
          </p>
        )}

        {analysed.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface p-5 text-text-2">
            {status.pending > 0
              ? "Your report shows here as soon as the first clip is analysed."
              : data.clips.length
                ? "None of these clips could be analysed. Each one below says why."
                : "This report has no clips."}
          </p>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <Stat label="Clips analysed" value={String(s.clips)} />
              <Stat label="Fights read" value={String(s.fights)} />
              <Stat label="Avg time to the head" value={s.avgTimeToHead != null ? `${s.avgTimeToHead.toFixed(2)} s` : "–"} />
              <Stat label="Flicks landing on the head" value={s.flicksOnHead != null ? `${Math.round(s.flicksOnHead * 100)}%` : "–"} />
            </section>

            <section className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div>
                <h2 className="mb-1 text-2xl font-bold tracking-tight">Your top problems</h2>
                <p className="mb-4 text-sm text-text-3">
                  Across {analysed.length === 1 ? "this clip" : `all ${analysed.length} clips`}, most important first.
                </p>
                <TopProblems issues={issues} where={where} hasRanking={reports.some((r) => r.hasRanking)} />
              </div>
              <div className="space-y-8">
                <div>
                  <h2 className="mb-1 text-2xl font-bold tracking-tight">What held up</h2>
                  <p className="mb-4 text-sm text-text-3">Judged often and rarely a problem in these clips.</p>
                  <HeldUp items={held} />
                </div>
                <div>
                  <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                    Practice plan <Soon />
                  </h2>
                  <p className="text-sm text-text-3">Drills for your top problems, picked from what these clips show.</p>
                </div>
              </div>
            </section>
          </>
        )}

        <section>
          <h2 className="mb-1 text-2xl font-bold tracking-tight">Each clip</h2>
          <p className="mb-4 text-sm text-text-3">Open a clip to see its fights, the graph in step with the video, and its own top problems.</p>
          <div className="space-y-3">
            {data.clips.map((c, k) => (
              <ClipCard
                key={c.id}
                startOpen={data.clips.length === 1}
                clip={{ id: c.id, index: k + 1, name: c.name, status: c.status, durationS: c.durationS, reason: c.reason, report: c.report, videoUrl: c.videoUrl, videoDeleted: c.videoDeleted }}
              />
            ))}
          </div>
        </section>

        {versions.length > 0 && (
          <p className="text-xs text-text-3">
            Read by the AimStrat engine (beta), version {versions.join(", ")}. A later version may read these clips differently.
          </p>
        )}
      </div>
    </Page>
  );
}
