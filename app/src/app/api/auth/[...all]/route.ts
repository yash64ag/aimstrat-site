import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

// The development database is migrated before the sign-in library first touches it.
export async function GET(req: Request) {
  await getDb();
  return toNextJsHandler(getAuth()).GET(req);
}

export async function POST(req: Request) {
  await getDb();
  return toNextJsHandler(getAuth()).POST(req);
}
