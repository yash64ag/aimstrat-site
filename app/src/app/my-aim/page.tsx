import type { Metadata } from "next";
import { MyAimView } from "@/components/MyAimView";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { allReports } from "@/lib/clips";
import { previewReports } from "@/lib/engine/preview";
import { myAimUnlocked } from "@/lib/features";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "My aim" };

/** The player's aim across all their clips. The reports and clips themselves are on My reports. */
export default async function MyAimPage() {
  const user = await currentUser();
  if (!user) {
    return (
      <Page>
        <PageHead label="My aim" title="Your aim, over time" />
        <PreviewBanner>This is what My aim looks like once you&apos;ve uploaded clips. Example data.</PreviewBanner>
        <MyAimView preview reports={previewReports()} />
      </Page>
    );
  }
  const [reports, unlocked] = await Promise.all([allReports(user), myAimUnlocked(user)]);
  return (
    <Page>
      <PageHead label="My aim" title="Your aim, over time" />
      <MyAimView
        // A clip that is all spectating is someone else's aim: listed on My reports, but not counted as the player's.
        reports={reports.filter((r) => r.report.view !== "spectating")}
        locked={!unlocked}
      />
    </Page>
  );
}
