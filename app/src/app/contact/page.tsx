import type { Metadata } from "next";
import { Page, PageHead, Soon } from "@/components/site";
import { contactEmail } from "@/lib/legal";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  await connection(); // built per visit: the wording follows the server's settings, not the build machine's
  return (
    <Page>
      <PageHead label="Help" title="Contact">
        Questions, bugs, or a clip the engine got wrong? Reach out.
      </PageHead>
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-6">
          <div className="font-semibold">Email</div>
          {contactEmail ? (
            <a href={`mailto:${contactEmail}`} className="mt-1 block text-accent">
              {contactEmail}
            </a>
          ) : (
            <p className="mt-1 text-text-2">An email address is coming soon. Until then, report a misread from the clip itself.</p>
          )}
        </div>
        <div id="discord" className="scroll-mt-20 rounded-xl border border-line bg-surface p-6">
          <div className="flex items-center gap-2 font-semibold">
            Discord server <Soon />
          </div>
          <p className="mt-1 text-text-2">A community server for feedback and updates. Invite link coming soon.</p>
        </div>
      </div>
    </Page>
  );
}
