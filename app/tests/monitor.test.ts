import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Monitoring keeps its files in the data folder, so this file uses a real (temporary) one.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aimstrat-monitor-"));
vi.stubEnv("LOCAL_DATA_DIR", dir);
vi.spyOn(console, "error").mockImplementation(() => undefined);
vi.spyOn(console, "log").mockImplementation(() => undefined);

type Monitor = typeof import("@/lib/monitor");
let m: Monitor;
beforeAll(async () => {
  m = await import("@/lib/monitor");
});

describe("monitoring", () => {
  it("keeps server errors, newest first, and caps the log", () => {
    m.recordError("GET /a", new Error("first"));
    m.recordError("POST /b", "second");
    const errors = m.recentErrors();
    expect(errors.map((e) => e.where)).toEqual(["POST /b", "GET /a"]);
    expect(errors[1].message).toMatch(/^Error: first/);

    for (let i = 0; i < 3000; i++) m.recordError("loop", new Error("x".repeat(300)));
    const files = ["errors.jsonl", "errors.old.jsonl"].map((f) => fs.statSync(path.join(dir, "monitor", f)).size);
    expect(Math.max(...files)).toBeLessThan(600 * 1024);
    expect(m.recentErrors(5)).toHaveLength(5);
  });

  it("answers healthy, waits for the first clean-up, then records it", async () => {
    const before = await m.health(true);
    expect(before.checks.database).toBe("ok");
    expect(before.checks.cleanup).toBe("waiting");
    expect(before.ok).toBe(before.checks.disk !== "low");
    expect(before.details?.jobsWaiting).toBe(0);

    m.cleanupRan();
    const after = await m.health(false);
    expect(after.checks.cleanup).toBe("ok");
    expect(after.details).toBeUndefined();
  });

  it("calls the clean-up late after two missed days", async () => {
    const old = new Date(Date.now() - 51 * 3600e3).toISOString();
    fs.writeFileSync(path.join(dir, "monitor", "cleanup.json"), JSON.stringify({ lastRun: old }));
    const h = await m.health(false);
    expect(h.checks.cleanup).toBe("late");
    expect(h.ok).toBe(false);
  });
});
