import { finishUpload } from "@/lib/clips";
import { body, json, withUser } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/** All parts sent: join them, check the video, queue it (or refuse it with the reason). */
export const POST = withUser(async (req, user) => {
  const b = await body<{ reportId?: unknown }>(req).catch(() => ({}) as { reportId?: unknown });
  return json(await finishUpload(user, id(req), typeof b.reportId === "string" ? b.reportId : null));
});
