import type { Metadata } from "next";
import { Page, PageHead } from "@/components/site";
import { BILLING_FAQ, Faq, Plans } from "@/components/sections";

export const metadata: Metadata = { title: "Upgrade plan" };

const ROWS: [string, string, string, string][] = [
  ["Clips", "X to try", "XX / month", "XX / month"],
  ["Max clip length", "XX s", "XX s", "XX s"],
  ["Full analysis of every fight", "✓", "✓", "✓"],
  ["Gap graph synced to your clip", "✓", "✓", "✓"],
  ["What to work on, per clip", "✓", "✓", "✓"],
  ["My aim: top issues across clips", "–", "✓", "✓"],
  ["Progress over time", "–", "✓", "✓"],
  ["Practice plan (soon)", "–", "✓", "✓"],
  ["Compare clips (soon)", "–", "–", "✓"],
  ["Queue", "Standard", "Faster", "Fastest"],
];

export default function PricingPage() {
  return (
    <Page>
      <PageHead label="Upgrade plan" title="Pick your plan">
        Start free. Upgrade when you want My aim, progress tracking and more clips.
      </PageHead>
      <Plans />
      <section className="mt-16">
        <h2 className="mb-4 text-2xl font-bold tracking-tight">Compare plans</h2>
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-surface-2 text-text-3">
              <tr>
                <th className="px-4 py-3 font-medium">Feature</th>
                <th className="px-4 py-3 font-medium">Free</th>
                <th className="px-4 py-3 font-medium text-accent">Pro</th>
                <th className="px-4 py-3 font-medium">Elite</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r[0]} className="border-t border-line">
                  {r.map((c, i) => (
                    <td key={i} className={`px-4 py-3 ${i === 0 ? "text-text" : "text-text-2"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-16">
        <h2 className="mb-4 text-2xl font-bold tracking-tight">Billing questions</h2>
        <Faq items={BILLING_FAQ} />
      </section>
    </Page>
  );
}
