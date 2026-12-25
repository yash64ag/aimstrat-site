import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead, PreviewBanner, Soon } from "@/components/site";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

/** Billing: placeholders until Stripe is connected. */
export default async function BillingPage() {
  const user = await currentUser();
  return (
    <Page>
      <PageHead label="Account" title="Billing" />
      {!user && <PreviewBanner>This is where you manage your plan once you&apos;re signed in.</PreviewBanner>}
      <div className="grid max-w-3xl gap-4">
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="text-sm text-text-3">Current plan</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-bold">Free</span>
            <span className="text-text-2">X of X clips used</span>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/pricing" className="rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink">
              Upgrade
            </Link>
            <button type="button" disabled className="rounded-lg border border-line px-5 py-2.5 font-bold opacity-60">
              Cancel plan
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="flex items-center gap-2 font-semibold">
            Payment method <Soon />
          </div>
          <p className="mt-1 text-text-2">Card details are handled by Stripe. AimStrat never sees your card number.</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="flex items-center gap-2 font-semibold">
            Invoices <Soon />
          </div>
          <p className="mt-1 text-text-3">No invoices yet.</p>
        </div>
      </div>
    </Page>
  );
}
