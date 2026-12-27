import { trainingPoints } from "@/lib/feedback";
import { problem } from "@/lib/http";
import { userFromRequest } from "@/lib/session";

/** The owner's download of the approved training points (the same list the worker reads). */
export async function GET(req: Request) {
  const me = await userFromRequest(req);
  if (!me?.isAdmin) return problem("Owner only.", 403);
  const points = await trainingPoints();
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ points }, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="aimstrat-training-points-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
