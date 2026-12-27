import { readRawClipResult, type RawFight, type RawIssue, type RawMove } from "./raw";
import type { ClipReport, Degree, Fight, Issue, Landing, Move, MoveKind, Phases } from "./model";
import { ISSUE_INFO } from "./words";

/** The engine's "on the head" distance (head widths) when the result does not say. */
export const DEFAULT_ON_HEAD_HEADS = 0.68;

const n = (v: number | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function degreeOf(v: number): Degree {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(3, Math.max(1, Math.round(v))) as Degree;
}

/** "left:1" -> { dir: "left", degree: 1 }; "on" -> { dir: "on", degree: 0 }. */
export function parseLanding(word: string | null | undefined, off: number | null | undefined): Landing | null {
  if (word == null) return null;
  const [dirWord, deg] = word.split(":");
  const known = ["on", "left", "right", "high", "low"] as const;
  const dir = (known as readonly string[]).includes(dirWord) ? (dirWord as Landing["dir"]) : "unknown";
  const degree = dir === "on" ? 0 : degreeOf(Number(deg ?? 1));
  return { dir, degree, offHeads: n(off) };
}

function kindOf(kind: string): MoveKind {
  const k = kind.toLowerCase();
  if (k === "flick" || k === "microflick") return "flick";
  if (k === "adjust" || k === "micro_adjustment" || k === "ma") return "adjust";
  if (k === "track" || k === "tracking") return "track";
  if (k === "moving" || k === "move") return "moving";
  return "other";
}

function toMove(m: RawMove): Move {
  const kind = kindOf(m.kind);
  const judged = kind === "flick" || kind === "adjust";
  return {
    kind,
    rawKind: m.kind,
    start: m.start_s,
    end: m.end_s,
    travelDeg: n(m.travel_deg),
    // "Moving" is never judged: its landing (if any) is not shown.
    x: judged ? parseLanding(m.landing_x, m.landing_off_heads?.x) : null,
    y: judged ? parseLanding(m.landing_y, m.landing_off_heads?.y) : null,
  };
}

function toPhases(p: RawFight["phases"]): Phases | null {
  if (!p) return null;
  const h = p.holding;
  return {
    placementGapHeads: n(p.placement_gap),
    acquireSeconds: n(p.acquire_s),
    movesToHead: n(p.moves_to_head),
    firstLandingHeads: n(p.first_landing),
    byPlacement: Boolean(p.by_placement),
    early: Boolean(p.early),
    holding: h
      ? {
          seconds: n(h.s),
          onShare: n(h.on_share),
          lost: n(h.lost),
          corrections: n(h.corrections),
          typicalGapHeads: n(h.typical_gap),
          trackingSeconds: n(h.tracking_s),
        }
      : null,
  };
}

/** The engine's sentence for a "Moving" stroke (aim.py describe()); engines from 2026-12-26 no longer send it. */
const MOVING_LINE = /^Moving\b[^.]*: not an aim stroke/i;

function toFight(f: RawFight, index: number): Fight {
  const g = f.graph;
  const graph = g
    ? g.t_s.map((t, i) => ({
        t,
        gap: n(g.gap_heads[i] ?? null),
        speed: n(g.crosshair_speed_deg_s?.[i] ?? null),
      }))
    : [];
  const outcome = f.outcome === "killed" ? "killed" : f.outcome === "out_of_view" || f.outcome === "out of view" ? "out_of_view" : "other";
  return {
    id: f.fight_id,
    index,
    from: f.enemy_seen_from_s,
    to: f.to_s,
    outcome,
    rawOutcome: f.outcome ?? null,
    killAt: n(f.kill_at_s),
    headWidthDeg: n(f.head_width_deg),
    // "Moving" (not aim: stepping, setting up, turning elsewhere) is never shown to players (owner,
    // 2026-12-26). The engine still sends it; it is dropped here, with the engine's line about it.
    moves: [...f.moves]
      .sort((a, b) => a.start_s - b.start_s)
      .map(toMove)
      .filter((m) => m.kind !== "moving"),
    phases: toPhases(f.phases),
    sentences: f.text_for_the_player.filter((s) => !MOVING_LINE.test(s)),
    graph,
  };
}

export function toIssue(r: RawIssue): Issue {
  const share = r.share ?? (r.applies > 0 ? r.with_issue / r.applies : 0);
  const weight = r.weight ?? ISSUE_INFO[r.code]?.weight ?? 1;
  return {
    code: r.code,
    name: ISSUE_INFO[r.code]?.title ?? r.name ?? r.code,
    applies: r.applies,
    withIssue: r.with_issue,
    share,
    meanDegree: r.mean_degree,
    weight,
    score: r.score ?? share * r.mean_degree * weight,
  };
}

/** The one entry point: engine JSON in, the app's model out. Throws on output it cannot read. */
export function parseClipResult(json: unknown): ClipReport {
  const raw = readRawClipResult(json);
  const fights = [...raw.fights]
    .sort((a, b) => a.enemy_seen_from_s - b.enemy_seen_from_s)
    .map((f, i) => toFight(f, i + 1));
  const judged = (raw.issues ?? []).map(toIssue).filter((i) => i.applies > 0);
  const issues = judged.filter((i) => i.withIssue > 0).sort((a, b) => b.score - a.score);
  return {
    schema: raw.schema,
    engineVersion: raw.engine_version,
    stub: Boolean(raw.stub),
    onHeadHeads: raw.on_head_heads ?? DEFAULT_ON_HEAD_HEADS,
    fights,
    issues,
    judged,
    hasRanking: raw.issues !== undefined,
    view: raw.view === "spectating" ? "spectating" : "own",
  };
}
