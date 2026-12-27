import type { Degree, Landing, MoveKind } from "./model";

/*
 * How the product words the engine's readings. The owner's rules, kept in every sentence here:
 * - no sensitivity advice, ever;
 * - shots are not part of the diagnosis (headshot advice is about the crosshair, not the shots);
 * - "Moving" is never judged;
 * - nothing generic: every line describes what the clip showed.
 */

export const DEGREE_WORD: Record<Degree, string> = { 0: "on the head", 1: "slightly", 2: "clearly", 3: "badly" };

export function degreeWord(d: number): string {
  if (d <= 0) return DEGREE_WORD[0];
  return DEGREE_WORD[Math.min(3, Math.max(1, Math.round(d))) as Degree];
}

export const MOVE_INFO: Record<MoveKind, { label: string; short: string; colour: string; about: string }> = {
  // Same hues as the owner's phase page, so the graph reads the same in both places; the exact
  // steps per light/dark mode are CSS variables in globals.css.
  flick: { label: "Flick", short: "Flick", colour: "var(--move-flick)", about: "the first, longer move to an enemy" },
  adjust: { label: "Micro adjustment", short: "MA", colour: "var(--move-adjust)", about: "a shorter correction toward the head" },
  track: { label: "Tracking", short: "Track", colour: "var(--move-track)", about: "following a moving head without stopping" },
  moving: { label: "Moving", short: "Moving", colour: "var(--move-moving)", about: "movement that is not aim; never judged" },
  other: { label: "Other", short: "Other", colour: "var(--move-moving)", about: "a move the engine named differently" },
};

const DIR_WORD: Record<Landing["dir"], string> = {
  on: "on the head",
  left: "too far left",
  right: "too far right",
  high: "too high",
  low: "too low",
  unknown: "off the head",
};

/** "1.1 head widths too far left (slightly)" or "on the head". */
export function landingPhrase(l: Landing | null): string {
  if (!l) return "not measured";
  if (l.dir === "on") return "on the head";
  const amount = l.offHeads != null ? `${l.offHeads.toFixed(1)} head widths ` : "";
  return `${amount}${DIR_WORD[l.dir]} (${DEGREE_WORD[l.degree]})`;
}

/**
 * The engine's issue codes (aim.py NAMES), in player words. `what` describes what was measured;
 * it is not advice. Practice advice comes from the engine's advice layer once it exists.
 */
export type Phase = "Placement" | "Acquisition" | "Holding";

/** The three phases of a fight, in order, with their colour on the analysis screens (globals.css). */
export const PHASE_INFO: Record<Phase, { n: number; colour: string; about: string }> = {
  Placement: { n: 1, colour: "var(--phase-placement)", about: "where your crosshair was as they appeared" },
  Acquisition: { n: 2, colour: "var(--phase-acquisition)", about: "getting your crosshair onto the head" },
  Holding: { n: 3, colour: "var(--phase-holding)", about: "staying on the head once you got there" },
};

export const ISSUE_INFO: Record<string, { title: string; what: string; phase: Phase; weight: number }> = {
  A1: {
    title: "Crosshair at the wrong height",
    what: "Before the enemy appeared, your crosshair was held above or below their head height.",
    phase: "Placement",
    weight: 1,
  },
  A2: {
    title: "Crosshair away from where they appeared",
    what: "Enemies appeared far from where your crosshair was pointing, so every fight started with a long move.",
    phase: "Placement",
    weight: 0.3,
  },
  C1: {
    title: "Slow flicks",
    what: "Your flicks took longer to reach the enemy than a quick flick does.",
    phase: "Acquisition",
    weight: 1,
  },
  C2x: {
    title: "Flicks past the head, sideways",
    what: "Your flicks went past the head to the left or right before settling.",
    phase: "Acquisition",
    weight: 1,
  },
  C3x: {
    title: "Flicks short of the head, sideways",
    what: "Your flicks stopped before reaching the head, to the left or right of it.",
    phase: "Acquisition",
    weight: 1,
  },
  C2y: {
    title: "Flicks past the head, up or down",
    what: "Your flicks went past head height before settling.",
    phase: "Acquisition",
    weight: 1,
  },
  C3y: {
    title: "Flicks short of the head, up or down",
    what: "Your flicks stopped above or below the head instead of at head height.",
    phase: "Acquisition",
    weight: 1,
  },
  C4: {
    title: "Many corrections after the flick",
    what: "After the flick it took several small corrections to get onto the head.",
    phase: "Acquisition",
    weight: 1,
  },
  T1: {
    title: "Behind the head while tracking",
    what: "While following a moving enemy, your crosshair trailed behind their head.",
    phase: "Holding",
    weight: 0.3,
  },
};

/** What it looks like when an issue rarely shows up (for "what held up" in a report). */
export const STRENGTH_TITLE: Record<string, string> = {
  A1: "Crosshair held at head height",
  A2: "Crosshair close to where enemies appeared",
  C1: "Quick flicks",
  C2x: "Flicks that didn't go past the head sideways",
  C3x: "Flicks that didn't stop short sideways",
  C2y: "Flicks that didn't go past head height",
  C3y: "Flicks that reached head height",
  C4: "Few corrections after the flick",
  T1: "Kept up with moving heads",
};

export function outcomeWord(outcome: string, killAt: number | null): string {
  if (outcome === "killed") return killAt != null ? `Kill at ${killAt.toFixed(2)} s` : "Kill";
  if (outcome === "out_of_view") return "Went out of view";
  return "Fight ended";
}

export function seconds(v: number | null | undefined, digits = 2): string {
  return v == null ? "–" : `${v.toFixed(digits)} s`;
}

export function heads(v: number | null | undefined, digits = 1): string {
  return v == null ? "–" : `${v.toFixed(digits)} head widths`;
}

export function percent(v: number | null | undefined): string {
  return v == null ? "–" : `${Math.round(v * 100)}%`;
}
