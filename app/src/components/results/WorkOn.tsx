import type { Issue } from "@/lib/engine/model";
import { ISSUE_INFO, degreeWord } from "@/lib/engine/words";

/**
 * "What to work on": the engine's ranked issues, most important first. Each row says what was
 * measured and how often; practice advice is left to the engine's advice layer (not built yet).
 */
export function WorkOn({
  issues,
  hasRanking,
  fightsLabel = "fights",
  limit = 3,
}: {
  issues: Issue[];
  hasRanking: boolean;
  fightsLabel?: string;
  limit?: number;
}) {
  if (!hasRanking) {
    return <p className="text-sm text-text-3">The ranking of what to work on appears here once the engine sends it.</p>;
  }
  if (issues.length === 0) {
    return <p className="text-sm text-text-2">No aim issue showed up in the {fightsLabel} the engine could judge.</p>;
  }
  const top = issues.slice(0, limit);
  return (
    <ol className="space-y-3">
      {top.map((i, k) => {
        const info = ISSUE_INFO[i.code];
        return (
          <li key={i.code} className="flex gap-3 rounded-xl border border-line bg-surface p-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-ink">
              {k + 1}
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{i.name}</span>
                {info && <span className="text-xs text-text-3">{info.phase}</span>}
              </div>
              {info && <p className="text-sm text-text-2">{info.what}</p>}
              <p className="text-sm tabular">
                In <b>{i.withIssue}</b> of {i.applies} {i.applies === 1 ? "fight" : "fights"} it could be judged in,{" "}
                {degreeWord(i.meanDegree)} on average.
              </p>
            </div>
          </li>
        );
      })}
      {issues.length > limit && (
        <li className="text-xs text-text-3">
          Also seen: {issues.slice(limit).map((i) => i.name).join(", ")}.
        </li>
      )}
    </ol>
  );
}
