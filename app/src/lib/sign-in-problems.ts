/*
 * What the sign-in page says when a sign-in comes back with an error. Email links come back with
 * ?error=<code>; Discord comes back with ?via=discord&error=<code> (Better Auth's codes, plus our
 * NOT_INVITED, EMAIL_NOT_VERIFIED and SIGN_UPS_PAUSED from the account-creation rules); an email
 * confirmation link comes back with ?via=confirm&error=<code>.
 */

const NOT_INVITED = "AimStrat isn't open to everyone yet: only invited players can sign in for now.";
const SIGN_UPS_PAUSED = "New accounts are paused for a little while. Try again later.";

const DISCORD: Record<string, string> = {
  NOT_INVITED: `The email on that Discord account isn't invited. ${NOT_INVITED}`,
  EMAIL_NOT_VERIFIED:
    "Discord hasn't verified the email on that account. Verify it in Discord (User Settings, My Account), then try again.",
  email_not_verified:
    "Discord hasn't verified the email on that account. Verify it in Discord (User Settings, My Account), then try again.",
  email_not_found: "Discord didn't share an email address for that account. Add one in Discord (User Settings, My Account), then try again.",
  account_not_linked:
    "An AimStrat account already uses that email but hasn't confirmed it yet. Sign in with your email and password (or an email link) first; you can then link Discord in Settings.",
  access_denied: "Discord sign-in was cancelled.",
  SIGN_UPS_PAUSED,
};

export function signInProblem(via: string | string[] | undefined, error: string | string[] | undefined): string | null {
  const code = Array.isArray(error) ? error[0] : error;
  if (!code) return null;
  const how = Array.isArray(via) ? via[0] : via;
  if (how === "discord") return DISCORD[code] ?? "Discord sign-in didn't finish. Try again, or sign in with your email.";
  if (how === "confirm") return "That confirmation link has expired or was already used. Sign in with your email and password to get a new one.";
  if (code === "NOT_INVITED") return NOT_INVITED;
  if (code === "SIGN_UPS_PAUSED") return SIGN_UPS_PAUSED;
  return "That sign-in link has expired or was already used. Ask for a new one.";
}
