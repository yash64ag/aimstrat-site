import Link from "next/link";
import { PhaseChip } from "@/components/results/bits";
import { ProblemCard } from "@/components/results/ProblemCard";
import type { Issue } from "@/lib/engine/model";
import { ISSUE_INFO, STRENGTH_TITLE } from "@/lib/engine/words";

type Where = { clipId: string; name: string; withIssue: number; applies: number };

const fights = (n: number) => (n === 1 ? "fight" : "fights");

/**
 * The report's main list: the problems found across every clip, most important first, each with
 * what was measured, how often, and which clips it showed up in (links to the clip below).
 */
export function TopProblems({ issues, where, hasRanking, limit = 3 }: { issues: Issue[]; where: Record<string, Where[]>; hasRanking: boolean; limit?: number }) {
  if (!hasRanking) return <p className="text-sm text-text-3">The ranking appears here once the engine sends it.</p>;
  if (!issues.length) return <p className="text-sm text-text-2">No aim problem showed up in the fights the engine could judge.</p>;
  return (
    <ol className="space-y-3" data-testid="top-problems">
      {issues.slice(0, limit).map((i, k) => {
        const w = where[i.code] ?? [];
        return (
          <ProblemCard key={i.code} rank={k + 1} issue={i} big>
            {w.length > 0 && (
              <p className="text-xs text-text-3">
                Showed up in:{" "}
                {w.slice(0, 6).map((x, j) => (
                  <span key={x.clipId}>
                    {j > 0 && " · "}
                    <Link href={`#clip-${x.clipId}`} className="break-all underline hover:text-text">
                      {x.name}
                    </Link>{" "}
                    <span className="whitespace-nowrap tabular">
                      ({x.withIssue} of {x.applies})
                    </span>
                  </span>
                ))}
                {w.length > 6 && ` · and ${w.length - 6} more`}
              </p>
            )}
          </ProblemCard>
        );
      })}
      {issues.length > limit && <li className="text-xs text-text-3">Also seen: {issues.slice(limit).map((i) => i.name).join(", ")}.</li>}
    </ol>
  );
}

/** What held up: issues judged in enough fights and rarely found. Only what the clips show. */
export function HeldUp({ items }: { items: Issue[] }) {
  if (!items.length) {
    return <p className="text-sm text-text-3">Shows once the engine has judged something in at least 3 fights and rarely found a problem with it.</p>;
  }
  return (
    <ul className="space-y-2" data-testid="held-up">
      {items.map((i) => {
        const info = ISSUE_INFO[i.code];
        return (
          <li key={i.code} className="flex gap-3 rounded-xl border border-accent/25 bg-accent-soft/40 p-4">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-ink" aria-hidden>
              ✓
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{STRENGTH_TITLE[i.code] ?? `Rarely: ${i.name}`}</span>
                {info && <PhaseChip phase={info.phase} />}
              </div>
              <p className="text-sm text-text-2 tabular">
                A problem in {i.withIssue} of {i.applies} {fights(i.applies)} it could be judged in.
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
