import type { ClipReport } from "./model";

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Headline numbers across clips, one per phase of a fight, each with how many fights it comes from:
 * the gap to the head as enemies appeared (median: one far-off enemy shouldn't swing it), the time
 * to the head and the flicks landing on it, and the share of time kept on the head once there.
 */
export function headlineStats(reports: ClipReport[]) {
  const fights = reports.flatMap((r) => r.fights);
  const gaps = fights.map((f) => f.phases?.placementGapHeads).filter(isNum);
  const placed = fights.filter((f) => f.phases);
  const byPlacement = placed.filter((f) => f.phases?.byPlacement).length;
  const times = fights.map((f) => f.phases?.acquireSeconds).filter(isNum);
  const holds = fights.map((f) => f.phases?.holding?.onShare).filter(isNum);
  const flicks = fights.flatMap((f) => f.moves.filter((m) => m.kind === "flick"));
  const onHead = flicks.filter((m) => m.x?.dir === "on" && m.y?.dir === "on").length;
  return {
    clips: reports.length,
    fights: fights.length,
    placementGap: gaps.length ? median(gaps) : null,
    placementFights: gaps.length,
    // Fights where the crosshair was already on the head as the enemy appeared.
    onHeadAsAppeared: byPlacement,
    phaseFights: placed.length,
    avgTimeToHead: times.length ? mean(times) : null,
    timeFights: times.length,
    flicks: flicks.length,
    flicksOnHeadCount: onHead,
    flicksOnHead: flicks.length ? onHead / flicks.length : null,
    holdOnShare: holds.length ? mean(holds) : null,
    holdFights: holds.length,
  };
}
