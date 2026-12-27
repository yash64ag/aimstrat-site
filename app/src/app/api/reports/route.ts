import { json, withUser } from "@/lib/http";
import { createReport } from "@/lib/reports";

/** Start a report: the upload page puts every clip added on it into this one. */
export const POST = withUser(async (_req, user) => json(await createReport(user), 201));
