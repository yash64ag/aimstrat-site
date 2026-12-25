import { cleanUp } from "@/lib/clips";
import { cronAllowed, json, problem } from "@/lib/http";
import { cleanupRan } from "@/lib/monitor";

/** Daily privacy clean-up (Vercel Cron sends Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return problem("Not allowed.", 401);
  const result = await cleanUp();
  cleanupRan();
  return json(result);
}
