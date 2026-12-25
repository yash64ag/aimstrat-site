import { startUpload } from "@/lib/clips";
import { body, json, withUser } from "@/lib/http";

/** Start an upload: checks the file's name, size and the monthly limit, opens a multipart upload. */
export const POST = withUser(async (req, user) => {
  const b = await body<{ name?: unknown; size?: unknown }>(req);
  const name = typeof b.name === "string" ? b.name : "";
  const size = typeof b.size === "number" ? b.size : -1;
  return json(await startUpload(user, { name, size }), 201);
});
