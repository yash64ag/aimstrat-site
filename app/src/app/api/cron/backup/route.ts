import { runBackup } from "@/lib/backup";
import { cronAllowed, json, problem } from "@/lib/http";
import { backupRan, recordError } from "@/lib/monitor";

/** Nightly database copy (aimstrat-backup.timer sends Authorization: Bearer CRON_SECRET). */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return problem("Not allowed.", 401);
  try {
    const result = await runBackup();
    if (result.ok) backupRan(result);
    return json(result);
  } catch (err) {
    recordError("backup", err);
    return problem("The backup failed. Details are on /admin.", 500);
  }
}
