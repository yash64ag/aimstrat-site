import "server-only";
import { z } from "zod";

/**
 * Every setting the app reads from the environment, in one place.
 * Defaults are for local development: no accounts with outside services are needed to run
 * the whole flow on one machine (embedded database, files on disk, emails printed to the console).
 * Production refuses to start with the development secrets (see `assertProductionSafe`).
 */

const bool = z
  .enum(["true", "false", "1", "0", "yes", "no"])
  .transform((v) => v === "true" || v === "1" || v === "yes");

const list = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

const DEV_SECRET = "dev-only-secret-change-me-dev-only-secret-change-me";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),

  // Database: a Postgres connection string; empty means the embedded database (PGlite) in
  // LOCAL_DATA_DIR. In production the embedded one is used only when EMBEDDED_DATABASE is true
  // (one app process on one server, as on the owner's own server: docs/SERVER.md).
  DATABASE_URL: z.string().default(""),
  LOCAL_DATA_DIR: z.string().default(".data"),
  EMBEDDED_DATABASE: bool.default(false),

  BETTER_AUTH_SECRET: z.string().min(32).default(DEV_SECRET),

  // Who may get in. "closed": only ALLOWED_EMAILS can sign in (nobody can sign up).
  // "open": anyone can sign up and upload, up to MONTHLY_CLIP_LIMIT clips a month.
  ACCESS_MODE: z.enum(["closed", "open"]).default("closed"),
  ALLOWED_EMAILS: list,
  ADMIN_EMAILS: list,
  MONTHLY_CLIP_LIMIT: z.coerce.number().int().positive().default(5),

  // Optional "Sign in with Discord".
  DISCORD_CLIENT_ID: z.string().default(""),
  DISCORD_CLIENT_SECRET: z.string().default(""),

  // Where clips are stored. "local": files under LOCAL_DATA_DIR (development).
  // "disk": the same, on a production server's own disk (docs/SERVER.md).
  // "s3": any S3-compatible bucket (Cloudflare R2: no fee for downloads).
  STORAGE_DRIVER: z.enum(["local", "disk", "s3"]).default("local"),
  S3_ENDPOINT: z.string().default(""),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().default(""),
  S3_ACCESS_KEY_ID: z.string().default(""),
  S3_SECRET_ACCESS_KEY: z.string().default(""),
  S3_FORCE_PATH_STYLE: bool.default(false),

  // Email: "console" prints messages (and keeps them in the development outbox), "resend" sends.
  EMAIL_DRIVER: z.enum(["console", "resend"]).default("console"),
  RESEND_API_KEY: z.string().default(""),
  EMAIL_FROM: z.string().default("AimStrat <noreply@localhost>"),

  // The GPU worker. It calls the worker API with this token; WORKER_WAKE_URL (optional) is
  // called when a job is queued, to start a serverless worker (Modal, RunPod...).
  WORKER_TOKEN: z.string().default("dev-worker-token"),
  WORKER_WAKE_URL: z.string().default(""),
  WORKER_WAKE_TOKEN: z.string().default(""),
  JOB_LEASE_SECONDS: z.coerce.number().int().positive().default(300),
  JOB_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  // The most GPUs the site asks for at once (each wake-up can start one). Fewer is a little slower
  // for a big batch but bills less GPU time for starting and idling. Cost flag: each GPU is billed.
  WORKER_MAX_PARALLEL: z.coerce.number().int().positive().default(3),
  // The most clips in one report (one drop of a folder, or clips added one after another).
  MAX_CLIPS_PER_REPORT: z.coerce.number().int().positive().default(20),

  // Clip limits, checked in the browser before uploading and on the server before queueing.
  MAX_UPLOAD_MB: z.coerce.number().positive().default(1024),
  MIN_CLIP_SECONDS: z.coerce.number().positive().default(5),
  MAX_CLIP_SECONDS: z.coerce.number().positive().default(90),
  MIN_VIDEO_HEIGHT: z.coerce.number().int().positive().default(720),
  MIN_FPS: z.coerce.number().positive().default(25),

  // Privacy: uploaded videos are deleted this many days after upload (the analysis stays until
  // the player deletes it). CRON_SECRET protects the clean-up endpoint.
  CLIP_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  // Uploads pause when the server's disk has less free space than this (protects the other sites on it).
  MIN_FREE_DISK_GB: z.coerce.number().nonnegative().default(25),
  // Monitoring warns the owner when free disk drops below this (default: MIN_FREE_DISK_GB + 25), before uploads pause.
  ALERT_FREE_DISK_GB: z.coerce.number().nonnegative().optional(),
  CRON_SECRET: z.string().default("dev-cron-secret"),
});

export type Config = z.infer<typeof schema>;

function load(): Config {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment settings:\n${issues}`);
  }
  return parsed.data;
}

export const config = load();

export const isProduction = config.NODE_ENV === "production";

/** Settings that must not keep their development values on a real server. */
export function productionProblems(c: Config = config): string[] {
  const problems: string[] = [];
  if (c.BETTER_AUTH_SECRET === DEV_SECRET) problems.push("BETTER_AUTH_SECRET is the development value");
  if (c.WORKER_TOKEN === "dev-worker-token") problems.push("WORKER_TOKEN is the development value");
  if (c.CRON_SECRET === "dev-cron-secret") problems.push("CRON_SECRET is the development value");
  if (!c.DATABASE_URL && !c.EMBEDDED_DATABASE) {
    problems.push("DATABASE_URL is empty (set EMBEDDED_DATABASE=true to use the embedded one on purpose)");
  }
  if (c.STORAGE_DRIVER === "local") problems.push("STORAGE_DRIVER is local (use disk on a server, or s3)");
  // No sign-in method at all is allowed: the site runs and the sign-in page says so (see emailSignInWorks).
  if (c.APP_URL.startsWith("http://")) problems.push("APP_URL is not https");
  return problems;
}

/** Sign-in links can actually reach people (not in production while emails are only printed). */
export const emailSignInWorks = !isProduction || config.EMAIL_DRIVER !== "console";

export const limits = {
  maxBytes: Math.round(config.MAX_UPLOAD_MB * 1024 * 1024),
  minSeconds: config.MIN_CLIP_SECONDS,
  maxSeconds: config.MAX_CLIP_SECONDS,
  minHeight: config.MIN_VIDEO_HEIGHT,
  minFps: config.MIN_FPS,
};
