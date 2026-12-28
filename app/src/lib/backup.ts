import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { config } from "@/lib/config";
import { getDb } from "@/lib/db";
import { recordError } from "@/lib/monitor";

/*
 * Nightly copies of the embedded database (accounts, analyses, reports, feedback; not the videos,
 * which are deleted after CLIP_RETENTION_DAYS anyway). Run by aimstrat-backup.timer through
 * /api/cron/backup. Each copy is the database folder as a .tar.gz: restoring is unpacking it in
 * place of LOCAL_DATA_DIR/pglite while the app is stopped (deploy/server/restore.sh).
 */

const PREFIX = "aimstrat-";
const S3_FOLDER = "aimstrat-backups/";

export type BackupResult =
  | { ok: true; file: string; bytes: number; kept: number; offServer: "sent" | "off" | "failed" }
  | { ok: false; reason: string };

export function backupDir(): string {
  return path.join(config.LOCAL_DATA_DIR, "backups");
}

/** Backup files on this server, newest first. */
export function listBackups(): { name: string; bytes: number; at: string }[] {
  try {
    return fs
      .readdirSync(backupDir())
      .filter((n) => n.startsWith(PREFIX) && n.endsWith(".tar.gz"))
      .map((name) => {
        const st = fs.statSync(path.join(backupDir(), name));
        return { name, bytes: st.size, at: st.mtime.toISOString() };
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  } catch {
    return [];
  }
}

export function offServerConfigured(): boolean {
  return Boolean(config.BACKUP_S3_BUCKET && config.BACKUP_S3_ACCESS_KEY_ID && config.BACKUP_S3_SECRET_ACCESS_KEY);
}

function s3(): S3Client {
  return new S3Client({
    region: config.BACKUP_S3_REGION,
    endpoint: config.BACKUP_S3_ENDPOINT || undefined,
    credentials: { accessKeyId: config.BACKUP_S3_ACCESS_KEY_ID, secretAccessKey: config.BACKUP_S3_SECRET_ACCESS_KEY },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

async function sendOffServer(file: string, name: string): Promise<void> {
  const client = s3();
  await client.send(
    new PutObjectCommand({ Bucket: config.BACKUP_S3_BUCKET, Key: S3_FOLDER + name, Body: fs.readFileSync(file), ContentType: "application/gzip" }),
  );
  // Keep the same number of days off the server as on it.
  const cutoff = Date.now() - config.BACKUP_KEEP_DAYS * 86400e3;
  const listed = await client.send(new ListObjectsV2Command({ Bucket: config.BACKUP_S3_BUCKET, Prefix: S3_FOLDER }));
  for (const o of listed.Contents ?? []) {
    if (o.Key && o.LastModified && o.LastModified.getTime() < cutoff) {
      await client.send(new DeleteObjectCommand({ Bucket: config.BACKUP_S3_BUCKET, Key: o.Key }));
    }
  }
}

/** Writes today's copy, removes copies older than BACKUP_KEEP_DAYS, and sends it off the server if set up. */
export async function runBackup(now = new Date()): Promise<BackupResult> {
  if (config.DATABASE_URL) return { ok: false, reason: "The database is a separate Postgres: back it up with its host's tools (pg_dump)." };
  if (config.LOCAL_DATA_DIR === ":memory:") return { ok: false, reason: "The database is in memory: nothing to back up." };
  const db = await getDb();
  const client = (db as unknown as { $client: PGlite }).$client;
  const dump = await client.dumpDataDir("gzip");

  const dir = backupDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = `${PREFIX}${now.toISOString().slice(0, 10)}.tar.gz`;
  const file = path.join(dir, name);
  const tmp = `${file}.partial`;
  fs.writeFileSync(tmp, Buffer.from(await dump.arrayBuffer()), { mode: 0o600 });
  fs.renameSync(tmp, file);

  const cutoff = now.getTime() - config.BACKUP_KEEP_DAYS * 86400e3;
  for (const b of listBackups()) if (Date.parse(b.at) < cutoff) fs.rmSync(path.join(dir, b.name), { force: true });

  let offServer: "sent" | "off" | "failed" = "off";
  if (offServerConfigured()) {
    try {
      await sendOffServer(file, name);
      offServer = "sent";
    } catch (err) {
      offServer = "failed";
      recordError("backup", err);
    }
  }
  return { ok: true, file: name, bytes: fs.statSync(file).size, kept: listBackups().length, offServer };
}
