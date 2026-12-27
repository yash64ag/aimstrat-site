import { trainingPoints } from "@/lib/feedback";
import { json, withWorker } from "@/lib/http";

/** Approved misread reports the engine's training may use (docs/FEEDBACK_BANK.md). */
export const GET = withWorker(async () => json({ points: await trainingPoints() }));
