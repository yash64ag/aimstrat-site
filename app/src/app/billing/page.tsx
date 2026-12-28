import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { planInfo, subscriptionFor, type SubscriptionInfo } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { checkoutOpen, stripeConfigured, SWITCH_NOTE } from "@/lib/stripe";
import { clipCount, dayAndMonth, usageFor } from "@/lib/usage";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

const fullDate = (d: Date) => `${dayAndMonth(d)} ${d.getUTCFullYear()}`;

/** One line on where the plan stands: renewing, cancelled, a failed payment, or given by AimStrat. */
function standing(sub: SubscriptionInfo): { text: string; warn: boolean } {
  const until = sub.periodEnd ? fullDate(sub.periodEnd) : null;
  if (sub.source === "granted") return { text: `Given to you by AimStrat${until ? ` · until ${until}` : ""}`, warn: false };
  if (sub.status === "past_due") return { text: "Your last payment didn't go through. Update your card in Manage billing to keep your plan.", warn: true };
  if (sub.status === "canceled") return { text: `Cancelled · your plan stays on until ${until ?? "the end of the period"}, then moves to Free`, warn: false };
  return { text: until ? `Renews on ${until}` : "Active", warn: false };
}

/** Billing: the player's plan, this month's clips, and Stripe's portal for card, invoices and cancelling. */
export default async function BillingPage({ searchParams }: PageProps<"/billing">) {
  const user = await currentUser();
  const { checkout, problem } = await searchParams;
  const usage = user ? await usageFor(user) : null;
  const sub = user ? await subscriptionFor(user.id) : null;
  const plan = planInfo(usage?.plan ?? "free");
  const paying = Boolean(sub?.providerCustomerId) && stripeConfigured();
  const line = sub && plan.id !== "free" ? standing(sub) : null;
  return (
    <Page>
      <PageHead label="Account" title="Billing" />
      {!user && <PreviewBanner>This is where you see your plan and clips once you&apos;re signed in.</PreviewBanner>}
      <div className="grid max-w-3xl gap-4">
        {checkout === "done" && (
          <p className="rounded-lg border border-accent/40 bg-accent-soft px-4 py-3 text-sm" role="status" data-testid="checkout-done">
            Thanks! {plan.id === "free" ? "Your plan turns on in a few seconds: refresh this page if it hasn't yet." : `You're on ${plan.name}.`}
          </p>
        )}
        {typeof problem === "string" && (
          <p className="rounded-lg border border-danger/40 bg-surface px-4 py-3 text-sm text-danger" role="alert">
            {problem}
          </p>
        )}
        <div className="rounded-xl border border-line bg-surface p-6" data-testid="billing-plan">
          <div className="text-sm text-text-3">Your plan</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-bold">{plan.name}</span>
          </div>
          <p className="mt-2 text-text-2" data-testid="billing-usage">
            {!usage
              ? `${clipCount(plan.clipsPerMonth)} a month`
              : Number.isFinite(usage.limit)
                ? `${usage.used} of ${clipCount(usage.limit)} used this month · more on ${dayAndMonth(usage.resetsOn)}`
                : `${clipCount(usage.used)} this month · no limit while AimStrat is invite-only`}
          </p>
          {line && (
            <p className={`mt-1 text-sm ${line.warn ? "text-danger" : "text-text-3"}`} data-testid="billing-standing">
              {line.text}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/pricing" className="rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink">
              {plan.id === "free" ? "See paid plans" : "Compare plans"}
            </Link>
            {paying && (
              <form action="/api/billing/portal" method="post">
                <button type="submit" className="rounded-lg border border-line px-5 py-2.5 font-bold hover:bg-surface-2" data-testid="manage-billing">
                  Manage billing
                </button>
              </form>
            )}
          </div>
          {!checkoutOpen() && plan.id === "free" && <p className="mt-3 text-sm text-text-3">Paid plans can&apos;t be bought yet: they open soon.</p>}
        </div>
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="font-semibold">Card, invoices, switching plan and cancelling</div>
          <p className="mt-1 text-text-2">
            {paying
              ? `All in Manage billing, on Stripe's secure page. ${SWITCH_NOTE} Cancelling keeps your plan until the end of the period you've paid for.`
              : "Once you pay for a plan, Manage billing appears here. Payments are taken by Stripe: AimStrat never sees your card number."}
          </p>
        </div>
      </div>
    </Page>
  );
}
