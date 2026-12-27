import type { ClipReport, Issue } from "./model";
import { ISSUE_INFO } from "./words";

/**
 * Every issue judged across several clips, found or not: the engine's per-clip counts added
 * together (fights judged and fights with the issue summed; the degree averaged over the fights that
 * had it), scored the way the engine ranks a batch: share x mean degree x weight.
 */
export function combineJudged(reports: ClipReport[]): Issue[] {
  const by = new Map<string, { applies: number; withIssue: number; degreeSum: number; weight: number; name: string }>();
  for (const r of reports) {
    for (const i of r.judged) {
      const row = by.get(i.code) ?? { applies: 0, withIssue: 0, degreeSum: 0, weight: i.weight, name: i.name };
      row.applies += i.applies;
      row.withIssue += i.withIssue;
      row.degreeSum += i.meanDegree * i.withIssue;
      by.set(i.code, row);
    }
  }
  return [...by]
    .map(([code, r]) => {
      const share = r.applies ? r.withIssue / r.applies : 0;
      const meanDegree = r.withIssue ? r.degreeSum / r.withIssue : 0;
      return {
        code,
        name: ISSUE_INFO[code]?.title ?? r.name,
        applies: r.applies,
        withIssue: r.withIssue,
        share,
        meanDegree,
        weight: r.weight,
        score: share * meanDegree * r.weight,
      };
    })
    .sort((a, b) => b.score - a.score);
}

/** "What to work on" across several clips: the issues seen at least once, most important first. */
export function combineIssues(reports: ClipReport[]): Issue[] {
  return combineJudged(reports).filter((i) => i.withIssue > 0);
}

/**
 * What held up: issues the engine could judge in at least `minFights` fights and found in no more
 * than `maxShare` of them, most fights judged first. Only what the clips show; nothing generic.
 */
export function strengths(reports: ClipReport[], { minFights = 3, maxShare = 0.2, limit = 3 } = {}): Issue[] {
  return combineJudged(reports)
    .filter((i) => i.applies >= minFights && i.share <= maxShare)
    .sort((a, b) => a.share - b.share || b.applies - a.applies)
    .slice(0, limit);
}

/** Where an issue showed up: each clip with at least one fight that had it. */
export function issueByClip(items: { clipId: string; name: string; report: ClipReport }[], code: string) {
  return items
    .map((it) => {
      const i = it.report.judged.find((x) => x.code === code);
      return { clipId: it.clipId, name: it.name, withIssue: i?.withIssue ?? 0, applies: i?.applies ?? 0 };
    })
    .filter((x) => x.withIssue > 0);
}

export type TrendPoint = { clipId: string; label: string; when: string; share: number | null; applies: number; withIssue: number };
export type Trend = { code: string; name: string; points: TrendPoint[] };

/**
 * Per issue, the share of judged fights that had it, clip by clip, oldest first. An issue gets a
 * trend once it has been seen at least once; a clip where it couldn't be judged has no point.
 */
export function issueTrends(items: { clipId: string; name: string; when: Date; report: ClipReport }[]): Trend[] {
  const sorted = [...items].sort((a, b) => a.when.getTime() - b.when.getTime());
  const seen = new Map<string, string>();
  for (const it of sorted) for (const i of it.report.issues) seen.set(i.code, ISSUE_INFO[i.code]?.title ?? i.name);
  const latestScore = (code: string) => {
    for (let k = sorted.length - 1; k >= 0; k--) {
      const i = sorted[k].report.judged.find((x) => x.code === code);
      if (i) return i.score;
    }
    return 0;
  };
  return [...seen]
    .map(([code, name]) => ({
      code,
      name,
      points: sorted.map((it) => {
        const i = it.report.judged.find((x) => x.code === code);
        return {
          clipId: it.clipId,
          label: it.name,
          when: it.when.toISOString(),
          share: i && i.applies > 0 ? i.withIssue / i.applies : null,
          applies: i?.applies ?? 0,
          withIssue: i?.withIssue ?? 0,
        };
      }),
    }))
    .sort((a, b) => latestScore(b.code) - latestScore(a.code));
}
