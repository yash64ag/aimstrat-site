import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site";
import { config, emailSignInWorks, isProduction } from "@/lib/config";
import { discordEnabled, MIN_PASSWORD } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignUpPage() {
  if (await currentUser()) redirect("/my-aim");
  const closed = config.ACCESS_MODE === "closed";
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-2 mb-6 text-sm text-text-2">
          {closed ? "AimStrat isn't open to everyone yet: only invited addresses can create an account." : "Free to start, no card needed."}{" "}
          Already have one?{" "}
          <Link href="/sign-in" className="font-semibold text-accent">
            Sign in
          </Link>
        </p>
        <SignUpForm
          discord={discordEnabled}
          email={emailSignInWorks}
          minPassword={MIN_PASSWORD}
          minAge={config.MIN_AGE}
          devOutbox={!isProduction && config.EMAIL_DRIVER === "console"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
