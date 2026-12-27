import type { Issue } from "@/lib/engine/model";
import { ProblemCard } from "./ProblemCard";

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
  return (
    <ol className="space-y-3">
      {issues.slice(0, limit).map((i, k) => (
        <ProblemCard key={i.code} rank={k + 1} issue={i} />
      ))}
      {issues.length > limit && (
        <li className="text-xs text-text-3">
          Also seen: {issues.slice(limit).map((i) => i.name).join(", ")}.
        </li>
      )}
    </ol>
  );
}
