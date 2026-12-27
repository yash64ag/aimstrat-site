import { describe, expect, it } from "vitest";
import sampleFight from "../fixtures/sample_fight.json";
import { parseClipResult, parseLanding } from "@/lib/engine/parse";
import { SAMPLE_RESULT } from "@/lib/engine/sample";
import { combineIssues, issueByClip, strengths } from "@/lib/engine/summary";
import { landingPhrase } from "@/lib/engine/words";

describe("engine output", () => {
  it("reads the sample fight on its own", () => {
    const r = parseClipResult(sampleFight);
    expect(r.fights).toHaveLength(1);
    const f = r.fights[0];
    expect(f.id).toBe("A_007_t4");
    expect(f.outcome).toBe("killed");
    expect(f.killAt).toBeCloseTo(5.3);
    expect(f.moves.map((m) => m.kind)).toEqual(["flick", "adjust"]);
    expect(f.moves[0].x).toEqual({ dir: "left", degree: 1, offHeads: 1.12 });
    expect(f.moves[0].y).toEqual({ dir: "low", degree: 2, offHeads: 2.04 });
    expect(f.graph).toHaveLength(40);
    expect(f.graph[0]).toEqual({ t: 4.617, gap: 32.83, speed: 0 });
    expect(f.phases?.movesToHead).toBe(2);
    expect(f.phases?.holding?.onShare).toBe(1);
    expect(f.sentences.length).toBeGreaterThan(3);
    expect(r.hasRanking).toBe(false);
  });

  it("reads the stub envelope with its ranking", () => {
    const r = parseClipResult(SAMPLE_RESULT);
    expect(r.stub).toBe(true);
    expect(r.issues.map((i) => i.code)).toEqual(["C3y", "C3x"]);
    expect(r.issues[0].name).toBe("Flicks short of the head, up or down");
  });

  it("never shows a Moving move or the engine's line about it", () => {
    const moving = "Moving: not an aim stroke (moving your character, setting up, or turning elsewhere). Not judged.";
    const r = parseClipResult({
      fights: [
        {
          ...sampleFight,
          moves: [{ kind: "moving", start_s: 1, end_s: 2, landing_x: "left:3", landing_y: "low:3" }, ...sampleFight.moves],
          text_for_the_player: [moving, ...sampleFight.text_for_the_player, moving],
        },
      ],
    });
    expect(r.fights[0].moves.map((m) => m.kind)).toEqual(["flick", "adjust"]);
    expect(r.fights[0].sentences).toEqual(sampleFight.text_for_the_player);
  });

  it("keeps unknown fields and rejects output without fights", () => {
    expect(() => parseClipResult({ engine_version: "x" })).toThrow();
    const r = parseClipResult({ fights: [{ ...sampleFight, new_field: 1 }], issues: [] });
    expect(r.fights).toHaveLength(1);
    expect(r.hasRanking).toBe(true);
  });

  it("words landings the way the engine does", () => {
    expect(landingPhrase(parseLanding("left:1", 1.12))).toBe("1.1 head widths too far left (slightly)");
    expect(landingPhrase(parseLanding("low:2", 2.04))).toBe("2.0 head widths too low (clearly)");
    expect(landingPhrase(parseLanding("on", 0.06))).toBe("on the head");
  });

  it("combines rankings across clips", () => {
    const a = parseClipResult(SAMPLE_RESULT);
    const b = parseClipResult({
      ...(SAMPLE_RESULT as Record<string, unknown>),
      issues: [{ code: "C3y", applies: 3, with_issue: 1, mean_degree: 1 }],
    });
    const combined = combineIssues([a, b]);
    const c3y = combined.find((i) => i.code === "C3y")!;
    expect(c3y.applies).toBe(4);
    expect(c3y.withIssue).toBe(2);
    expect(c3y.meanDegree).toBeCloseTo(1.5);
    expect(c3y.score).toBeCloseTo(0.5 * 1.5);
  });

  it("reads whether a clip is the player's own view or a spectated one", () => {
    expect(parseClipResult(SAMPLE_RESULT).view).toBe("own");
    expect(parseClipResult({ ...(SAMPLE_RESULT as Record<string, unknown>), view: "spectating" }).view).toBe("spectating");
    expect(parseClipResult({ ...(SAMPLE_RESULT as Record<string, unknown>), view: "something new" }).view).toBe("own");
  });

  it("finds what held up across a report, and which clips a problem showed up in", () => {
    const clipA = parseClipResult({
      ...(SAMPLE_RESULT as Record<string, unknown>),
      issues: [
        { code: "C1", applies: 2, with_issue: 0, mean_degree: 0 },
        { code: "A1", applies: 2, with_issue: 2, mean_degree: 2 },
      ],
    });
    const clipB = parseClipResult({
      ...(SAMPLE_RESULT as Record<string, unknown>),
      issues: [
        { code: "C1", applies: 3, with_issue: 1, mean_degree: 1 },
        { code: "A1", applies: 1, with_issue: 0, mean_degree: 0 },
        { code: "C4", applies: 2, with_issue: 0, mean_degree: 0 },
      ],
    });
    // C1: 1 of 5 fights (20%), held up. C4: 0 of 2, too few fights to say. A1: 2 of 3, a problem.
    expect(strengths([clipA, clipB]).map((i) => i.code)).toEqual(["C1"]);
    const where = issueByClip(
      [
        { clipId: "a", name: "a.mp4", report: clipA },
        { clipId: "b", name: "b.mp4", report: clipB },
      ],
      "A1",
    );
    expect(where).toEqual([{ clipId: "a", name: "a.mp4", withIssue: 2, applies: 2 }]);
  });
});
