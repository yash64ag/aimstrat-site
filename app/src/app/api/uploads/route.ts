import { startUpload } from "@/lib/clips";
import { body, json, withUser } from "@/lib/http";
import { warmForUpload } from "@/lib/jobs";

/**
 * Start an upload: checks the file's name, size and the monthly limit, opens a multipart upload.
 * `reportId` (optional): the report the upload page is filling; without it, a new report starts.
 */
export const POST = withUser(async (req, user) => {
  const b = await body<{ name?: unknown; size?: unknown; reportId?: unknown }>(req);
  const name = typeof b.name === "string" ? b.name : "";
  const size = typeof b.size === "number" ? b.size : -1;
  const reportId = typeof b.reportId === "string" ? b.reportId : null;
  const started = await startUpload(user, { name, size, reportId });
  // A GPU takes a few seconds to start: start one now, while the clip uploads.
  void warmForUpload();
  return json(started, 201);
});
