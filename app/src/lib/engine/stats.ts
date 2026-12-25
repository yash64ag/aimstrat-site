import type { ClipReport } from "./model";

/** Headline numbers across clips: fights read, average time to the head, share of flicks landing on it. */
export function headlineStats(reports: ClipReport[]) {
  const fights = reports.flatMap((r) => r.fights);
  const times = fights.map((f) => f.phases?.acquireSeconds).filter((v): v is number => v != null);
  const flicks = fights.flatMap((f) => f.moves.filter((m) => m.kind === "flick"));
  const onHead = flicks.filter((m) => m.x?.dir === "on" && m.y?.dir === "on").length;
  return {
    clips: reports.length,
    fights: fights.length,
    avgTimeToHead: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    flicksOnHead: flicks.length ? onHead / flicks.length : null,
  };
}
