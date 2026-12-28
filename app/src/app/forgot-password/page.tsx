import Link from "next/link";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import { config, isProduction } from "@/lib/config";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Reset your password</h1>
        <p className="mt-2 mb-6 text-sm text-text-2">
          We&apos;ll email you a link to choose a new one. Signed up with Discord or an email link? This also lets you add a password.{" "}
          <Link href="/sign-in" className="text-accent">
            Back to sign in
          </Link>
        </p>
        <ForgotForm devOutbox={!isProduction && config.EMAIL_DRIVER === "console"} />
      </main>
      <SiteFooter />
    </>
  );
}
