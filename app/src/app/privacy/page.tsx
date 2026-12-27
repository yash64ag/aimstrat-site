import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site";
import { config } from "@/lib/config";

export const metadata: Metadata = { title: "Your clips and privacy" };

/** A plain-words summary of how clips are handled. The full privacy policy comes before launch. */
export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Your clips and privacy</h1>
        <p className="mt-3 text-text-2">
          A plain summary of what AimStrat does with your clips. The full privacy policy will be published before
          AimStrat opens.
        </p>
        <div className="mt-8 space-y-6 leading-relaxed text-text-2">
          <section>
            <h2 className="mb-1 font-semibold text-text">What we keep</h2>
            <p>
              Your email address (to sign you in), the clips you upload, and the analysis of each clip. Nothing from your
              game, your PC or your Riot account: AimStrat only ever sees the video you upload.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-text">For how long</h2>
            <p>
              Uploaded videos are deleted automatically {config.CLIP_RETENTION_DAYS} days after upload. The analysis of a
              clip stays until you delete it. Uploads that never finish are removed after a day.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-text">Who can see your clips</h2>
            <p>
              Only you. Clips are stored privately and shown to you through links that expire after a few hours. They
              are processed on our analysis servers and are never shared or made public.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-text">Improving the engine</h2>
            <p>
              Your clips are used to improve AimStrat&apos;s engine only if you turn that on in Settings. It is off unless
              you choose it, and you can turn it off at any time.
            </p>
            <p className="mt-2">
              If you report a fight the engine misread, we keep your report (the moment and what you wrote) and look at
              that moment of the clip to find what went wrong. A report is used to train the engine only if you allow
              training use, and only once we&apos;ve checked it. While it waits or is used, its clip may be kept past the{" "}
              {config.CLIP_RETENTION_DAYS} days; turning training use off, or deleting the clip, ends that.
            </p>
          </section>
          <section>
            <h2 className="mb-1 font-semibold text-text">Deleting</h2>
            <p>
              Delete any clip from its page, or your whole account from Settings. Deletion is immediate and can&apos;t be
              undone.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
