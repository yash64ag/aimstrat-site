import { json, withUser } from "@/lib/http";
import { reportStatus } from "@/lib/reports";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-1)!;

/** Each clip's state in a report (polled by the upload page and the report page while clips are read). */
export const GET = withUser(async (req, user) => json(await reportStatus(user, id(req))));
