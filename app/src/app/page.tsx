import Link from "next/link";
import { HeroBackground } from "@/components/HeroBackground";
import { SiteFooter, SiteHeader } from "@/components/site";
import { ClipGuide, Faq, Plans, Tile } from "@/components/sections";
import { ResultsView } from "@/components/results/ResultsView";
import { WorkOn } from "@/components/results/WorkOn";
import { config } from "@/lib/config";
import { parseClipResult } from "@/lib/engine/parse";
import { EXAMPLE_RESULT } from "@/lib/engine/example";
import { MOVE_INFO } from "@/lib/engine/words";
import { exampleVideo, heroLabels, heroLabelsPoster } from "@/lib/media";

const example = parseClipResult(EXAMPLE_RESULT);

function Section({ id, label, title, children }: { id?: string; label: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto w-full max-w-6xl scroll-mt-16 border-t border-line px-4 py-16 sm:px-6 sm:py-20">
      <div className="mb-8">
        <div className="text-sm font-semibold text-accent">{label}</div>
        <h2 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const video = exampleVideo();
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero, with the montage and the analysis playing behind it */}
        <section className="relative isolate flex min-h-[78vh] items-center overflow-hidden">
          <HeroBackground labelsSrc={heroLabels()} poster={heroLabelsPoster()} />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-20 sm:px-6">
            <h1 className="max-w-3xl text-5xl font-bold tracking-tight sm:text-7xl sm:leading-[1.02]">
              AimStrat: <span className="text-accent">high level</span> aim analysis
            </h1>
            <p className="mt-6 max-w-xl text-lg text-text-2 sm:text-xl">
              AimStrat goes much deeper into aim analysis and improvement than anything you&apos;ve seen. Built for
              Valorant. Works from a clip.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/upload" className="rounded-lg bg-accent px-6 py-3 text-base font-bold text-accent-ink">
                Upload a clip
              </Link>
              <Link href="/analysis" className="rounded-lg border border-line bg-black/40 px-6 py-3 text-base font-bold hover:bg-surface-2">
                See example analysis
              </Link>
            </div>
            <ul className="mt-12 flex flex-wrap gap-x-8 gap-y-2 text-sm text-text-2">
              {["No downloads", "No anti-cheat risk", "No account linking", "Every verdict measured"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Example */}
        <Section id="example" label="See analysis" title="One real clip, fully read">
          <p className="mb-6 max-w-2xl text-text-2">
            Four fights, three kills, every aim stroke read. Press play, or pick a fight to jump to it.
          </p>
          <ResultsView report={example} videoUrl={video} duration={video ? null : 10.7} />
          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div className="max-w-3xl">
              <h3 className="mb-3 text-xl font-semibold">What to work on</h3>
              <WorkOn issues={example.issues} hasRanking={example.hasRanking} />
            </div>
            <Link href="/analysis" className="rounded-lg border border-line px-5 py-2.5 font-bold hover:bg-surface-2">
              Open the full analysis →
            </Link>
          </div>
        </Section>

        {/* How it reads aim */}
        <Section id="how" label="How it works" title="Every fight, move by move">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(["flick", "adjust", "track", "moving"] as const).map((k) => (
              <div key={k} className="rounded-xl border border-line bg-surface p-5">
                <div className="flex items-center gap-2 text-lg font-semibold">
                  <span className="h-3 w-3 rounded-sm" style={{ background: MOVE_INFO[k].colour }} aria-hidden />
                  {MOVE_INFO[k].label}
                </div>
                <p className="mt-1 text-text-2">
                  {k === "flick" && "Your first big move to the enemy."}
                  {k === "adjust" && "A small correction toward the head."}
                  {k === "track" && "Following a moving head."}
                  {k === "moving" && "Not aim. Never judged."}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Tile title="1 · Placement">Where your crosshair was when they appeared.</Tile>
            <Tile title="2 · Acquisition">How fast you got on the head, and where each move landed.</Tile>
            <Tile title="3 · Holding">How well you stayed on the head.</Tile>
          </div>
          <p className="mt-8 max-w-3xl text-xl leading-relaxed sm:text-2xl">
            &ldquo;Flick ended <b className="text-accent">1.1 head widths too far left</b>, short of the head.{" "}
            <b className="text-accent">2.0 head widths too low</b>.&rdquo;
          </p>
          <p className="mt-2 text-sm text-text-3">Every verdict: a direction, a distance, a degree.</p>
        </Section>

        {/* Rules */}
        <Section label="Ground rules" title="No fluff">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile title="No sens advice">Your sensitivity is yours.</Tile>
            <Tile title="No shot grading">It&apos;s about your crosshair.</Tile>
            <Tile title="Moving isn't judged">Walking is not aim.</Tile>
            <Tile title="No generic tips">Only what your clip shows.</Tile>
          </div>
        </Section>

        {/* Clip guide */}
        <Section id="clips" label="Clip guide" title="Record it right">
          <ClipGuide />
        </Section>

        {/* Pricing */}
        <Section id="pricing" label="Plans" title="Start free. Upgrade for more clips.">
          <Plans />
          <Link href="/pricing" className="mt-6 inline-block font-semibold text-accent">
            Compare plans in detail →
          </Link>
        </Section>

        {/* FAQ */}
        <Section id="faq" label="FAQ" title="Questions">
          <Faq />
        </Section>

        {/* Honest about accuracy */}
        <Section label="Accuracy" title="Getting better every month">
          <div className="grid gap-4 md:grid-cols-2">
            <Tile title="It misses some moves">
              Right now the engine finds about 3 in 4 of the aim moves a person marks on the same clip. It&apos;s
              improving, and you can report any fight it misread.
            </Tile>
            <Tile title="Your clips stay yours">
              Private. Deleted on request. Videos removed after {config.CLIP_RETENTION_DAYS} days. Never used for
              training unless you say yes.
            </Tile>
          </div>
        </Section>

        {/* Closing call */}
        <section className="mx-auto w-full max-w-6xl border-t border-line px-4 py-20 text-center sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">See what your aim really does</h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/upload" className="rounded-lg bg-accent px-6 py-3 font-bold text-accent-ink">
              Upload a clip
            </Link>
            <Link href="/pricing" className="rounded-lg border border-line px-6 py-3 font-bold hover:bg-surface-2">
              See plans
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
