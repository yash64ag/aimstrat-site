import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { Stat } from "@/components/MyAimView";
import { planInfo, planFor } from "@/lib/plans";
import { getProfile, playerRecord, RANKS, REGIONS, ROLES, type Profile } from "@/lib/profile";
import { currentUser } from "@/lib/session";
import { dayAndMonth } from "@/lib/usage";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Profile", robots: { index: false } };

const EMPTY: Profile = { name: "", riotId: null, region: null, rank: null, peakRank: null, role: null, mainAgents: null, goal: null };

function date(d: Date | null): string {
  return d ? `${dayAndMonth(d)} ${d.getUTCFullYear()}` : "–";
}

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await currentUser();
  const { welcome } = await searchParams;
  const [profile, record, plan] = user
    ? await Promise.all([getProfile(user.id), playerRecord(user.id), planFor(user.id)])
    : [EMPTY, { joined: null, clipsAnalysed: 0, firstClip: null }, "free" as const];
  return (
    <Page>
      <PageHead label="Account" title={welcome ? "Welcome to AimStrat" : "Your profile"}>
        {welcome
          ? "Your account is ready. Tell AimStrat a little about you, then upload your first clip."
          : "Who you are as a player. Your clips and their analyses are kept with it."}
      </PageHead>
      {!user && <PreviewBanner>This is your profile once you&apos;re signed in.</PreviewBanner>}
      <div className="grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <ProfileForm profile={profile} lists={{ regions: REGIONS, ranks: RANKS, roles: ROLES }} disabled={!user} />
        <aside className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Clips analysed" value={String(record.clipsAnalysed)} />
            <Stat label="Plan" value={planInfo(plan).name} />
          </div>
          <div className="space-y-2 rounded-xl border border-line bg-surface p-5 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-text-3">Member since</span>
              <span>{date(record.joined)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-text-3">First clip analysed</span>
              <span>{date(record.firstClip)}</span>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5 text-sm text-text-2">
            Your progress across clips is on{" "}
            <Link href="/my-aim" className="font-semibold text-accent">
              My aim
            </Link>
            . {welcome || record.clipsAnalysed === 0 ? (
              <Link href="/upload" className="font-semibold text-accent">
                Upload your first clip →
              </Link>
            ) : null}
          </div>
          <p className="text-xs text-text-3">
            Your profile doesn&apos;t change how a clip is read: the engine reads only the video. Deleting your account deletes your profile.
          </p>
        </aside>
      </div>
    </Page>
  );
}
