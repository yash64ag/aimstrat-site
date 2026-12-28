import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site";
import { contactEmail, LEGAL_UPDATED } from "@/lib/legal";

export type LegalSection = [heading: string, body: React.ReactNode];

/** A legal page in plain words: a narrow column of short sections. */
export function LegalPage({ title, intro, sections }: { title: string; intro: React.ReactNode; sections: LegalSection[] }) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-16">
        <div className="text-sm font-semibold text-accent">Legal</div>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-text-3">Last updated {LEGAL_UPDATED}</p>
        <div className="mt-4 text-text-2">{intro}</div>
        <div className="mt-8 space-y-7 leading-relaxed text-text-2">
          {sections.map(([h, body]) => (
            <section key={h}>
              <h2 className="mb-1.5 font-semibold text-text">{h}</h2>
              <div className="space-y-2">{body}</div>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

/** "email us at x" or "use the Contact page" until CONTACT_EMAIL is set. */
export function ContactLine() {
  return contactEmail ? (
    <a href={`mailto:${contactEmail}`} className="text-accent">
      {contactEmail}
    </a>
  ) : (
    <Link href="/contact" className="text-accent">
      the Contact page
    </Link>
  );
}
