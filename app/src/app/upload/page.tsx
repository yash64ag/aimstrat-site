import type { Metadata } from "next";
import Link from "next/link";
import { UploadBox } from "@/components/app/UploadBox";
import { ReportList } from "@/components/reports/ReportList";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { ClipGuide } from "@/components/sections";
import { config, limits } from "@/lib/config";
import { monthlyClipLimit } from "@/lib/access";
import { listReports } from "@/lib/reports";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Upload clips" };

export default async function UploadPage() {
  const user = await currentUser();
  const recent = user ? (await listReports(user)).slice(0, 5) : [];
  const limit = user ? monthlyClipLimit(user.email) : null;
  return (
    <Page>
      <PageHead label="Upload clips" title="Drop your clips, get your aim read">
        Drop a folder or several clips, or add them one after another. They all go into one report: your top problems
        across every clip, then each clip on its own. We email you when it&apos;s ready.
      </PageHead>
      {!user && <PreviewBanner>Sign in to upload. Uploads are open to invited players while AimStrat is in beta.</PreviewBanner>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {user ? (
            <UploadBox limits={limits} maxPerReport={config.MAX_CLIPS_PER_REPORT} />
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-surface p-6 text-center">
              <p className="text-lg font-semibold">Drop clips or a folder here</p>
              <p className="text-sm text-text-3">
                MP4 or MOV · up to {limits.maxSeconds} s and {Math.round(limits.maxBytes / 1024 / 1024)} MB
              </p>
              <Link href="/sign-in" className="mt-2 rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink">
                Sign in to upload
              </Link>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-3">
            <span>
              {limit == null
                ? "XX clips a month on Pro"
                : Number.isFinite(limit)
                  ? `XX of ${limit} clips left this month`
                  : config.ACCESS_MODE === "closed"
                    ? "Unlimited clips during the closed beta"
                    : "Unlimited clips"}
            </span>

          </div>
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">Recent reports</h2>
          {recent.length ? <ReportList reports={recent} /> : <p className="text-text-3">Your reports show up here.</p>}
        </div>
      </div>

      <section className="mt-16 border-t border-line pt-12">
        <h2 className="mb-6 text-2xl font-bold tracking-tight">Clip guide</h2>
        <ClipGuide />
      </section>
    </Page>
  );
}
