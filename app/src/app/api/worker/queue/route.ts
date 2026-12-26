import { waitingCount } from "@/lib/jobs";
import { json, withWorker } from "@/lib/http";

/** How many jobs a worker could claim now. The GPU worker's safety check reads it. See docs/WORKER_CONTRACT.md. */
export const GET = withWorker(async () => json({ waiting: await waitingCount() }));
