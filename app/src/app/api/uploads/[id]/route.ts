import { cancelUpload } from "@/lib/clips";
import { json, withUser } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-1)!;

/** Cancel an upload in progress. */
export const DELETE = withUser(async (req, user) => {
  await cancelUpload(user, id(req));
  return json({ ok: true });
});
