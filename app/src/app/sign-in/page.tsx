import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site";
import { config, emailSignInWorks, isProduction } from "@/lib/config";
import { discordEnabled } from "@/lib/auth";
import { signInProblem } from "@/lib/sign-in-problems";
import { currentUser } from "@/lib/session";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await currentUser()) redirect("/my-aim");
  const { error, via } = await searchParams;
  const problem = signInProblem(via, error);
  const closed = config.ACCESS_MODE === "closed";
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-text-2">
          {closed
            ? "AimStrat is in closed beta. Only invited players can sign in for now."
            : "No password needed. New here? Signing in creates your account."}
        </p>
        {problem && (
          <p className="mb-4 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-danger" role="alert" data-testid="sign-in-problem">
            {problem}
          </p>
        )}
        <SignInForm
          discord={discordEnabled}
          email={emailSignInWorks}
          devOutbox={!isProduction && config.EMAIL_DRIVER === "console"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
