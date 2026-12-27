/*
 * What the sign-in page says when a sign-in comes back with an error. Email links come back with
 * ?error=<code>; Discord comes back with ?via=discord&error=<code> (Better Auth's codes, plus our
 * NOT_INVITED and EMAIL_NOT_VERIFIED from `newAccountProblem`).
 */

const DISCORD: Record<string, string> = {
  NOT_INVITED:
    "The email on that Discord account isn't on the invite list. AimStrat is in closed beta: only invited players can sign in for now.",
  EMAIL_NOT_VERIFIED:
    "Discord hasn't verified the email on that account. Verify it in Discord (User Settings, My Account), then try again.",
  email_not_verified:
    "Discord hasn't verified the email on that account. Verify it in Discord (User Settings, My Account), then try again.",
  email_not_found: "Discord didn't share an email address for that account. Add one in Discord (User Settings, My Account), then try again.",
  account_not_linked:
    "An AimStrat account already uses that email, and Discord hasn't verified it there. Verify the email in Discord, or sign in with an email link.",
  access_denied: "Discord sign-in was cancelled.",
};

export function signInProblem(via: string | string[] | undefined, error: string | string[] | undefined): string | null {
  const code = Array.isArray(error) ? error[0] : error;
  if (!code) return null;
  if ((Array.isArray(via) ? via[0] : via) === "discord") {
    return DISCORD[code] ?? "Discord sign-in didn't finish. Try again, or sign in with an email link.";
  }
  return "That sign-in link has expired or was already used. Ask for a new one.";
}
