import { reportFight } from "@/lib/feedback";
import { body, json, withUser } from "@/lib/http";

const clipId = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/**
 * Report a misread: `{fightId, kinds, description, allowTraining?}` for a fight the engine read, or
 * `{at, description, kinds?}` for a moment of the video: a fight it missed (the default) or, with
 * `kinds: ["moment_other"]`, something else wrong there. Goes to the owner's review bank.
 */
export const POST = withUser(async (req, user) => {
  const b = await body<{ fightId?: unknown; at?: unknown; kinds?: unknown; description?: unknown; allowTraining?: unknown }>(req);
  const created = await reportFight(user, clipId(req), {
    fightId: typeof b.fightId === "string" ? b.fightId : null,
    at: typeof b.at === "number" ? b.at : null,
    kinds: Array.isArray(b.kinds) ? b.kinds.filter((k): k is string => typeof k === "string") : [],
    description: typeof b.description === "string" ? b.description : "",
    allowTraining: b.allowTraining === true,
  });
  return json(created, 201);
});
