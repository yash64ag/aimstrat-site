import "server-only";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { config } from "@/lib/config";
import { getDbSync } from "@/lib/db";
import { authSchema } from "@/lib/db/schema";
import { mayEnter, newAccountProblem } from "@/lib/access";
import { sendEmail, signInEmail } from "@/lib/email";

const discord =
  config.DISCORD_CLIENT_ID && config.DISCORD_CLIENT_SECRET
    ? { discord: { clientId: config.DISCORD_CLIENT_ID, clientSecret: config.DISCORD_CLIENT_SECRET } }
    : undefined;

function createAuth() {
  return betterAuth({
    appName: "AimStrat",
    baseURL: config.APP_URL,
    secret: config.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDbSync(), { provider: "pg", schema: authSchema }),
    telemetry: { enabled: false },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    socialProviders: discord,
    databaseHooks: {
      user: {
        create: {
          // No account for anyone who may not get in (everyone but the allow-list while closed), nor
          // for an unverified address. The code comes back to the sign-in page as ?error=<code>.
          before: async (user) => {
            const problem = newAccountProblem(user);
            if (problem) throw new APIError("FORBIDDEN", problem);
            return { data: user };
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 10,
        storeToken: "hashed",
        // Says nothing either way about whether an address is allowed: the link simply isn't sent.
        sendMagicLink: async ({ email, url }) => {
          if (!mayEnter(email)) return;
          await sendEmail({ ...signInEmail(url), to: email });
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
