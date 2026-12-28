import { headers } from "next/headers";
import { APIError } from "better-auth/api";
import { getAuth, MIN_PASSWORD } from "@/lib/auth";
import { body, json, problem, withUser } from "@/lib/http";
import { signInMethods } from "@/lib/session";

/** Adds a password to an account that has none (signed up with Discord or an email link). */
export const POST = withUser(async (req, user) => {
  const b = await body<{ newPassword?: unknown }>(req);
  const newPassword = typeof b.newPassword === "string" ? b.newPassword : "";
  if (newPassword.length < MIN_PASSWORD || newPassword.length > 128) return problem(`Use ${MIN_PASSWORD} to 128 characters.`, 400);
  if ((await signInMethods(user.id)).password) return problem("You already have a password: change it instead.", 409);
  try {
    await getAuth().api.setPassword({ body: { newPassword }, headers: await headers() });
  } catch (err) {
    if (err instanceof APIError) return problem(err.message || "That didn't work.", 400);
    throw err;
  }
  return json({ ok: true });
});
