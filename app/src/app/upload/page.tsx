import type { Metadata } from "next";
import Link from "next/link";
import { OutOfClipsCard } from "@/components/app/OutOfClips";
import { UploadBox } from "@/components/app/UploadBox";
import { ReportList } from "@/components/reports/ReportList";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { ClipGuide } from "@/components/sections";
import { config, limits } from "@/lib/config";
import { listReports } from "@/lib/reports";
import { currentUser } from "@/lib/session";
import { clipCount, dayAndMonth, outOfClipsInfo, type Usage, usageFor } from "@/lib/usage";

const PLAN_NAMES = { free: "Free", pro: "Pro", elite: "Elite" } as const;

export const metadata: Metadata = { title: "Upload clips" };

export default async function UploadPage({ searchParams }: PageProps<"/upload">) {
  const user = await currentUser();
  const recent = user ? (await listReports(user)).slice(0, 5) : [];
  let usage: Usage | null = user ? await usageFor(user) : null;
  // Admins can see what a Free player sees once out of clips: ?preview=out-of-uploads (the page as it
  // opens) or ?preview=popup (the drop box, where adding a clip shows the pop-up; nothing uploads).
  const { preview } = await searchParams;
  const previewing = user?.isAdmin && usage && (preview === "out-of-uploads" || preview === "popup") ? preview : null;
  if (previewing && usage) {
    usage = { ...usage, plan: "free", limit: config.MONTHLY_CLIP_LIMIT, used: config.MONTHLY_CLIP_LIMIT, siteFull: false };
  }
  const outOfClips = usage && previewing !== "popup" ? usage.siteFull || usage.used >= usage.limit : false;
  const clipsLeft = usage && Number.isFinite(usage.limit) ? Math.max(0, usage.limit - usage.used) : null;
  const resets = usage ? dayAndMonth(usage.resetsOn) : "";
  const open = config.ACCESS_MODE === "open";
  return (
    <Page>
      <PageHead label="Upload clips" title="Drop your clips, get your aim read">
        Drop a folder or several clips, or add them one after another. They all go into one report: your top problems
        across every clip, then each clip on its own. We email you when it&apos;s ready.
      </PageHead>
      {!user && (
        <PreviewBanner>
          {open
            ? `Sign in to upload. Start free: ${clipCount(config.MONTHLY_CLIP_LIMIT)} a month on the Free plan.`
            : "Sign in to upload. AimStrat isn't open to everyone yet: uploads are for invited players for now."}
        </PreviewBanner>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {user && outOfClips ? (
            <OutOfClipsCard info={outOfClipsInfo(usage!)} />
          ) : user ? (
            <UploadBox limits={limits} maxPerReport={config.MAX_CLIPS_PER_REPORT} clipsLeft={clipsLeft} limitInfo={usage ? outOfClipsInfo(usage) : undefined} />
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
            <span data-testid="clip-usage">
              {!usage
                ? `Free plan: ${clipCount(config.MONTHLY_CLIP_LIMIT)} a month`
                : Number.isFinite(usage.limit)
                  ? `${PLAN_NAMES[usage.plan]} plan: ${Math.max(0, usage.limit - usage.used)} of ${clipCount(usage.limit)} left this month · more on ${resets}`
                  : user!.isAdmin
                    ? `Unlimited clips (admin) · ${usage.used} this month`
                    : "No clip limit while AimStrat is invite-only"}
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
