import Link from "next/link";
import type { Issue } from "@/lib/engine/model";
import { ISSUE_INFO, STRENGTH_TITLE, degreeWord } from "@/lib/engine/words";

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
        const info = ISSUE_INFO[i.code];
        const w = where[i.code] ?? [];
        return (
          <li key={i.code} className="flex gap-3 rounded-xl border border-line bg-surface p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-ink">{k + 1}</span>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg font-semibold">{i.name}</span>
                {info && <span className="text-xs text-text-3">{info.phase}</span>}
              </div>
              {info && <p className="text-sm text-text-2">{info.what}</p>}
              <p className="text-sm tabular">
                In <b>{i.withIssue}</b> of {i.applies} {fights(i.applies)} it could be judged in, {degreeWord(i.meanDegree)} on average.
              </p>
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
            </div>
          </li>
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
      {items.map((i) => (
        <li key={i.code} className="rounded-xl border border-line bg-surface p-4">
          <div className="font-semibold">{STRENGTH_TITLE[i.code] ?? `Rarely: ${i.name}`}</div>
          <p className="mt-0.5 text-sm text-text-2 tabular">
            A problem in {i.withIssue} of {i.applies} {fights(i.applies)} it could be judged in.
          </p>
        </li>
      ))}
    </ul>
  );
}
