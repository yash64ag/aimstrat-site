import { finishUpload } from "@/lib/clips";
import { json, withUser } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/** All parts sent: join them, check the video, queue it (or refuse it with the reason). */
export const POST = withUser(async (req, user) => json(await finishUpload(user, id(req))));
