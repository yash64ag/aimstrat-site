import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { clip, clipBatch, job, user } from "@/lib/db/schema";
import { claim, complete, enqueue, fail, workersWanted } from "@/lib/jobs";
import { createReport, listReports, reportForUpload, reportStatus } from "@/lib/reports";
import { SAMPLE_RESULT } from "@/lib/engine/sample";
import type { CurrentUser } from "@/lib/session";

const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
const emails = () => log.mock.calls.map((c) => String(c[0])).filter((l) => l.includes("[email]"));

let n = 0;
async function newUser(): Promise<CurrentUser> {
  const db = await getDb();
  const id = `ru${++n}`;
  await db.insert(user).values({ id, name: "Player", email: `r${n}@example.com` });
  return { id, email: `r${n}@example.com`, name: "Player", isAdmin: false };
}

async function addClip(u: CurrentUser, batchId: string | null, status: "uploading" | "queued" = "uploading") {
  const db = await getDb();
  const id = `rc${++n}`;
  await db.insert(clip).values({
    id, userId: u.id, batchId, status, originalName: `clip${n}.mp4`, contentType: "video/mp4",
    sizeBytes: 1000, storageKey: `clips/${u.id}/${id}.mp4`, partSize: 8 << 20,
  });
  return id;
}

/** Queues a clip, has worker W claim it, and returns the job id. */
async function run(clipId: string, w = "W") {
  const jobId = await enqueue(clipId);
  const got = await claim(w);
  expect(got?.clipId).toBe(clipId);
  return jobId;
}

describe("reports", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.delete(job);
    log.mockClear();
  });

  it("starts a report when none is given, and only lets the owner add to theirs", async () => {
    const a = await newUser();
    const b = await newUser();
    const id = await reportForUpload(a, null);
    expect(await reportForUpload(a, id)).toBe(id);
    await expect(reportForUpload(b, id)).rejects.toMatchObject({ status: 404 });
  });

  it("refuses a clip past the per-report cap, and a report older than a day", async () => {
    const u = await newUser();
    const { id } = await createReport(u);
    for (let k = 0; k < 20; k++) await addClip(u, id);
    await expect(reportForUpload(u, id)).rejects.toMatchObject({ status: 429 });
    const { id: old } = await createReport(u);
    const db = await getDb();
    await db.update(clipBatch).set({ createdAt: sql`now() - interval '25 hours'` }).where(eq(clipBatch.id, old));
    await expect(reportForUpload(u, old)).rejects.toMatchObject({ status: 409 });
  });

  it("sends one email when every clip in the report is finished, and again for a clip added later", async () => {
    const u = await newUser();
    const { id } = await createReport(u);
    const c1 = await addClip(u, id);
    const c2 = await addClip(u, id);
    const c3 = await addClip(u, id); // still uploading while the others are read

    expect((await complete(await run(c1), "W", SAMPLE_RESULT)).ok).toBe(true);
    expect(await fail(await run(c2), "W", "This clip isn't a first-person view.", false)).toMatchObject({ retried: false });
    expect(emails()).toHaveLength(0); // c3 isn't finished

    expect((await complete(await run(c3), "W", SAMPLE_RESULT)).ok).toBe(true);
    expect(emails()).toHaveLength(1);
    expect(emails()[0]).toContain("Your aim report is ready: 3 clips");

    const status = await reportStatus(u, id);
    expect(status.finished).toBe(true);
    expect(status.clips.map((c) => c.status)).toEqual(["done", "failed", "done"]);
    expect(status.clips[1].reason).toContain("first-person");

    const c4 = await addClip(u, id); // added later on the same page
    expect((await complete(await run(c4), "W", SAMPLE_RESULT)).ok).toBe(true);
    expect(emails()).toHaveLength(2);

    const [listed] = (await listReports(u)).filter((r) => r.id === id);
    expect(listed).toMatchObject({ clips: 4, analysed: 3, pending: 0 });
  });

  it("asks for no more than WORKER_MAX_PARALLEL workers at once", async () => {
    const u = await newUser();
    const { id } = await createReport(u);
    for (let k = 0; k < 5; k++) await enqueue(await addClip(u, id));
    expect(await workersWanted()).toBe(3);
    await claim("A");
    await claim("B");
    expect(await workersWanted()).toBe(1);
    await claim("C");
    expect(await workersWanted()).toBe(0);
  });
});
