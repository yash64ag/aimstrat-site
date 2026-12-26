import { startUpload } from "@/lib/clips";
import { body, json, withUser } from "@/lib/http";
import { wakeWorker } from "@/lib/jobs";

/** Start an upload: checks the file's name, size and the monthly limit, opens a multipart upload. */
export const POST = withUser(async (req, user) => {
  const b = await body<{ name?: unknown; size?: unknown }>(req);
  const name = typeof b.name === "string" ? b.name : "";
  const size = typeof b.size === "number" ? b.size : -1;
  const started = await startUpload(user, { name, size });
  // A GPU takes a minute or two to start: start one now, while the clip uploads.
  void wakeWorker({ warm: true });
  return json(started, 201);
});
