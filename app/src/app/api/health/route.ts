import { connection } from "next/server";
import { cronAllowed, json } from "@/lib/http";
import { health } from "@/lib/monitor";

/**
 * Is the site well? 200 when it is, 503 when not, with which check failed. Read every 10 minutes by the
 * GitHub uptime check (deploy/site/.github/workflows/uptime.yml). Numbers only with the clean-up secret.
 */
export async function GET(req: Request) {
  await connection();
  const h = await health(cronAllowed(req));
  return json(h, h.ok ? 200 : 503);
}
