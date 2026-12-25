import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { clip } from "@/lib/db/schema";
import { config } from "@/lib/config";
import { claim } from "@/lib/jobs";
import { body, json, withWorker } from "@/lib/http";
import { getStorage } from "@/lib/storage";
import { CLIP_RESULT_SCHEMA } from "@/lib/engine/raw";

/** The worker asks for the next job. 204: nothing to do. See docs/WORKER_CONTRACT.md. */
export const POST = withWorker(async (req) => {
  const b = await body<{ worker_id?: unknown }>(req);
  const workerId = typeof b.worker_id === "string" && b.worker_id ? b.worker_id.slice(0, 100) : "worker";
  const j = await claim(workerId);
  if (!j) return new Response(null, { status: 204 });
  const db = await getDb();
  const [c] = await db.select().from(clip).where(eq(clip.id, j.clipId));
  return json({
    job_id: j.jobId,
    clip_id: j.clipId,
    attempt: j.attempt,
    lease_seconds: config.JOB_LEASE_SECONDS,
    result_schema: CLIP_RESULT_SCHEMA,
    video_url: await getStorage().signGet(j.storageKey, 60 * 60 * 2),
    video: {
      content_type: c.contentType,
      size_bytes: c.sizeBytes,
      duration_s: c.durationS,
      width: c.width,
      height: c.height,
      fps: c.fps,
      codec: c.codec,
    },
  });
});
