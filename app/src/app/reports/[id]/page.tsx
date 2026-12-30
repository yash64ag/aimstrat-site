import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipCard } from "@/components/reports/ClipCard";
import { reportDate } from "@/components/reports/ReportList";
import { ReportProgress } from "@/components/reports/ReportProgress";
import { HeldUp, TopProblems } from "@/components/reports/TopProblems";
import { PhaseStats } from "@/components/results/PhaseStats";
import { Page, Soon } from "@/components/site";
import { ClipError } from "@/lib/errors";
import { headlineStats } from "@/lib/engine/stats";
import { combineIssues, issueByClip, strengths } from "@/lib/engine/summary";
import { reportedFights } from "@/lib/feedback";
import { getPrefs } from "@/lib/preferences";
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
  const [prefs, reported] = await Promise.all([getPrefs(user.id), reportedFights(user, data.clips.map((c) => c.id))]);
  const all = data.clips.filter((c) => c.report).map((c) => ({ clipId: c.id, name: c.name, report: c.report! }));
  // A clip that is all spectating is someone else's aim: shown below, but not counted as the player's
  // own, unless every clip is like that (then the report reads the watched players' aim, and says so).
  const own = all.filter((a) => a.report.view !== "spectating");
  const spectated = all.length - own.length;
  const watchedOnly = own.length === 0 && spectated > 0;
  const analysed = watchedOnly ? all : own;
  const reports = analysed.map((a) => a.report);
  const issues = combineIssues(reports);
  const where = Object.fromEntries(issues.map((i) => [i.code, issueByClip(analysed, i.code)]));
  const held = strengths(reports);
  const s = headlineStats(reports);
  const anyStub = reports.some((r) => r.stub);
  const versions = [...new Set(reports.filter((r) => !r.stub).map((r) => r.engineVersion))];

  return (
    <Page wider>
      <div className="space-y-10">
        <header className="relative overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="phase-glow absolute inset-0" aria-hidden />
          <div className="relative flex flex-wrap items-end gap-4 p-5 sm:p-7">
            <div className="min-w-0 flex-1">
              <Link href="/reports" className="text-sm text-text-2 hover:text-text">
                ← My reports
              </Link>
              <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{watchedOnly ? "Aim report" : "Your aim report"}</h1>
              <p className="mt-1 text-sm text-text-2 tabular">{reportDate(data.createdAt)}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-sm tabular">
                <Pill>
                  <b>{all.length}</b> of {data.clips.length} {data.clips.length === 1 ? "clip" : "clips"} analysed
                </Pill>
                {s.fights > 0 && (
                  <Pill>
                    <b>{s.fights}</b> {s.fights === 1 ? "fight" : "fights"} read
                  </Pill>
                )}
                {spectated > 0 && (
                  <Pill>
                    <b>{spectated}</b> spectated {spectated === 1 ? "clip" : "clips"}
                  </Pill>
                )}
              </div>
            </div>
            {data.open && (
              <Link href="/upload" className="rounded-lg bg-text px-4 py-2 text-sm font-semibold text-bg hover:opacity-90">
                Add more clips
              </Link>
            )}
          </div>
        </header>

        {status.pending > 0 && <ReportProgress reportId={data.id} initial={status.clips} />}

        {anyStub && (
          <p className="rounded-lg border border-warn/40 bg-surface px-3 py-2 text-sm text-text-2">
            <b className="text-warn">Test results.</b> Some clips got the engine&apos;s sample fight, not a reading of your own video.
          </p>
        )}

        {spectated > 0 && (
          <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text-2" data-testid="spectated-note">
            {watchedOnly
              ? "Every clip here is someone else's view (you were spectating), so this report reads the aim of the players you watched, not yours."
              : `${spectated} ${spectated === 1 ? "clip is" : "clips are"} someone else's view (you were spectating). ${spectated === 1 ? "It's" : "They're"} shown below, but left out of your numbers and problems.`}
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
            <PhaseStats s={s} />

            <section className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div>
                <h2 className="mb-1 text-2xl font-bold tracking-tight">{watchedOnly ? "Top problems in these clips" : "Your top problems"}</h2>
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
                clip={{ id: c.id, index: k + 1, name: c.name, status: c.status, durationS: c.durationS, fps: c.fps, reason: c.reason, report: c.report, videoUrl: c.videoUrl, videoDeleted: c.videoDeleted }}
                feedback={{ clipId: c.id, trainingOptIn: prefs.trainingOptIn, reported: reported[c.id] ?? [] }}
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

function Pill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-white/15 bg-black/40 px-3 py-1 text-text-2 backdrop-blur [&_b]:text-text">{children}</span>;
}
