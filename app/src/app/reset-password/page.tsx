import Link from "next/link";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import { MIN_PASSWORD } from "@/lib/auth";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  const t = typeof token === "string" ? token : "";
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-sm flex-1 px-4 py-16">
        <h1 className="text-3xl font-bold tracking-tight">Choose a new password</h1>
        {error || !t ? (
          <p className="mt-4 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-danger" role="alert">
            That reset link has expired or was already used.{" "}
            <Link href="/forgot-password" className="text-accent">
              Ask for a new one
            </Link>
            .
          </p>
        ) : (
          <div className="mt-6">
            <ResetForm token={t} minPassword={MIN_PASSWORD} />
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
