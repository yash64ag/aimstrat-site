import { fail } from "@/lib/jobs";
import { body, json, problem, withWorker } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/**
 * The worker couldn't analyse the clip. retryable: true puts it back in the queue (with a pause)
 * while tries remain; false fails it and shows the player `error`, which should be plain words.
 */
export const POST = withWorker(async (req) => {
  const b = await body<{ worker_id?: string; error?: string; retryable?: boolean }>(req);
  const r = await fail(id(req), String(b.worker_id ?? "worker"), String(b.error ?? "The analysis failed."), b.retryable === true);
  if (!r.ok) return problem(r.error, r.error === "not_found" ? 404 : 409);
  return json(r);
});
