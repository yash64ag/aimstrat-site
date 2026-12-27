/*
 * What the app shows, independent of the engine's JSON (raw.ts). Times are seconds in the clip;
 * distances to the head are in head widths.
 */

export type Degree = 0 | 1 | 2 | 3; // 0 on the head, 1 slightly, 2 clearly, 3 badly

export type MoveKind = "flick" | "adjust" | "track" | "moving" | "other";

export type Landing = {
  /** "on", or the direction the crosshair was off the head: left/right (x), high/low (y). */
  dir: "on" | "left" | "right" | "high" | "low" | "unknown";
  degree: Degree;
  /** How far off, in head widths, when known. */
  offHeads: number | null;
};

export type Move = {
  kind: MoveKind;
  rawKind: string;
  start: number;
  end: number;
  travelDeg: number | null;
  x: Landing | null;
  y: Landing | null;
};

export type Holding = {
  seconds: number | null;
  onShare: number | null;
  lost: number | null;
  corrections: number | null;
  typicalGapHeads: number | null;
  trackingSeconds: number | null;
};

export type Phases = {
  /** Gap to the head as the enemy appeared, in head widths. */
  placementGapHeads: number | null;
  /** Time from the enemy appearing to the crosshair reaching the head. */
  acquireSeconds: number | null;
  movesToHead: number | null;
  firstLandingHeads: number | null;
  /** The crosshair was already on the head when they appeared. */
  byPlacement: boolean;
  /** An aim move was already under way when they appeared. */
  early: boolean;
  holding: Holding | null;
};

export type GraphPoint = { t: number; gap: number | null; speed: number | null };

export type Fight = {
  id: string;
  index: number; // 1-based, in clip order
  from: number;
  to: number;
  outcome: "killed" | "out_of_view" | "other";
  rawOutcome: string | null;
  killAt: number | null;
  headWidthDeg: number | null;
  moves: Move[];
  phases: Phases | null;
  sentences: string[];
  graph: GraphPoint[];
};

export type Issue = {
  code: string;
  name: string;
  applies: number;
  withIssue: number;
  share: number;
  meanDegree: number;
  weight: number;
  score: number;
};

export type ClipReport = {
  schema: string;
  engineVersion: string;
  stub: boolean;
  onHeadHeads: number;
  fights: Fight[];
  /** Ranked, most important first; only issues seen at least once. Empty when the engine sent none. */
  issues: Issue[];
  /** Every issue the engine could judge in this clip, including those it didn't find (for progress). */
  judged: Issue[];
  /** Whether the engine sent a ranking at all (an empty ranking means "nothing found"). */
  hasRanking: boolean;
  /** "spectating": the whole clip is someone else's view the player watched, not their own aim. */
  view: "own" | "spectating";
};
