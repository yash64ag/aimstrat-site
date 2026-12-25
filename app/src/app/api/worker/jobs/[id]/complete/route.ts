import { complete } from "@/lib/jobs";
import { body, json, withWorker } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/** The engine's result for the clip. 422 when the results page couldn't read it. */
export const POST = withWorker(async (req) => {
  const b = await body<{ worker_id?: string; result?: unknown }>(req);
  const r = await complete(id(req), String(b.worker_id ?? "worker"), b.result);
  if (!r.ok) {
    const status = r.error === "not_found" ? 404 : r.error === "invalid_result" ? 422 : 409;
    return json({ error: r.error, detail: "detail" in r ? r.detail : undefined }, status);
  }
  return json({ ok: true });
});
