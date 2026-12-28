import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, type LegalSection } from "@/components/LegalPage";
import { config } from "@/lib/config";
import { operatorName } from "@/lib/legal";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Privacy" };

/*
 * The privacy policy, in plain words. Keep it true to what the code does: what is stored
 * (src/lib/db/schema.ts), who processes it, how long it is kept (CLIP_RETENTION_DAYS,
 * BACKUP_KEEP_DAYS), and the training opt-in. Update LEGAL_UPDATED (src/lib/legal.ts) with any change.
 */
export default async function PrivacyPage() {
  await connection(); // built per visit: the wording follows the server's settings, not the build machine's
  const days = config.CLIP_RETENTION_DAYS;
  const sections: LegalSection[] = [
    [
      "What we keep",
      <>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b className="text-text">Your account:</b> your email address and name. If you set a password, only a scrambled form of it
            (a hash), never the password itself. If you sign in with Discord: your Discord user ID, name, profile picture, the email address
            on your Discord account, and the sign-in tokens Discord gives us.
          </li>
          <li>
            <b className="text-text">Your profile, if you fill it in:</b> your Riot ID, region, rank, peak rank, role, the agents you main
            and your goal. Only you see it. It doesn&apos;t change how a clip is read.
          </li>
          <li>
            <b className="text-text">Your plan:</b> which plan you&apos;re on and until when. If you pay, the payment provider keeps your card
            details; we keep only what&apos;s needed to match the payment to your account.
          </li>
          <li>
            <b className="text-text">Signed-in devices:</b> for each device you&apos;re signed in on, its IP address and browser, for as
            long as the sign-in lasts (up to 30 days).
          </li>
          <li>
            <b className="text-text">Your clips:</b> the videos you upload, their file names, sizes, length and resolution, the
            analysis of each clip, and any misread reports you send us.
          </li>
          <li>
            <b className="text-text">Your settings:</b> whether you want emails, and whether you allow training use.
          </li>
          <li>
            <b className="text-text">To stop abuse:</b> how many sign-in links an address or a visitor asked for recently (kept in
            memory for up to an hour), and error logs on our server.
          </li>
        </ul>
        <p>
          Nothing from your game, your PC or your Riot account: AimStrat only ever sees the videos you upload. There are no adverts and
          no tracking or analytics scripts. The only cookies are the ones that sign you in; your browser also remembers unfinished uploads
          so they can resume.
        </p>
      </>,
    ],
    [
      "What it's for",
      <ul key="why" className="list-disc space-y-1 pl-5">
        <li>signing you in, analysing your clips and showing you the results;</li>
        <li>emails: sign-in links, and a note when a report is ready (you can turn those off in Settings);</li>
        <li>keeping AimStrat working and fair: the monthly limits, and finding faults;</li>
        <li>improving the engine, only if you allow it (below).</li>
      </ul>,
    ],
    [
      "Who handles it for us",
      <>
        <p>We don&apos;t sell your data or share it for advertising. These services handle it on our behalf, only to run AimStrat:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b className="text-text">netcup:</b> the server where your account, clips and analyses are stored.
          </li>
          <li>
            <b className="text-text">Modal:</b> the cloud GPUs that analyse clips, in the United States. Each clip is copied there for
            its analysis and deleted from there as soon as it&apos;s done.
          </li>
          <li>
            <b className="text-text">Cloudflare:</b> sits in front of the site and passes the traffic through, so it sees your IP
            address.
          </li>
          <li>
            <b className="text-text">Resend:</b> sends our emails, so it gets your email address and the email.
          </li>
          <li>
            <b className="text-text">Discord:</b> only if you choose to sign in with it.
          </li>
          <li>
            <b className="text-text">Stripe (and its Link checkout):</b> only if you pay. It takes the payment and your card details,
            {config.STRIPE_MANAGED_PAYMENTS ? " sells the subscription to you as the seller of record, handles sales tax and receipts," : ""}{" "}
            and gets your email address and the plan you chose. We never see your card number.
          </li>
        </ul>
      </>,
    ],
    [
      "Who can see your clips",
      <p key="see">
        You. Clips are stored privately and shown to you through links that expire after a few hours. People at AimStrat look at a
        clip only when you report a misread in it, when you ask us for help with it, or when it&apos;s needed to fix a fault.
      </p>,
    ],
    [
      "How long we keep it",
      <ul key="long" className="list-disc space-y-1 pl-5">
        <li>Videos: deleted {days} days after upload, or as soon as you delete them.</li>
        <li>Analyses, reports and misread reports: until you delete them or your account.</li>
        <li>Your account: until you delete it in Settings.</li>
        <li>Uploads that never finish: removed after a day.</li>
        <li>
          Backups of our database (accounts, analyses and reports, not videos): kept {config.BACKUP_KEEP_DAYS} days, so something you
          delete is gone from every copy after that.
        </li>
      </ul>,
    ],
    [
      "Improving the engine",
      <>
        <p>
          Your clips are used to improve AimStrat&apos;s engine only if you turn that on in Settings. It&apos;s off unless you choose it, and
          you can turn it off at any time.
        </p>
        <p>
          If you report a fight the engine misread, we keep your report (the moment and what you wrote) and look at that moment of the
          clip to find what went wrong. A report is used to train the engine only if you allow training use, and only once we&apos;ve
          checked it. While it waits or is used, its clip may be kept past the {days} days; turning training use off, or deleting the
          clip, ends that.
        </p>
      </>,
    ],
    [
      "Your choices",
      <>
        <p>
          Delete any clip from its page, or your whole account from{" "}
          <Link href="/settings" className="text-accent">
            Settings
          </Link>
          : it&apos;s immediate and can&apos;t be undone. To get a copy of your data, or to correct it, write to <ContactLine />.
        </p>
        <p>
          Depending on where you live (for example in the EU or the UK), you have the right to access, correct and delete your data, to
          object to how it&apos;s used, and to complain to your data protection authority.
        </p>
      </>,
    ],
    [
      "Children",
      <p key="kids">
        AimStrat is for players aged {config.MIN_AGE} and over. If you think a younger child has signed up, write to <ContactLine /> and
        we&apos;ll delete the account.
      </p>,
    ],
    [
      "Changes",
      <p key="changes">
        If we change this policy, the date at the top changes; if a change matters, we&apos;ll tell signed-up players by email first.
      </p>,
    ],
  ];
  return (
    <LegalPage
      title="Privacy"
      intro={
        <p>
          What {operatorName === "AimStrat" ? "AimStrat" : `${operatorName} (AimStrat)`} keeps about you, why, and for how long. Questions:{" "}
          <ContactLine />.
        </p>
      }
      sections={sections}
    />
  );
}
