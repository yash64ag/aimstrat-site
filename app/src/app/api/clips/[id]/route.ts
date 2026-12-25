import { clipStatus, deleteClip } from "@/lib/clips";
import { json, withUser } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-1)!;

/** A clip's status while it waits or is analysed (polled by the clip page). */
export const GET = withUser(async (req, user) => json(await clipStatus(user, id(req))));

/** Delete a clip and everything about it. */
export const DELETE = withUser(async (req, user) => {
  await deleteClip(user, id(req));
  return json({ ok: true });
});
