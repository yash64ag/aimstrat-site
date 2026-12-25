import "server-only";
import path from "node:path";
import fs from "node:fs";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { config } from "@/lib/config";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

type Holder = { db?: Db; ready?: Promise<void> };
// One connection per server process, kept across hot reloads in development.
const g = globalThis as unknown as { __aimstratDb?: Holder };
const holder: Holder = (g.__aimstratDb ??= {});

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * The embedded database must only ever be opened by one process: two at once (say, `npm run dev`
 * and `npm run build` together) damage it. A lock file holds the owning process id.
 */
function lockDevDatabase(dir: string): void {
  const lock = path.join(path.dirname(dir), "pglite.lock");
  try {
    const pid = Number(fs.readFileSync(lock, "utf8"));
    if (pid && pid !== process.pid) {
      try {
        process.kill(pid, 0); // still running?
        throw new Error(
          `Another process (pid ${pid}) is using the development database in ${dir}. ` +
            "Stop it first (only one `npm run dev` at a time), or set LOCAL_DATA_DIR to another folder.",
        );
      } catch (e) {
        // ESRCH: that process is gone. EPERM: the number now belongs to another user's process, so not ours.
        const code = (e as NodeJS.ErrnoException).code;
        if (code !== "ESRCH" && code !== "EPERM") throw e;
      }
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  fs.writeFileSync(lock, String(process.pid));
  process.once("exit", () => {
    try {
      if (fs.readFileSync(lock, "utf8") === String(process.pid)) fs.rmSync(lock);
    } catch {
      /* already gone */
    }
  });
}

function create(): Required<Holder> {
  if (config.DATABASE_URL) {
    // Production: any Postgres (Neon, Supabase, a managed or self-hosted server).
    // Migrations run at deploy time (npm run db:migrate), never on a request.
    const client = postgres(config.DATABASE_URL, { max: 5, prepare: false });
    return { db: drizzlePostgres(client, { schema }) as unknown as Db, ready: Promise.resolve() };
  }
  // Development and tests: an embedded Postgres in a folder (or in memory), migrated on first use.
  const where =
    config.LOCAL_DATA_DIR === ":memory:" ? undefined : path.resolve(config.LOCAL_DATA_DIR, "pglite");
  if (where) {
    fs.mkdirSync(where, { recursive: true });
    lockDevDatabase(where);
  }
  const client = new PGlite(where);
  const db = drizzlePglite(client, { schema });
  const ready = migratePglite(db, { migrationsFolder: MIGRATIONS }).catch((e: unknown) => {
    throw new Error(
      `The development database in ${where ?? "memory"} could not be opened. It is usually damaged by two ` +
        "processes using it at once. It only holds test data: stop the server, delete the .data folder and start again.",
      { cause: e },
    );
  });
  return { db: db as unknown as Db, ready };
}

function holderReady(): Required<Holder> {
  if (!holder.db || !holder.ready) Object.assign(holder, create());
  return holder as Required<Holder>;
}

/** The database, ready to use (migrated, in development). */
export async function getDb(): Promise<Db> {
  const h = holderReady();
  await h.ready;
  return h.db;
}

/** The database object without waiting for development migrations (for the sign-in library's setup). */
export function getDbSync(): Db {
  return holderReady().db;
}

export { schema };
