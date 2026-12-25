"use client";

import Link from "next/link";
import { useState } from "react";

/*
 * Pricing plans. Every number is a placeholder (XX) until the owner sets prices; checkout
 * (Stripe) is not connected yet, so the paid buttons say so instead of taking payment.
 */
const PLANS = [
  {
    name: "Free",
    monthly: "$0",
    yearly: "$0",
    blurb: "Try it on your own clips.",
    features: ["X clips to try", "Full analysis of every fight", "Gap graph synced to your clip", "What to work on, per clip"],
    cta: { label: "Start free", href: "/sign-in" },
    highlight: false,
  },
  {
    name: "Pro",
    monthly: "$XX",
    yearly: "$XX",
    blurb: "For players grinding to rank up.",
    features: ["XX clips a month", "Everything in Free", "My aim: top issues across all clips", "Progress over time", "Practice plan for your weak spots (soon)", "Faster queue"],
    cta: null,
    highlight: true,
  },
  {
    name: "Elite",
    monthly: "$XX",
    yearly: "$XX",
    blurb: "For serious competitive players.",
    features: ["XX clips a month", "Everything in Pro", "Longer clips (up to XX s)", "Compare clips side by side (soon)", "First access to new features"],
    cta: null,
    highlight: false,
  },
];

export function PlanCards() {
  const [yearly, setYearly] = useState(false);
  return (
    <div>
      <div className="mb-6 inline-flex rounded-lg border border-line p-1 text-sm" role="group" aria-label="Billing period">
        {[
          ["Monthly", false],
          ["Yearly · save XX%", true],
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
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => (
          <div
            key={p.name}
            className={`flex flex-col rounded-2xl border p-6 ${p.highlight ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold">{p.name}</span>
              {p.highlight && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">Most popular</span>}
            </div>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-bold">{yearly ? p.yearly : p.monthly}</span>
              <span className="text-text-3">{p.name === "Free" ? "" : yearly ? "/ year" : "/ month"}</span>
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
            {p.cta ? (
              <Link href={p.cta.href} className="mt-6 rounded-lg border border-line py-2.5 text-center font-bold hover:bg-surface-2">
                {p.cta.label}
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className={`mt-6 rounded-lg py-2.5 font-bold opacity-70 ${p.highlight ? "bg-accent text-accent-ink" : "border border-line"}`}
                title="Checkout opens soon"
              >
                Get {p.name} · checkout soon
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-text-3">Prices are placeholders. Payments by card through Stripe.</p>
    </div>
  );
}
