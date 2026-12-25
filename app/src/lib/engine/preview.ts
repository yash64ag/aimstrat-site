import { parseClipResult } from "./parse";
import { SAMPLE_RESULT } from "./sample";
import type { ClipReport } from "./model";

/*
 * Example data for the pages shown to someone not signed in (My aim, Upload), so the layout can be
 * seen before there are real clips. Always shown under a "Preview" banner, never as anyone's results.
 * Each example clip is the sample fight with a different issue ranking, improving over time.
 */
const ROWS: [string, number, number, number][][] = [
  // [code, fights judged, fights with the issue, mean degree]
  [["C3y", 9, 6, 2.2], ["C3x", 9, 4, 1.5], ["C4", 9, 3, 1.3], ["A1", 9, 3, 1.7]],
  [["C3y", 11, 6, 2.0], ["C3x", 11, 4, 1.4], ["C4", 11, 3, 1.2], ["A1", 11, 2, 1.5]],
  [["C3y", 8, 4, 1.9], ["C3x", 8, 3, 1.3], ["C4", 8, 2, 1.1], ["A1", 8, 2, 1.4]],
  [["C3y", 12, 5, 1.7], ["C3x", 12, 3, 1.2], ["C4", 12, 2, 1.0], ["A1", 12, 1, 1.2]],
  [["C3y", 10, 3, 1.6], ["C3x", 10, 2, 1.1], ["C4", 10, 1, 1.0], ["A1", 10, 1, 1.0]],
];

export function previewReports(): { clipId: string; name: string; when: Date; report: ClipReport }[] {
  const base = SAMPLE_RESULT as Record<string, unknown>;
  const day = 86400_000;
  return ROWS.map((rows, i) => ({
    clipId: `example-${i + 1}`,
    name: `Example clip ${i + 1}`,
    when: new Date(Date.UTC(2026, 10, 1) + i * 5 * day),
    report: parseClipResult({
      ...base,
      issues: rows.map(([code, applies, withIssue, mean]) => ({ code, applies, with_issue: withIssue, mean_degree: mean })),
    }),
  }));
}
