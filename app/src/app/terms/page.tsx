import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, type LegalSection } from "@/components/LegalPage";
import { config } from "@/lib/config";
import { checkoutOpen, SWITCH_NOTE } from "@/lib/stripe";
import { operatorName } from "@/lib/legal";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Terms" };

/*
 * The Terms of Service, in plain words. Who runs AimStrat, the contact address, the minimum age
 * and the governing law come from settings (OPERATOR_NAME, CONTACT_EMAIL, MIN_AGE, GOVERNING_LAW).
 * Paid plans get their own section once checkout is open (PAID_PLANS and Stripe set). A lawyer's look is wise.
 */
export default async function TermsPage() {
  await connection(); // built per visit: the wording follows the server's settings, not the build machine's
  const we = operatorName === "AimStrat" ? "AimStrat" : `${operatorName}, who runs AimStrat`;
  const sections: LegalSection[] = [
    [
      "Who we are",
      <p key="who">
        AimStrat (aimstrat.app) analyses the aim in Valorant clips you upload. It is run by {we} (&quot;we&quot;, &quot;us&quot;). To reach us,
        use <ContactLine />.
      </p>,
    ],
    [
      "What the analysis is",
      <>
        <p>
          The engine reads your clip automatically and can misread it: today it finds about 3 in 4 of the aim moves a person marks on the
          same clip, and we keep improving it. Treat what it says as coaching feedback, not as a guarantee.
        </p>
        <p>
          The Free plan includes {config.MONTHLY_CLIP_LIMIT} clips a month; paid plans include more (see Plans). When many players use
          the Free plan at once, Free uploads can pause until the next month. Features may change as we improve AimStrat; if a change
          takes away something you paid for, we&apos;ll tell you first.
        </p>
      </>,
    ],
    [
      "Who can use it",
      <>
        <p>
          You must be at least {config.MIN_AGE} years old. If you&apos;re under the age at which you can agree to a contract where you
          live, you need a parent&apos;s or guardian&apos;s permission.
        </p>
        <p>
          One account per person. You sign in with an emailed link or with Discord: keep access to that email or Discord account
          safe, since anyone who has it can sign in as you.
        </p>
      </>,
    ],
    [
      "Your clips",
      <>
        <p>
          Only upload clips you have the right to share: your own gameplay, or clips whose owner agreed. You keep all rights to your
          clips.
        </p>
        <p>
          You allow us to store and process your clips so AimStrat can analyse them and show you the results. We use them to improve
          the engine only if you turn that on in Settings (see{" "}
          <Link href="/privacy" className="text-accent">
            Privacy
          </Link>
          ). Videos are deleted after {config.CLIP_RETENTION_DAYS} days, or when you delete them.
        </p>
      </>,
    ],
    [
      "Fair use",
      <>
        <p>Don&apos;t:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>make several accounts, or automate uploads, to get around the limits;</li>
          <li>upload anything that isn&apos;t a game clip, or anything illegal;</li>
          <li>try to break, overload or get into the site or the analysis servers;</li>
          <li>copy, resell or try to rebuild the engine from its results.</li>
        </ul>
        <p>We may suspend or close an account that does, and remove what it uploaded.</p>
      </>,
    ],
    ...(checkoutOpen()
      ? ([
          [
            "Plans and payments",
            <>
              <p>
                Paid plans renew automatically every month or year, at the price shown when you subscribed, until you cancel.{" "}
                {config.STRIPE_MANAGED_PAYMENTS
                  ? "Payments go through Link, Stripe's checkout, which sells the subscription to you as the seller of record and handles the payment, sales tax and receipts under its own terms."
                  : "Payments are taken by Stripe."}{" "}
                We never see your card number.
              </p>
              <p>
                You can cancel at any time from Billing. Your plan stays on until the end of the period you&apos;ve paid for, and you
                won&apos;t be charged again. {SWITCH_NOTE} A price change on our plans page doesn&apos;t change what you pay: you keep the price you
                subscribed at.
              </p>
              <p>
                Your plan starts as soon as you pay. Payments aren&apos;t refunded, including for a period you cancel partway through,
                except where the law where you live requires a refund. Try AimStrat on the Free plan first.
              </p>
            </>,
          ],
        ] as LegalSection[])
      : []),
    [
      "Ending",
      <p key="end">
        You can delete your account at any time in Settings: your clips, analyses and reports are deleted with it. We may end or
        change AimStrat; if we close it, we&apos;ll tell signed-up players by email first when we can.
      </p>,
    ],
    [
      "Valorant",
      <p key="riot">
        AimStrat isn&apos;t affiliated with or endorsed by Riot Games. VALORANT is a trademark of Riot Games, Inc. AimStrat only reads
        the videos you upload; it never touches the game, your PC or your Riot account.
      </p>,
    ],
    [
      "Responsibility",
      <p key="liab">
        AimStrat is provided as it is. As far as the law allows, we aren&apos;t responsible for indirect losses, or for
        decisions you make based on an analysis. Nothing here limits rights you have by law that can&apos;t be limited.
      </p>,
    ],
    [
      "Changes",
      <p key="changes">
        We may update these terms. The date at the top changes when we do; if a change matters, we&apos;ll tell signed-up players by email
        before it applies. Using AimStrat after that means you accept the new terms.
      </p>,
    ],
    ...(config.GOVERNING_LAW
      ? ([["Law", <p key="law">These terms follow the laws of {config.GOVERNING_LAW}.</p>]] as LegalSection[])
      : []),
  ];
  return (
    <LegalPage
      title="Terms of Service"
      intro={<p>The rules for using AimStrat, in plain words. By signing in, you agree to them.</p>}
      sections={sections}
    />
  );
}
