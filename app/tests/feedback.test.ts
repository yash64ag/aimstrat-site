import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { cleanUp } from "@/lib/clips";
import { getDb } from "@/lib/db";
import { clip, fightReport, result, user } from "@/lib/db/schema";
import { SAMPLE_RESULT } from "@/lib/engine/sample";
import { bankCounts, listBank, reportFight, reportedFights, reviewReport, trainingPoints } from "@/lib/feedback";
import { getPrefs, setPrefs } from "@/lib/preferences";
import type { CurrentUser } from "@/lib/session";

let n = 0;
async function newUser(): Promise<CurrentUser> {
  const db = await getDb();
  const id = `fu${++n}`;
  await db.insert(user).values({ id, name: "Player", email: `f${n}@example.com` });
  return { id, email: `f${n}@example.com`, name: "Player", isAdmin: false };
}

/** A finished clip with the sample result (one fight), created `daysAgo` days ago. */
async function doneClip(u: CurrentUser, daysAgo = 0) {
  const db = await getDb();
  const id = `fc${++n}`;
  await db.insert(clip).values({
    id, userId: u.id, status: "done", originalName: `clip${n}.mp4`, contentType: "video/mp4", sizeBytes: 1000,
    storageKey: `clips/${u.id}/${id}.mp4`, partSize: 8 << 20, durationS: 12,
    createdAt: new Date(Date.now() - daysAgo * 86400_000),
  });
  await db.insert(result).values({ clipId: id, schema: "aimstrat.clip_result/0", engineVersion: "test-1", data: SAMPLE_RESULT });
  return id;
}

const fightId = (SAMPLE_RESULT as { fights: { fight_id: string }[] }).fights[0].fight_id;

describe("misread reports and the feedback bank", () => {
  it("takes a report on the player's own fight, with what really happened", async () => {
    const u = await newUser();
    const other = await newUser();
    const c = await doneClip(u);
    await expect(reportFight(other, c, { fightId, kinds: ["teammate"], description: "" })).rejects.toMatchObject({ status: 404 });
    await expect(reportFight(u, c, { fightId, kinds: [], description: "" })).rejects.toMatchObject({ status: 400 });
    await expect(reportFight(u, c, { fightId, kinds: ["made_up"], description: "" })).rejects.toMatchObject({ status: 400 });
    await expect(reportFight(u, c, { fightId, kinds: ["other"], description: "" })).rejects.toMatchObject({ status: 400 });
    await expect(reportFight(u, c, { fightId: "nope", kinds: ["teammate"], description: "" })).rejects.toMatchObject({ status: 404 });

    const { id } = await reportFight(u, c, { fightId, kinds: ["not_enemy", "not_enemy", "made_up"], description: "  A Sova recon dart.  " });
    const db = await getDb();
    const [row] = await db.select().from(fightReport).where(eq(fightReport.id, id));
    expect(row).toMatchObject({ fightId, fightIndex: 1, kinds: ["not_enemy"], description: "A Sova recon dart.", status: "new", engineVersion: "test-1" });
    expect(row.fight).toMatchObject({ fight_id: fightId });
    expect(await reportedFights(u, [c])).toEqual({ [c]: [{ fightId, fromS: row.fromS }] });
  });

  it("takes a missed fight at a moment of the video, only with a description, and the training opt-in when ticked", async () => {
    const u = await newUser();
    const c = await doneClip(u);
    await expect(reportFight(u, c, { at: 3.2, kinds: [], description: "" })).rejects.toMatchObject({ status: 400 });
    await expect(reportFight(u, c, { at: 99, kinds: [], description: "An enemy on the left" })).rejects.toMatchObject({ status: 400 });
    expect((await getPrefs(u.id)).trainingOptIn).toBe(false);
    await reportFight(u, c, { at: 3.2, kinds: ["ignored"], description: "An enemy peeked on the left", allowTraining: true });
    expect((await getPrefs(u.id)).trainingOptIn).toBe(true);
    const items = (await listBank("new")).filter((i) => i.clipId === c);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ fightIndex: null, fromS: 3.2, toS: 3.2, kinds: ["missed_fight"], trainingAllowed: true });
  });

  it("takes something else wrong at a moment of the video, said in the description", async () => {
    const u = await newUser();
    const c = await doneClip(u);
    await expect(reportFight(u, c, { at: 2.5, kinds: ["moment_other"], description: "" })).rejects.toMatchObject({ status: 400 });
    await reportFight(u, c, { at: 2.5, kinds: ["moment_other"], description: "The fight ends before the enemy died." });
    const items = (await listBank("new")).filter((i) => i.clipId === c);
    expect(items[0]).toMatchObject({ fightIndex: null, fromS: 2.5, kinds: ["moment_other"] });
  });

  it("refuses a report on a clip that has no analysis yet", async () => {
    const u = await newUser();
    const c = await doneClip(u);
    const db = await getDb();
    await db.update(clip).set({ status: "analysing" }).where(eq(clip.id, c));
    await expect(reportFight(u, c, { fightId, kinds: ["teammate"], description: "" })).rejects.toMatchObject({ status: 409 });
  });

  it("hands only approved reports from players who allow training to the engine, while they allow it", async () => {
    const yes = await newUser();
    const no = await newUser();
    await setPrefs(yes.id, { trainingOptIn: true });
    const a = await doneClip(yes);
    const b = await doneClip(no);
    const ra = await reportFight(yes, a, { fightId, kinds: ["head_off"], description: "Head was higher" });
    const rb = await reportFight(no, b, { fightId, kinds: ["head_off"], description: "Head was higher" });
    const before = await bankCounts();
    await reviewReport(ra.id, "approved");
    await reviewReport(rb.id, "approved");
    expect((await bankCounts()).approved).toBe(before.approved + 2);
    let points = await trainingPoints();
    expect(points.map((p) => p.report_id)).toContain(ra.id);
    expect(points.map((p) => p.report_id)).not.toContain(rb.id);
    const p = points.find((x) => x.report_id === ra.id)!;
    expect(p).toMatchObject({ clip_id: a, fight_id: fightId, kinds: ["head_off"], description: "Head was higher", engine_version: "test-1" });
    expect(p.video_url).toContain(a);
    // Turning training use off takes the player's reports out straight away.
    await setPrefs(yes.id, { trainingOptIn: false });
    points = await trainingPoints();
    expect(points.map((x) => x.report_id)).not.toContain(ra.id);
    await expect(reviewReport("missing", "approved")).rejects.toMatchObject({ status: 404 });
  });

  it("keeps an old video while its report waits or is approved and the player allows training, not after", async () => {
    const u = await newUser();
    await setPrefs(u.id, { trainingOptIn: true });
    const kept = await doneClip(u, 40);
    const gone = await doneClip(u, 40);
    const { id } = await reportFight(u, kept, { fightId, kinds: ["teammate"], description: "My teammate Sage" });
    const db = await getDb();
    const deletedAt = async (c: string) => (await db.select().from(clip).where(eq(clip.id, c)))[0].videoDeletedAt;
    await cleanUp();
    expect(await deletedAt(kept)).toBeNull();
    expect(await deletedAt(gone)).not.toBeNull();
    await reviewReport(id, "rejected");
    await cleanUp();
    expect(await deletedAt(kept)).not.toBeNull();
  });
});
