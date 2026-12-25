/**
 * Runs once when a server starts. In production it refuses to start with development settings
 * (secrets, the embedded database, local file storage, emails printed instead of sent); in
 * development it migrates the embedded database before the first request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isProduction, productionProblems } = await import("@/lib/config");
  if (isProduction) {
    const problems = productionProblems();
    if (problems.length && process.env.ALLOW_DEV_SETTINGS_IN_PRODUCTION !== "1") {
      throw new Error(`AimStrat won't start with development settings:\n- ${problems.join("\n- ")}\nSee docs/DEPLOY.md.`);
    }
    return;
  }
  const { getDb } = await import("@/lib/db");
  await getDb();
}

/** Server errors nobody caught: kept in the owner's error log (see src/lib/monitor.ts and /admin). */
export async function onRequestError(err: unknown, request: { path: string; method: string }) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordError } = await import("@/lib/monitor");
  recordError(`${request.method} ${request.path.split("?")[0]}`, err);
}
