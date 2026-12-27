import { waitingCount, workersWanted } from "@/lib/jobs";
import { json, withWorker } from "@/lib/http";

/**
 * The GPU worker's safety check (see docs/WORKER_CONTRACT.md). `waiting`: how many more workers to
 * start now (the jobs waiting, capped so no more than WORKER_MAX_PARALLEL run at once); `queued`:
 * every job a worker could claim now.
 */
export const GET = withWorker(async () => {
  const [waiting, queued] = await Promise.all([workersWanted(), waitingCount()]);
  return json({ waiting, queued });
});
