import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { sql } from "drizzle-orm";
import { config, isProduction } from "@/lib/config";
import { getDb, getDbSync } from "@/lib/db";
import { authSchema, user as userTable } from "@/lib/db/schema";
import { mayEnter, newAccountProblem } from "@/lib/access";
import { EmailAllowanceUsed, type Email, existingAccountEmail, resetPasswordEmail, sendEmail, signInEmail, verifyEmail } from "@/lib/email";
import { allow } from "@/lib/throttle";
import { signUpsPausedFor } from "@/lib/usage";

export const SIGN_UPS_PAUSED = "New accounts are paused for a little while. Try again later.";
export const MIN_PASSWORD = 8;

const discord =
  config.DISCORD_CLIENT_ID && config.DISCORD_CLIENT_SECRET
    ? { discord: { clientId: config.DISCORD_CLIENT_ID, clientSecret: config.DISCORD_CLIENT_SECRET } }
    : undefined;

const HOUR = 60 * 60 * 1000;

/** At most AUTH_EMAILS_PER_HOUR sign-in emails (links, verification, reset) per address. */
function withinHourlyLimit(email: string): boolean {
  return allow(`auth-email:${email.trim().toLowerCase()}`, config.AUTH_EMAILS_PER_HOUR, HOUR);
}

/** Sends a sign-in email within the day's allowance, or says plainly that none can go out today. */
async function sendAuthEmail(mail: Email): Promise<void> {
  try {
    await sendEmail(mail, "sign_in");
  } catch (err) {
    if (!(err instanceof EmailAllowanceUsed)) throw err;
    throw new APIError("SERVICE_UNAVAILABLE", {
      code: "EMAIL_LIMIT",
      message: "We can't send more emails today. Sign in with your password or Discord, or try again tomorrow.",
    });
  }
}

/**
 * Sends an email that must not reveal whether an account exists (verification, password reset, the
 * "you already have an account" note): over the hourly limit it is skipped silently, never refused.
 */
async function sendQuietly(mail: Email): Promise<void> {
  if (!withinHourlyLimit(mail.to)) return;
  await sendAuthEmail(mail);
}

function createAuth() {
  return betterAuth({
    appName: "AimStrat",
    baseURL: config.APP_URL,
    secret: config.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDbSync(), { provider: "pg", schema: authSchema }),
    telemetry: { enabled: false },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    socialProviders: discord,
    // Email and password accounts. The address must be confirmed before the password works, and an
    // existing address gets the same answer as a new one (plus an email to its owner), so the
    // sign-up form never says which addresses have accounts. Passwords are hashed with scrypt.
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD,
      maxPasswordLength: 128,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        await sendQuietly({ ...resetPasswordEmail(url), to: user.email });
      },
      onExistingUserSignUp: async ({ user }) => {
        await sendQuietly({ ...existingAccountEmail(config.APP_URL), to: user.email });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // Signing in with a password before confirming sends the confirmation again.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        await sendQuietly({ ...verifyEmail(url), to: user.email });
      },
    },
    // Sign-in limits per visitor (the library's own: in production, 3 sign-in requests per 10 s on
    // the sign-in routes). Cloudflare sits in front, so the visitor's address is CF-Connecting-IP;
    // without it every visitor would share one limit.
    rateLimit: { enabled: isProduction },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] } },
    databaseHooks: {
      user: {
        create: {
          // No account for anyone who may not get in (everyone but the allow-list while closed), nor
          // for an unverified address. A password account is the exception to the second rule: it
          // can't be used until its address is confirmed. The code comes back to the sign-in page as
          // ?error=<code>, or to the sign-up form as the error.
          before: async (user, ctx) => {
            // A password sign-up is unconfirmed until its email link is opened (sign-in waits for it).
            const byPassword = ctx?.path === "/sign-up/email";
            // Better Auth turns a 403 on password sign-up into a fake "check your inbox" (so nobody can
            // probe which emails have accounts). These refusals reveal no account, so say them plainly.
            const status = byPassword ? "BAD_REQUEST" : "FORBIDDEN";
            const problem = newAccountProblem({ email: user.email, emailVerified: user.emailVerified || byPassword });
            if (problem?.code === "NOT_INVITED" && byPassword) {
              throw new APIError(status, { code: "NOT_INVITED", message: "AimStrat isn't open to everyone yet: only invited addresses can create an account." });
            }
            if (problem) throw new APIError(status, problem);
            if (await signUpsPausedFor(user.email)) throw new APIError(status, { code: "SIGN_UPS_PAUSED", message: SIGN_UPS_PAUSED });
            return { data: user };
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 10,
        storeToken: "hashed",
        // While closed, says nothing either way about whether an address is allowed: the link simply
        // isn't sent. Once open, the limits explain themselves, since the player is waiting for an email.
        sendMagicLink: async ({ email, url }) => {
          if (!mayEnter(email)) return;
          const e = email.trim().toLowerCase();
          if (!withinHourlyLimit(e)) {
            throw new APIError("TOO_MANY_REQUESTS", {
              code: "TOO_MANY_LINKS",
              message: "Too many sign-in emails for this address. Use the newest one, or wait a while.",
            });
          }
          if (await signUpsPausedFor(e)) {
            const db = await getDb();
            const [existing] = await db.select({ id: userTable.id }).from(userTable).where(sql`lower(${userTable.email}) = ${e}`);
            if (!existing) throw new APIError("FORBIDDEN", { code: "SIGN_UPS_PAUSED", message: SIGN_UPS_PAUSED });
          }
          await sendAuthEmail({ ...signInEmail(url), to: email });
        },
      }),
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __aimstratAuth?: Auth };

/** The sign-in library, created on first use (so building pages never opens the database). */
export function getAuth(): Auth {
  return (g.__aimstratAuth ??= createAuth());
}

export const discordEnabled = Boolean(discord);
