/**
 * The steps a clip goes through, in the words the worker reports as `stage` (docs/WORKER_CONTRACT.md).
 * The waiting screen lists them; a stage the list doesn't know is shown on its own.
 */
export const ANALYSIS_STAGES = [
  "reading the video",
  "finding enemies",
  "finding heads",
  "reading the crosshair",
  "reading the fights",
] as const;
