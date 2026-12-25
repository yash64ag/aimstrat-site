import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead } from "@/components/site";
import { ResultsView } from "@/components/results/ResultsView";
import { WorkOn } from "@/components/results/WorkOn";
import { parseClipResult } from "@/lib/engine/parse";
import { EXAMPLE_RESULT } from "@/lib/engine/example";
import { exampleVideo } from "@/lib/media";

export const metadata: Metadata = { title: "See analysis" };

const example = parseClipResult(EXAMPLE_RESULT);

export default function AnalysisPage() {
  const video = exampleVideo();
  return (
    <Page>
      <PageHead label="See analysis" title="What an analysis looks like">
        One of our own test clips, read by the engine: four fights, three kills. Press play: the graph and verdicts
        follow the video. This is what you get for every fight in your clips.
      </PageHead>
      {!video && (
        <p className="mb-6 text-sm text-text-3">The clip itself appears here soon; for now the graph plays on its own.</p>
      )}
      <ResultsView report={example} videoUrl={video} duration={video ? null : 10.7} />
      <section className="mt-12 max-w-3xl">
        <h2 className="mb-3 text-2xl font-bold tracking-tight">What to work on</h2>
        <WorkOn issues={example.issues} hasRanking={example.hasRanking} />
      </section>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/upload" className="rounded-lg bg-accent px-6 py-3 font-bold text-accent-ink">
          Upload your own clip
        </Link>
        <Link href="/my-aim" className="rounded-lg border border-line px-6 py-3 font-bold hover:bg-surface-2">
          See My aim
        </Link>
      </div>
    </Page>
  );
}
