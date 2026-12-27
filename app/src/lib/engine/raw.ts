import { z } from "zod";

/*
 * The engine's output, as it arrives from the worker. This file and parse.ts are the only places
 * that know its shape: the rest of the app uses the model in model.ts. The engine's output is
 * still changing, so the schemas are lenient (unknown keys kept, most fields optional) and a
 * change on the engine side should only need edits here.
 *
 * Today's shape: fixtures/sample_fight.json (one fight, from the engine repository's
 * docs/sample_fight.json). The envelope around it (RawClipResult) is the web side's proposal,
 * written down for the engine in docs/WORKER_CONTRACT.md.
 */

const num = z.number().finite();

export const RawMove = z
  .object({
    kind: z.string(), // flick | adjust | track | moving (others are shown as they come)
    start_s: num,
    end_s: num,
    travel_deg: num.optional(),
    landing_x: z.string().nullish(), // "on" | "left:1" | "right:2" ...
    landing_y: z.string().nullish(), // "on" | "high:1" | "low:3" ...
    landing_off_heads: z.object({ x: num.nullish(), y: num.nullish() }).partial().nullish(),
  })
  .passthrough();

export const RawHolding = z
  .object({
    s: num,
    on_share: num,
    lost: num,
    corrections: num,
    typical_gap: num.nullish(),
    tracking_s: num,
  })
  .partial()
  .passthrough();

export const RawPhases = z
  .object({
    placement_gap: num.nullish(),
    acquire_s: num.nullish(),
    acquire_i: num.nullish(),
    moves_to_head: num.nullish(),
    first_landing: num.nullish(),
    by_placement: z.boolean().nullish(),
    early: z.boolean().nullish(),
    holding: RawHolding.nullish(),
  })
  .partial()
  .passthrough();

export const RawGraph = z
  .object({
    t_s: z.array(num),
    gap_heads: z.array(num.nullable()),
    crosshair_speed_deg_s: z.array(num.nullable()).optional(),
  })
  .passthrough();

export const RawFight = z
  .object({
    clip: z.string().optional(),
    fight_id: z.string(),
    enemy_seen_from_s: num,
    to_s: num,
    outcome: z.string().optional(), // killed | out_of_view | ...
    kill_at_s: num.nullish(),
    head_width_deg: num.nullish(),
    moves: z.array(RawMove).default([]),
    phases: RawPhases.nullish(),
    text_for_the_player: z.array(z.string()).default([]),
    graph: RawGraph.nullish(),
  })
  .passthrough();

/** One row of the engine's issue ranking (aim.py summarise()). */
export const RawIssue = z
  .object({
    code: z.string(),
    name: z.string().optional(),
    applies: num, // fights the issue could be judged in
    with_issue: num, // fights that had it
    share: num.optional(),
    mean_degree: num, // 1 slightly, 2 clearly, 3 badly (average over the fights that had it)
    weight: num.optional(),
    score: num.optional(),
  })
  .passthrough();

export const CLIP_RESULT_SCHEMA = "aimstrat.clip_result/0";

export const RawClipResult = z
  .object({
    schema: z.string().default(CLIP_RESULT_SCHEMA),
    engine_version: z.string().default("unknown"),
    stub: z.boolean().optional(),
    on_head_heads: num.optional(), // the engine's "on the head" distance, in head widths
    clip: z
      .object({ duration_s: num, fps: num, width: num, height: num })
      .partial()
      .passthrough()
      .optional(),
    fights: z.array(RawFight),
    issues: z.array(RawIssue).optional(),
    // "own" (the player's own view) or "spectating" (the whole clip is a spectated player's view).
    view: z.string().optional(),
  })
  .passthrough();

export type RawMove = z.infer<typeof RawMove>;
export type RawFight = z.infer<typeof RawFight>;
export type RawIssue = z.infer<typeof RawIssue>;
export type RawClipResult = z.infer<typeof RawClipResult>;

/**
 * Accepts the envelope, a bare fight (like sample_fight.json) or a list of fights, and returns
 * the envelope. Throws a readable error when it is none of these.
 */
export function readRawClipResult(json: unknown): RawClipResult {
  if (Array.isArray(json)) return RawClipResult.parse({ fights: json });
  if (json && typeof json === "object" && "fight_id" in json) return RawClipResult.parse({ fights: [json] });
  return RawClipResult.parse(json);
}
