import type { Metadata } from "next";
import { MyAimView } from "@/components/MyAimView";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { allReports, listClips } from "@/lib/clips";
import { previewReports } from "@/lib/engine/preview";
import { listReports } from "@/lib/reports";
import { myAimUnlocked } from "@/lib/features";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "My aim" };

export default async function MyAimPage() {
  const user = await currentUser();
  if (!user) {
    const reports = previewReports();
    return (
      <Page>
        <PageHead label="My aim" title="Your aim, over time" />
        <PreviewBanner>This is what My aim looks like once you&apos;ve uploaded clips. Example data.</PreviewBanner>
        <MyAimView
          preview
          reports={reports}
          clips={[...reports].reverse().map((r) => ({ id: r.clipId, name: r.name, status: "done", when: r.when, href: "/analysis" }))}
        />
      </Page>
    );
  }
  const [reports, clips, reportsList, unlocked] = await Promise.all([allReports(user), listClips(user), listReports(user), myAimUnlocked(user)]);
  return (
    <Page>
      <PageHead label="My aim" title="Your aim, over time" />
      <MyAimView
        // A clip that is all spectating is someone else's aim: listed, but not counted as the player's.
        reports={reports.filter((r) => r.report.view !== "spectating")}
        reportsList={reportsList}
        locked={!unlocked}
        clips={clips.map((c) => ({ id: c.id, name: c.name, status: c.status, when: c.createdAt, href: `/clips/${c.id}` }))}
      />
    </Page>
  );
}
