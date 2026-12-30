import type { Metadata } from "next";
import Link from "next/link";
import { ClipList } from "@/components/reports/ClipList";
import { ReportList } from "@/components/reports/ReportList";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { listClips } from "@/lib/clips";
import { previewReports } from "@/lib/engine/preview";
import { listReports } from "@/lib/reports";
import { currentUser } from "@/lib/session";
import { clipCount, dayAndMonth, usageFor } from "@/lib/usage";

export const metadata: Metadata = { title: "My reports" };

const PLAN_NAMES = { free: "Free", pro: "Pro", elite: "Elite" } as const;

function H2({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="text-2xl font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

/** My reports: every report (clips read together) and every clip on its own, newest first. */
export default async function MyReportsPage() {
  const user = await currentUser();
  if (!user) {
    const examples = previewReports();
    return (
      <Page>
        <PageHead label="My reports" title="Your reports and clips" />
        <PreviewBanner>This is where your reports and clips show up once you&apos;ve uploaded. Example data.</PreviewBanner>
        <div className="space-y-12">
          <section>
            <H2>Reports</H2>
            <ReportList reports={[{ id: "example", createdAt: examples[examples.length - 1]?.when ?? new Date(), clips: examples.length, analysed: examples.length, pending: 0, href: "/analysis" }]} />
          </section>
          <section>
            <H2>Clips</H2>
            <ClipList clips={[...examples].reverse().map((r) => ({ id: r.clipId, name: r.name, status: "done", when: r.when, href: "/analysis" }))} />
          </section>
        </div>
      </Page>
    );
  }
  const [reports, clips, usage] = await Promise.all([listReports(user), listClips(user), usageFor(user)]);
  const limited = Number.isFinite(usage.limit);
  const left = limited ? Math.max(0, usage.limit - usage.used) : null;
  return (
    <Page>
      <PageHead label="My reports" title="Your reports and clips">
        Every report you&apos;ve made, with each clip&apos;s analysis inside it.
      </PageHead>
      <div className="mb-10 flex flex-wrap items-center gap-3">
        <Link href="/upload" className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink hover:opacity-90">
          New report
        </Link>
        <span className="text-sm text-text-3 tabular" data-testid="reports-usage">
          {limited
            ? `${PLAN_NAMES[usage.plan]} plan: ${left} of ${clipCount(usage.limit)} left this month · more on ${dayAndMonth(usage.resetsOn)}`
            : `${clipCount(usage.used)} this month`}
        </span>
        {limited && left === 0 && usage.plan !== "elite" && (
          <Link href="/pricing" className="text-sm font-semibold text-accent">
            Upgrade plan →
          </Link>
        )}
      </div>
      <div className="space-y-12">
        <section>
          <H2>Reports</H2>
          {reports.length ? (
            <ReportList reports={reports} />
          ) : (
            <p className="rounded-xl border border-line bg-surface p-5 text-text-2">
              No reports yet.{" "}
              <Link href="/upload" className="font-semibold text-accent">
                Upload clips
              </Link>{" "}
              and your first report shows up here.
            </p>
          )}
        </section>
        {clips.length > 0 && (
          <section>
            <H2>Clips</H2>
            <ClipList clips={clips.map((c) => ({ id: c.id, name: c.name, status: c.status, when: c.createdAt, href: `/clips/${c.id}` }))} />
          </section>
        )}
      </div>
    </Page>
  );
}
