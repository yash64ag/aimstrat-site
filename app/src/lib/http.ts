import "server-only";
import crypto from "node:crypto";
import { config } from "@/lib/config";
import { ClipError } from "@/lib/errors";
import { recordError } from "@/lib/monitor";
import { userFromRequest, type CurrentUser } from "@/lib/session";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function problem(message: string, status: number, code?: string): Response {
  return json(code ? { error: message, code } : { error: message }, status);
}

/** Mutating requests must come from the app's own pages (cookies are SameSite too). */
export function sameOrigin(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(config.APP_URL).origin;
}

/** A route for signed-in players: errors become JSON answers with the right status. */
export function withUser(handler: (req: Request, user: CurrentUser) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (!sameOrigin(req)) return problem("Cross-site request refused.", 403);
    const user = await userFromRequest(req);
    if (!user) return problem("Sign in first.", 401);
    try {
      return await handler(req, user);
    } catch (e) {
      if (e instanceof ClipError) return problem(e.message, e.status, e.code);
      recordError(`${req.method} ${new URL(req.url).pathname}`, e);
      return problem("Something went wrong on our side.", 500);
    }
  };
}

function bearerMatches(req: Request, secret: string): boolean {
  const got = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(secret);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** A route for the GPU worker (Authorization: Bearer WORKER_TOKEN). */
export function withWorker(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (!bearerMatches(req, config.WORKER_TOKEN)) return problem("Worker token missing or wrong.", 401);
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof ClipError) return problem(e.message, e.status, e.code);
      recordError(`worker ${new URL(req.url).pathname}`, e);
      return problem("Something went wrong on our side.", 500);
    }
  };
}

export function cronAllowed(req: Request): boolean {
  return bearerMatches(req, config.CRON_SECRET);
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ClipError("The request body isn't JSON.");
  }
}
