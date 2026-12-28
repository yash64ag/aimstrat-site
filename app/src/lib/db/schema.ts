import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/*
 * Tables. The first four belong to the sign-in library (Better Auth): their TypeScript keys are
 * the field names it expects, their columns are snake_case. The rest are AimStrat's own.
 */

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: created(),
  updatedAt: updated(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: created(),
    updatedAt: updated(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Per-player choices that are not part of signing in. */
export const preferences = pgTable("preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  // Opt-in, off by default: may AimStrat use this player's clips to improve the engine?
  trainingOptIn: boolean("training_opt_in").notNull().default(false),
  trainingOptInChangedAt: timestamp("training_opt_in_changed_at", { withTimezone: true }),
  emailWhenDone: boolean("email_when_done").notNull().default(true),
  updatedAt: updated(),
});

/**
 * A report: the clips a player added together (a folder, several files, or one after another on the
 * upload page). Its page combines their analyses into one list of top problems, then shows each clip.
 */
export const clipBatch = pgTable(
  "clip_batch",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // When the "report ready" email went out, and how many finished clips it covered (a clip added
    // after that gets its own email once everything is finished again).
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    notifiedClips: integer("notified_clips").notNull().default(0),
    createdAt: created(),
  },
  (t) => [index("clip_batch_user_created_idx").on(t.userId, t.createdAt)],
);

export const CLIP_STATUSES = [
  "uploading", // the browser is sending parts
  "rejected", // uploaded but failed the checks (reason in reject_reason); the video is deleted
  "queued", // waiting for a worker
  "analysing", // a worker has it
  "done", // results are ready
  "failed", // the worker gave up (reason in error)
] as const;
export type ClipStatus = (typeof CLIP_STATUSES)[number];

export const clip = pgTable(
  "clip",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // The report this clip belongs to (null for clips uploaded before reports existed).
    batchId: text("batch_id").references(() => clipBatch.id, { onDelete: "set null" }),
    status: text("status").$type<ClipStatus>().notNull().default("uploading"),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    storageKey: text("storage_key").notNull(),
    multipartUploadId: text("multipart_upload_id"),
    partSize: integer("part_size").notNull(),
    // Read from the file on the server once it is uploaded.
    durationS: real("duration_s"),
    width: integer("width"),
    height: integer("height"),
    fps: real("fps"),
    codec: text("codec"),
    rejectReason: text("reject_reason"),
    error: text("error"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    // Set when the video itself is deleted (retention or on request); the analysis may stay.
    videoDeletedAt: timestamp("video_deleted_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("clip_user_created_idx").on(t.userId, t.createdAt), index("clip_batch_idx").on(t.batchId)],
);

export const JOB_STATUSES = ["queued", "running", "done", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const job = pgTable(
  "job",
  {
    id: text("id").primaryKey(),
    clipId: text("clip_id")
      .notNull()
      .references(() => clip.id, { onDelete: "cascade" }),
    status: text("status").$type<JobStatus>().notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull(),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    workerId: text("worker_id"),
    progress: real("progress").notNull().default(0),
    stage: text("stage"),
    error: text("error"),
    createdAt: created(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("job_pick_idx").on(t.status, t.runAfter),
    index("job_clip_idx").on(t.clipId),
  ],
);

/** The engine's output for one clip, stored as it came (parsed only when shown: src/lib/engine). */
export const result = pgTable("result", {
  clipId: text("clip_id")
    .primaryKey()
    .references(() => clip.id, { onDelete: "cascade" }),
  schema: text("schema").notNull(),
  engineVersion: text("engine_version").notNull(),
  data: jsonb("data").notNull(),
  createdAt: created(),
});

export const FIGHT_REPORT_STATUSES = ["new", "approved", "rejected"] as const;
export type FightReportStatus = (typeof FIGHT_REPORT_STATUSES)[number];

/**
 * The feedback bank: a player's report that the engine misread a fight (or missed one), with what
 * really happened in their words. The owner approves or rejects each; only approved reports from
 * players who allow training use go to the engine's training (src/lib/feedback.ts).
 */
export const fightReport = pgTable(
  "fight_report",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clipId: text("clip_id")
      .notNull()
      .references(() => clip.id, { onDelete: "cascade" }),
    // The engine's fight id and its number in the clip; null for "the engine missed a fight here".
    fightId: text("fight_id"),
    fightIndex: integer("fight_index"),
    // The moment: the fight's span, or the video time of a missed fight (from = to).
    fromS: real("from_s").notNull(),
    toS: real("to_s").notNull(),
    kinds: jsonb("kinds").$type<string[]>().notNull(),
    description: text("description").notNull().default(""),
    engineVersion: text("engine_version"),
    // The fight as the engine sent it when it was reported (a later reading may differ).
    fight: jsonb("fight"),
    status: text("status").$type<FightReportStatus>().notNull().default("new"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [
    index("fight_report_status_idx").on(t.status, t.createdAt),
    index("fight_report_clip_idx").on(t.clipId),
  ],
);

/**
 * A player's plan (src/lib/plans.ts). No row means the Free plan. A paid plan comes from the
 * payment provider once checkout is connected, or is granted by the owner on /admin.
 */
export const subscription = pgTable("subscription", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(), // "pro" | "elite"
  // active: in use. canceled: runs until periodEnd. past_due: payment failed (still in use until periodEnd).
  status: text("status").notNull().default("active"),
  source: text("source").notNull(), // "granted" (by the owner) or the payment provider's name
  // When the paid period ends (null: no end, e.g. granted without a date).
  periodEnd: timestamp("period_end", { withTimezone: true }),
  providerCustomerId: text("provider_customer_id"),
  providerSubscriptionId: text("provider_subscription_id"),
  note: text("note"),
  createdAt: created(),
  updatedAt: updated(),
});

/** What a player tells AimStrat about themselves (/profile). Every field is optional. */
export const profile = pgTable("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  riotId: text("riot_id"), // e.g. "Name#TAG"
  region: text("region"),
  rank: text("rank"),
  peakRank: text("peak_rank"),
  role: text("role"),
  mainAgents: text("main_agents"), // comma-separated
  goal: text("goal"),
  updatedAt: updated(),
});

/** Emails sent per day (UTC), so the site stays inside the email service's daily allowance. */
export const emailDay = pgTable("email_day", {
  day: text("day").primaryKey(), // YYYY-MM-DD
  sent: integer("sent").notNull().default(0),
});

export const authSchema = { user, session, account, verification };

export const nowSql = sql`now()`;
