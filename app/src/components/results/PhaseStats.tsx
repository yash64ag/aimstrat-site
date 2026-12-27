import type { headlineStats } from "@/lib/engine/stats";
import { PHASE_INFO, type Phase, heads, percent, seconds } from "@/lib/engine/words";
import { Meter } from "./bits";

type Stats = ReturnType<typeof headlineStats>;

const fights = (n: number) => `${n} ${n === 1 ? "fight" : "fights"}`;

function Tile({ phase, label, value, note, children }: { phase: Phase; label: string; value: string; note: string; children?: React.ReactNode }) {
  const c = PHASE_INFO[phase].colour;
  return (
    <div
      className="relative overflow-hidden rounded-xl border border-line bg-surface p-5"
      style={{ backgroundImage: `linear-gradient(180deg, color-mix(in oklab, ${c} 12%, transparent), transparent 75%)` }}
      data-testid="phase-stat"
    >
      <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: c }} aria-hidden />
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-2">
        <span className="h-2 w-2 rounded-full" style={{ background: c }} aria-hidden />
        {PHASE_INFO[phase].n} · {phase}
      </div>
      <div className="mt-3 text-sm text-text-2">{label}</div>
      <div className="mt-0.5 text-3xl font-bold tabular">{value}</div>
      <div className="mt-1 text-xs text-text-3 tabular">{note}</div>
      {children}
    </div>
  );
}

/** The headline numbers, one tile per phase of a fight, each saying how many fights it comes from. */
export function PhaseStats({ s }: { s: Stats }) {
  return (
    <section className="grid gap-3 sm:gap-4 md:grid-cols-3" aria-label="Your numbers by phase">
      <Tile
        phase="Placement"
        label="Gap to the head as they appeared"
        value={s.placementGap != null ? heads(s.placementGap) : "–"}
        note={s.placementFights ? `Typical (median) over ${fights(s.placementFights)}` : "Not measured yet"}
      >
        <div className="mt-4 border-t border-line pt-3">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-text-2">Already on the head as they appeared</span>
            <span className="font-semibold tabular">{s.phaseFights ? `${s.onHeadAsAppeared} of ${s.phaseFights}` : "–"}</span>
          </div>
          {s.phaseFights > 0 && <Meter share={s.onHeadAsAppeared / s.phaseFights} colour={PHASE_INFO.Placement.colour} className="mt-2" />}
        </div>
      </Tile>
      <Tile
        phase="Acquisition"
        label="Time to the head"
        value={seconds(s.avgTimeToHead)}
        note={s.timeFights ? `Average over ${fights(s.timeFights)}` : "Not measured yet"}
      >
        <div className="mt-4 border-t border-line pt-3">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-text-2">Flicks landing on the head</span>
            <span className="font-semibold tabular">{s.flicks ? `${s.flicksOnHeadCount} of ${s.flicks}` : "–"}</span>
          </div>
          {s.flicks > 0 && <Meter share={s.flicksOnHeadCount / s.flicks} colour={PHASE_INFO.Acquisition.colour} className="mt-2" />}
        </div>
      </Tile>
      <Tile
        phase="Holding"
        label="Time on the head after reaching it"
        value={percent(s.holdOnShare)}
        note={s.holdFights ? `Average over ${fights(s.holdFights)}` : "Not measured yet"}
      >
        {s.holdOnShare != null && <Meter share={s.holdOnShare} colour={PHASE_INFO.Holding.colour} className="mt-3" />}
      </Tile>
    </section>
  );
}
