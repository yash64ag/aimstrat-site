import type { Metadata } from "next";
import Link from "next/link";
import { UploadBox } from "@/components/app/UploadBox";
import { Page, PageHead, PreviewBanner, Soon } from "@/components/site";
import { ClipGuide } from "@/components/sections";
import { config, limits } from "@/lib/config";
import { monthlyClipLimit } from "@/lib/access";
import { listClips } from "@/lib/clips";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Upload a clip" };

export default async function UploadPage() {
  const user = await currentUser();
  const recent = user ? (await listClips(user)).slice(0, 5) : [];
  const limit = user ? monthlyClipLimit(user.email) : null;
  return (
    <Page>
      <PageHead label="Upload a clip" title="Drop a clip, get your aim read">
        One clip of your own gameplay. Analysis takes a few minutes, and we email you when it&apos;s ready.
      </PageHead>
      {!user && <PreviewBanner>Sign in to upload. Uploads are open to invited players while AimStrat is in beta.</PreviewBanner>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {user ? (
            <UploadBox limits={limits} />
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-surface p-6 text-center">
              <p className="text-lg font-semibold">Drop a clip here</p>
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
            <span className="flex items-center gap-2">
              Upload several at once <Soon />
            </span>
          </div>
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">Recent uploads</h2>
          {recent.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
              {recent.map((c) => (
                <li key={c.id}>
                  <Link href={`/clips/${c.id}`} className="flex justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                    <span className="truncate">{c.name}</span>
                    <span className="shrink-0 text-sm text-text-3">{c.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-text-3">Your uploads show up here.</p>
          )}
        </div>
      </div>

      <section className="mt-16 border-t border-line pt-12">
        <h2 className="mb-6 text-2xl font-bold tracking-tight">Clip guide</h2>
        <ClipGuide />
      </section>
    </Page>
  );
}
