import { signParts, uploadedParts } from "@/lib/clips";
import { body, json, withUser } from "@/lib/http";

const id = (req: Request) => new URL(req.url).pathname.split("/").at(-2)!;

/** Which parts are already stored (to resume an upload). */
export const GET = withUser(async (req, user) => json(await uploadedParts(user, id(req))));

/** Signed URLs to PUT the given parts straight to storage. */
export const POST = withUser(async (req, user) => {
  const b = await body<{ parts?: unknown }>(req);
  const parts = Array.isArray(b.parts) ? b.parts.map(Number) : [];
  return json({ urls: await signParts(user, id(req), parts) });
});
