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
  // "open": anyone can sign up and upload, up to their plan's clips a month (Free: MONTHLY_CLIP_LIMIT).
  ACCESS_MODE: z.enum(["closed", "open"]).default("closed"),
  ALLOWED_EMAILS: list,
  ADMIN_EMAILS: list,
  MONTHLY_CLIP_LIMIT: z.coerce.number().int().positive().default(10),

  // Limits once open (docs/OPENING.md). They protect the owner's costs and the free services the
  // site uses. Admins are never blocked by them (their clips still count toward the site's budget).
  // Clips analysed per calendar month for players on the Free plan, across the whole site; 0 = no
  // budget. Paying players aren't counted or stopped. Cost flag: each clip is about 1 cent of GPU
  // time, and Modal's free credit is $1 a month.
  MONTHLY_SITE_CLIP_BUDGET: z.coerce.number().int().nonnegative().default(80),
  // New accounts stop being made past this many (0 = no cap); existing players keep signing in, and
  // addresses on ALLOWED_EMAILS or ADMIN_EMAILS can always join.
  MAX_ACCOUNTS: z.coerce.number().int().nonnegative().default(0),
  // Emails the email service sends a day (Resend's free plan: 100). "Report ready" emails stop when
  // fewer than EMAIL_RESERVED_FOR_SIGN_IN are left, so account emails (sign-in links, confirmations, resets) keep working.
  EMAIL_DAILY_LIMIT: z.coerce.number().int().nonnegative().default(100),
  EMAIL_RESERVED_FOR_SIGN_IN: z.coerce.number().int().nonnegative().default(30),
  // Sign-in emails (links, verification, password reset) per address per hour.
  AUTH_EMAILS_PER_HOUR: z.coerce.number().int().positive().default(5),
  // Plans (src/lib/plans.ts, decisions in docs/LAUNCH_CHECKLIST.md). MONTHLY_CLIP_LIMIT is the Free plan's.
  PRO_CLIPS_PER_MONTH: z.coerce.number().int().positive().default(100),
  ELITE_CLIPS_PER_MONTH: z.coerce.number().int().positive().default(200),
  // Prices as shown, e.g. "9.99" (empty shows "price coming soon"). Decided by the owner on 2026-12-27.
  // Stripe follows them: a new price is made there when one changes; current subscribers keep theirs.
  PRICE_CURRENCY: z.string().default("USD"),
  PRICE_PRO_MONTHLY: z.string().default("9.99"),
  PRICE_PRO_YEARLY: z.string().default("89.99"),
  PRICE_ELITE_MONTHLY: z.string().default("19.99"),
  PRICE_ELITE_YEARLY: z.string().default("159"),
  // Checkout is connected (Stripe set up, below): the "Get Pro" buttons take payment. Off until then.
  PAID_PLANS: bool.default(false),
  // Stripe (docs/OPENING.md, "Payments"). The secret key (sk_test_… while testing, sk_live_… for real)
  // and the webhook's signing secret (whsec_…). Prices and products are made in Stripe from the prices
  // above, so there's nothing to set up there by hand. Cost flag: Stripe takes a fee from each payment.
  STRIPE_SECRET_KEY: z.string().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().default(""),
  // Stripe Tax works out and adds sales tax or VAT at checkout (turn it on in Stripe first; cost flag:
  // Stripe charges for it). Collecting tax doesn't file it: registering and filing stay the owner's job.
  STRIPE_AUTOMATIC_TAX: bool.default(false),
  // Stripe Managed Payments (on, the owner's choice of 2026-12-28): Stripe, through Link, is the
  // seller of record and handles sales tax/VAT in 80+ countries, disputes and payment support, for
  // 3.5% more a payment. Off: AimStrat is the seller and the owner handles tax (STRIPE_AUTOMATIC_TAX
  // can calculate it). Sent with every checkout, so the account's own default doesn't decide.
  STRIPE_MANAGED_PAYMENTS: bool.default(true),
  // Tests only: send Stripe requests to a fake Stripe server, e.g. http://localhost:12111.
  STRIPE_API_BASE: z.string().default(""),

  // Shown on the Terms and Privacy pages: who runs AimStrat, how to reach them, the minimum age.
  // The owner's choice (2026-12-27): the pages name AimStrat and its support address.
  OPERATOR_NAME: z.string().default("AimStrat"),
  CONTACT_EMAIL: z.string().default("support@aimstrat.app"),
  MIN_AGE: z.coerce.number().int().min(13).default(13),
  // The country whose law the Terms follow (e.g. "the United States, State of California"); empty leaves that line out.
  GOVERNING_LAW: z.string().default(""),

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

  // Nightly copies of the embedded database (accounts, analyses, reports; not the videos), kept this
  // many days in LOCAL_DATA_DIR/backups (docs/OPENING.md). BACKUP_S3_* (optional) also sends each copy
  // off the server to any S3-compatible bucket.
  BACKUP_KEEP_DAYS: z.coerce.number().int().positive().default(14),
  BACKUP_S3_ENDPOINT: z.string().default(""),
  BACKUP_S3_REGION: z.string().default("auto"),
  BACKUP_S3_BUCKET: z.string().default(""),
  BACKUP_S3_ACCESS_KEY_ID: z.string().default(""),
  BACKUP_S3_SECRET_ACCESS_KEY: z.string().default(""),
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
