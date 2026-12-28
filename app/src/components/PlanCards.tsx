"use client";

import Link from "next/link";
import { useState } from "react";
import type { Plan, PlanId } from "@/lib/plans";

/*
 * The plans (src/lib/plans.ts). A price not decided yet shows as "Price coming soon"; until checkout
 * is connected (PAID_PLANS) the paid buttons say so instead of taking payment.
 */

function savings(monthly: string | null, yearly: string | null): number | null {
  const m = Number(monthly?.replace(/[^0-9.]/g, ""));
  const y = Number(yearly?.replace(/[^0-9.]/g, ""));
  if (!m || !y) return null;
  const pct = Math.round((1 - y / (m * 12)) * 100);
  return pct > 0 ? pct : null;
}

export function PlanCards({ plans, checkout, current, signedIn }: { plans: Plan[]; checkout: boolean; current?: PlanId; signedIn: boolean }) {
  const [yearly, setYearly] = useState(false);
  const saves = plans.map((p) => savings(p.monthly, p.yearly)).filter((n): n is number => n !== null);
  const save = Math.max(0, ...saves);
  const saveLabel = save ? `Yearly · save ${new Set(saves).size > 1 ? "up to " : ""}${save}%` : "Yearly";
  const anyYearly = plans.some((p) => p.id !== "free" && p.yearly);
  return (
    <div>
      {anyYearly && (
        <div className="mb-6 inline-flex rounded-lg border border-line p-1 text-sm" role="group" aria-label="Billing period">
          {[
            ["Monthly", false],
            [saveLabel, true],
          ].map(([label, v]) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={yearly === v}
              onClick={() => setYearly(v as boolean)}
              className={`rounded-md px-4 py-1.5 font-semibold ${yearly === v ? "bg-text text-bg" : "text-text-2"}`}
            >
              {label as string}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3" data-testid="plan-cards">
        {plans.map((p) => {
          const shown = yearly ? p.yearly : p.monthly;
          const isCurrent = current === p.id;
          return (
            <div
              key={p.id}
              className={`flex flex-col rounded-2xl border p-6 ${p.highlight ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold">{p.name}</span>
                {isCurrent ? (
                  <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-bold">Your plan</span>
                ) : (
                  p.highlight && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">Most popular</span>
                )}
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                {shown ? (
                  <>
                    <span className="text-4xl font-bold">{shown}</span>
                    <span className="text-text-3">{p.id === "free" ? "" : yearly ? "/ year" : "/ month"}</span>
                  </>
                ) : (
                  <span className="text-xl font-semibold text-text-2">Price coming soon</span>
                )}
              </div>
              <p className="mt-1 text-text-2">{p.blurb}</p>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-accent" aria-hidden>
                      ✓
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              {p.id === "free" ? (
                <Link
                  href={signedIn ? "/upload" : "/sign-up"}
                  className="mt-6 rounded-lg border border-line py-2.5 text-center font-bold hover:bg-surface-2"
                >
                  {signedIn ? "Upload a clip" : "Start free"}
                </Link>
              ) : isCurrent ? (
                <Link href="/billing" className="mt-6 rounded-lg border border-line py-2.5 text-center font-bold hover:bg-surface-2">
                  Manage plan
                </Link>
              ) : checkout && shown && signedIn ? (
                <form action="/api/billing/checkout" method="post" className="mt-6 flex">
                  <input type="hidden" name="plan" value={p.id} />
                  <input type="hidden" name="period" value={yearly ? "yearly" : "monthly"} />
                  <button
                    type="submit"
                    className={`flex-1 rounded-lg py-2.5 font-bold ${p.highlight ? "bg-accent text-accent-ink" : "border border-line hover:bg-surface-2"}`}
                  >
                    {current && current !== "free" ? `Switch to ${p.name}` : `Get ${p.name}`}
                  </button>
                </form>
              ) : checkout && shown ? (
                <Link
                  href="/sign-up"
                  className={`mt-6 rounded-lg py-2.5 text-center font-bold ${p.highlight ? "bg-accent text-accent-ink" : "border border-line hover:bg-surface-2"}`}
                >
                  Get {p.name}
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`mt-6 rounded-lg py-2.5 font-bold opacity-70 ${p.highlight ? "bg-accent text-accent-ink" : "border border-line"}`}
                >
                  {p.name} · coming soon
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
