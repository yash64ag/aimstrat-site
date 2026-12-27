import Link from "next/link";
import { IssueTrend } from "@/components/results/IssueTrend";
import { WorkOn } from "@/components/results/WorkOn";
import { ReportList, type ReportListItem } from "@/components/reports/ReportList";
import { Soon } from "@/components/site";
import { Tile } from "@/components/sections";
import type { ClipReport } from "@/lib/engine/model";
import { headlineStats } from "@/lib/engine/stats";
import { combineIssues, issueTrends } from "@/lib/engine/summary";
import { ISSUE_INFO } from "@/lib/engine/words";

export type ClipListItem = { id: string; name: string; status: string; when: Date; href: string };

const STATUS: Record<string, { label: string; tone: string }> = {
  uploading: { label: "Upload not finished", tone: "text-warn" },
  rejected: { label: "Couldn't be analysed", tone: "text-danger" },
  queued: { label: "Waiting", tone: "text-text-2" },
  analysing: { label: "Analysing", tone: "text-accent" },
  done: { label: "Ready", tone: "text-accent" },
  failed: { label: "Analysis failed", tone: "text-danger" },
};

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="text-sm text-text-3">{label}</div>
      <div className="mt-1 text-3xl font-bold">{value}</div>
    </div>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 text-2xl font-bold tracking-tight">{children}</h2>;
}

/** My aim: the main page for a player with clips. Used with real data, and with example data as a preview. */
export function MyAimView({
  reports,
  clips,
  reportsList,
  preview = false,
}: {
  preview?: boolean;
  reportsList?: ReportListItem[];
  reports: { clipId: string; name: string; when: Date; report: ClipReport }[];
  clips: ClipListItem[];
}) {
  const issues = combineIssues(reports.map((r) => r.report));
  const trends = issueTrends(reports);
  const s = headlineStats(reports.map((r) => r.report));
  const anyStub = !preview && reports.some((r) => r.report.stub);

  return (
    <div className="space-y-14">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Clips analysed" value={String(s.clips)} />
        <Stat label="Fights read" value={String(s.fights)} />
        <Stat label="Avg time to the head" value={s.avgTimeToHead != null ? `${s.avgTimeToHead.toFixed(2)} s` : "–"} />
        <Stat label="Flicks landing on the head" value={s.flicksOnHead != null ? `${Math.round(s.flicksOnHead * 100)}%` : "–"} />
      </section>

      {anyStub && (
        <p className="rounded-lg border border-warn/40 bg-surface px-3 py-2 text-sm text-text-2">
          <b className="text-warn">Test results.</b> The analysis engine isn&apos;t connected yet: clips currently get the
          engine&apos;s sample fight, not a reading of your own video.
        </p>
      )}

      <section className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <H2>What to work on</H2>
          {reports.length ? (
            <WorkOn issues={issues} hasRanking={reports.some((r) => r.report.hasRanking)} />
          ) : (
            <p className="text-text-2">Upload a clip and your top issues show up here.</p>
          )}
        </div>
        <div>
          <H2>
            Practice plan <Soon />
          </H2>
          <div className="space-y-3">
            {(issues.length ? issues.slice(0, 3) : []).map((i) => (
              <div key={i.code} className="rounded-xl border border-dashed border-line p-4">
                <div className="font-semibold">{ISSUE_INFO[i.code]?.title ?? i.name}</div>
                <div className="mt-1 text-sm text-text-3">Drills and aim-trainer scenarios for this, picked from your clips.</div>
              </div>
            ))}
            {!issues.length && <Tile title="Your drills">Drills aimed at your own weak spots, once you have clips.</Tile>}
          </div>
        </div>
      </section>

      <section>
        <H2>Progress</H2>
        {trends.length && reports.length > 1 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trends.map((t) => (
              <IssueTrend key={t.code} trend={t} />
            ))}
          </div>
        ) : (
          <p className="text-text-2">Your progress shows once two or more clips are analysed.</p>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Tile title={<span className="flex items-center gap-2">Compare clips <Soon /></span>}>
          Put two clips, or this week and last week, side by side.
        </Tile>
        <Tile title={<span className="flex items-center gap-2">Share a result <Soon /></span>}>
          Send a fight&apos;s graph and verdict to Discord or X.
        </Tile>
      </section>

      {reportsList && reportsList.length > 0 && (
        <section>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <H2>Your reports</H2>
            <Link href="/upload" className="text-sm font-semibold text-accent">
              New report →
            </Link>
          </div>
          <ReportList reports={reportsList} />
        </section>
      )}

      <section>
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <H2>Your clips</H2>
          <Link href="/upload" className="text-sm font-semibold text-accent">
            Upload clips →
          </Link>
        </div>
        {clips.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {clips.map((c) => (
              <li key={c.id}>
                <Link href={c.href} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{c.name}</div>
                    <div className="text-xs text-text-3 tabular">
                      {c.when.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                    </div>
                  </div>
                  <span className={`shrink-0 text-sm font-medium ${STATUS[c.status]?.tone ?? ""}`}>
                    {STATUS[c.status]?.label ?? c.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-2">No clips yet.</p>
        )}
      </section>
    </div>
  );
}
