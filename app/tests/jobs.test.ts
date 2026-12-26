import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { clip, job, result, user } from "@/lib/db/schema";
import { claim, complete, enqueue, fail, heartbeat, waitingCount } from "@/lib/jobs";
import { SAMPLE_RESULT } from "@/lib/engine/sample";

vi.spyOn(console, "log").mockImplementation(() => undefined);

let n = 0;
async function newClip() {
  const db = await getDb();
  const id = `u${++n}`;
  await db.insert(user).values({ id, name: "Player", email: `p${n}@example.com` });
  const clipId = `c${n}`;
  await db.insert(clip).values({
    id: clipId, userId: id, status: "uploading", originalName: "clip.mp4", contentType: "video/mp4",
    sizeBytes: 1000, storageKey: `clips/${id}/${clipId}.mp4`, partSize: 8 << 20,
  });
  return clipId;
}

async function clipStatus(id: string) {
  const db = await getDb();
  return (await db.select().from(clip).where(eq(clip.id, id)))[0].status;
}

describe("the analysis queue", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.delete(job);
  });

  it("gives each job to one worker, and stores a valid result", async () => {
    const c = await newClip();
    const jobId = await enqueue(c);
    expect(await clipStatus(c)).toBe("queued");

    const [a, b] = await Promise.all([claim("A"), claim("B")]);
    const got = [a, b].filter(Boolean);
    expect(got).toHaveLength(1);
    expect(got[0]!.jobId).toBe(jobId);
    const winner = a ? "A" : "B";
    expect(await clipStatus(c)).toBe("analysing");

    expect((await heartbeat(jobId, winner === "A" ? "B" : "A", 0.5)).ok).toBe(false);
    expect((await heartbeat(jobId, winner, 0.5, "finding heads")).ok).toBe(true);

    const bad = await complete(jobId, winner, { fights: "nope" });
    expect(bad).toMatchObject({ ok: false, error: "invalid_result" });

    expect((await complete(jobId, winner, SAMPLE_RESULT)).ok).toBe(true);
    expect(await clipStatus(c)).toBe("done");
    const db = await getDb();
    const [r] = await db.select().from(result).where(eq(result.clipId, c));
    expect(r.engineVersion).toBe("stub-0");
  });

  it("retries a retryable failure later, and fails for good at the last try", async () => {
    const c = await newClip();
    const jobId = await enqueue(c);
    await claim("A");
    expect(await fail(jobId, "A", "GPU out of memory", true)).toMatchObject({ ok: true, retried: true });
    expect(await claim("A")).toBeNull(); // waiting out the pause
    const db = await getDb();
    await db.update(job).set({ runAfter: sql`now() - interval '1 second'` }).where(eq(job.id, jobId));
    const again = await claim("A");
    expect(again?.attempt).toBe(2);
    expect(await fail(jobId, "A", "This clip isn't a first-person view.", false)).toMatchObject({ retried: false });
    expect(await clipStatus(c)).toBe("failed");
  });

  it("takes a job back from a worker that stopped answering", async () => {
    const c = await newClip();
    const jobId = await enqueue(c);
    await claim("A");
    const db = await getDb();
    await db.update(job).set({ leaseUntil: sql`now() - interval '1 second'` }).where(eq(job.id, jobId));
    const taken = await claim("B");
    expect(taken?.jobId).toBe(jobId);
    expect((await heartbeat(jobId, "A")).ok).toBe(false);
    // and after the last allowed try, the job fails instead of looping
    await db.update(job).set({ leaseUntil: sql`now() - interval '1 second'`, attempts: 3 }).where(eq(job.id, jobId));
    expect(await claim("C")).toBeNull();
    expect(await clipStatus(c)).toBe("failed");
  });

  it("counts what a worker could claim, the way claim() sees it", async () => {
    const before = await waitingCount();
    const a = await enqueue(await newClip());
    await enqueue(await newClip());
    expect(await waitingCount()).toBe(before + 2);
    await claim("A"); // running on a live lease: not waiting
    expect(await waitingCount()).toBe(before + 1);
    const db = await getDb();
    await db.update(job).set({ leaseUntil: sql`now() - interval '1 second'` }).where(eq(job.id, a)); // its worker went quiet
    expect(await waitingCount()).toBe(before + 2);
  });
});
