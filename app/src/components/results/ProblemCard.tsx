import type { Issue } from "@/lib/engine/model";
import { ISSUE_INFO, PHASE_INFO, degreeWord } from "@/lib/engine/words";
import { DegreeDots, Meter, PhaseChip } from "./bits";

const fights = (n: number) => (n === 1 ? "fight" : "fights");

/**
 * One ranked problem: its number and a rail in its phase's colour, what was measured, how often (with
 * a bar), how badly on average, and anything the page adds below (e.g. the clips it showed up in).
 */
export function ProblemCard({ rank, issue: i, big = false, children }: { rank: number; issue: Issue; big?: boolean; children?: React.ReactNode }) {
  const info = ISSUE_INFO[i.code];
  const colour = info ? PHASE_INFO[info.phase].colour : "var(--text-3)";
  return (
    <li className="relative flex gap-3 overflow-hidden rounded-xl border border-line bg-surface p-4 pl-5" data-testid="problem-card">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: colour }} aria-hidden />
      <span
        className={`flex shrink-0 items-center justify-center rounded-full font-bold text-black ${big ? "h-8 w-8" : "h-7 w-7 text-sm"}`}
        style={{ background: colour }}
      >
        {rank}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={big ? "text-lg font-semibold" : "font-semibold"}>{i.name}</span>
          {info && <PhaseChip phase={info.phase} />}
        </div>
        {info && <p className="text-sm text-text-2">{info.what}</p>}
        <div className="flex items-center gap-3">
          <Meter share={i.applies ? i.withIssue / i.applies : 0} colour={colour} className="w-full max-w-[14rem]" />
          <span className="shrink-0 text-sm tabular">
            <b>{i.withIssue}</b> of {i.applies} {fights(i.applies)}
          </span>
        </div>
        <p className="text-xs text-text-3">
          Out of the {i.applies} {fights(i.applies)} it could be judged in ·{" "}
          <span className="inline-flex items-center gap-1.5 text-text-2">
            <DegreeDots degree={i.meanDegree} /> {degreeWord(i.meanDegree)} on average
          </span>
        </p>
        {children}
      </div>
    </li>
  );
}
