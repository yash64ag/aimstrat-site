import { heartbeat } from "@/lib/jobs";
import { body, json, problem, withWorker } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/** Still working: renews the lease, records progress (0..1) and the current stage. */
export const POST = withWorker(async (req) => {
  const b = await body<{ worker_id?: string; progress?: number; stage?: string }>(req);
  const r = await heartbeat(id(req), String(b.worker_id ?? "worker"), typeof b.progress === "number" ? b.progress : undefined, typeof b.stage === "string" ? b.stage : undefined);
  if (!r.ok) return problem(r.error, r.error === "not_found" ? 404 : 409);
  return json({ lease_until: r.leaseUntil });
});
