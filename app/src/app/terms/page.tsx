import type { Metadata } from "next";
import { Page, PageHead } from "@/components/site";

export const metadata: Metadata = { title: "Terms" };

/** Placeholder: the real Terms of Service are written before AimStrat takes payments. */
export default function TermsPage() {
  return (
    <Page>
      <PageHead label="Legal" title="Terms of Service">
        Placeholder. The full terms will be published before AimStrat opens and takes payments.
      </PageHead>
      <div className="max-w-2xl space-y-6 text-text-2">
        {[
          ["Using AimStrat", "Placeholder: who can use it, accounts, acceptable use."],
          ["Your clips", "Placeholder: you keep the rights to your clips; AimStrat processes them only to analyse them, and to improve the engine only if you opt in."],
          ["Plans and payments", "Placeholder: billing periods, renewals, cancellation, refunds."],
          ["The analysis", "Placeholder: the engine is in beta and can be wrong; it's coaching feedback, not a guarantee."],
          ["Contact", "Placeholder: how to reach AimStrat."],
        ].map(([h, p]) => (
          <section key={h}>
            <h2 className="mb-1 font-semibold text-text">{h}</h2>
            <p>{p}</p>
          </section>
        ))}
      </div>
    </Page>
  );
}
