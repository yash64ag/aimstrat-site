import Link from "next/link";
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
  const { error, via } = await searchParams;
  // A confirmed email signs the new player in and lands here: welcome them on their profile.
  if (await currentUser()) redirect(via === "confirm" && !error ? "/profile?welcome=1" : "/my-aim");
  const problem = signInProblem(via, error);
  const closed = config.ACCESS_MODE === "closed";
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-2 mb-6 text-sm text-text-2">
          {closed ? (
            "AimStrat isn't open to everyone yet: only invited players can sign in for now."
          ) : (
            <>
              New to AimStrat?{" "}
              <Link href="/sign-up" className="font-semibold text-accent">
                Create an account
              </Link>
            </>
          )}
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
        <p className="mt-6 text-xs text-text-3" data-testid="sign-in-terms">
          By signing in or creating an account you agree to the{" "}
          <Link href="/terms" className="underline">
            Terms
          </Link>{" "}
          and confirm you&apos;re at least {config.MIN_AGE}. How we handle your data:{" "}
          <Link href="/privacy" className="underline">
            Privacy
          </Link>
          .
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
