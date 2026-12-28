import type { Metadata } from "next";
import { Page, PageHead } from "@/components/site";
import { BILLING_FAQ, Faq, Plans } from "@/components/sections";
import { config } from "@/lib/config";
import { plans } from "@/lib/plans";

export const metadata: Metadata = { title: "Plans" };

export default function PricingPage() {
  const [free, pro, elite] = plans();
  const all = (v: string): [string, string, string] => [v, v, v];
  const rows: [string, string, string, string][] = [
    ["Clips a month", String(free.clipsPerMonth), String(pro.clipsPerMonth), String(elite.clipsPerMonth)],
    ["Longest clip", ...all(`${config.MAX_CLIP_SECONDS} s`)],
    ["Full analysis of every fight", ...all("✓")],
    ["Gap graph in step with your clip", ...all("✓")],
    ["Reports across several clips", ...all("✓")],
    ["Report a misread fight", ...all("✓")],
    ["My aim: top issues across all your clips", "–", "✓", "✓"],
    ["Progress over time", "–", "✓", "✓"],
    ["First access to new features", "–", "–", "✓"],
  ];
  return (
    <Page>
      <PageHead label="Plans" title="Start free. Upgrade for more clips.">
        Every plan reads every fight in full. Paid plans add clips and your history across them.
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
              {rows.map((r) => (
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
        <h2 className="mb-4 text-2xl font-bold tracking-tight">Questions</h2>
        <Faq items={BILLING_FAQ} />
      </section>
    </Page>
  );
}
