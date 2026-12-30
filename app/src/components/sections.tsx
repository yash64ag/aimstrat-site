import Link from "next/link";
import { config } from "@/lib/config";
import { PlanCards } from "./PlanCards";
import { planFor, plans } from "@/lib/plans";
import { CHECKOUT_NOTE, checkoutOpen, SWITCH_NOTE } from "@/lib/stripe";
import { currentUser } from "@/lib/session";

export function Tile({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="text-lg font-semibold">{title}</div>
      <div className="mt-1 text-text-2">{children}</div>
    </div>
  );
}

export function Dot() {
  return <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />;
}

/** What makes a good clip. The bitrate is filled in from the owner's best test clips. */
export function ClipGuide() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="rounded-xl border border-accent/40 bg-surface p-6">
        <div className="text-sm font-semibold text-accent">For the best evaluation</div>
        <p className="mt-2 text-2xl font-bold">1080p · 60 fps · 6 Mbps or more</p>
        <p className="mt-2 text-text-2">
          That&apos;s the quality of our best training clips. Lower quality is fine, but blurry clips get misread more
          often, mostly small enemies far away.
        </p>
        <p className="mt-2 text-sm text-text-3">
          Where to set it: the bitrate (or &ldquo;quality&rdquo;) setting of your recorder, in OBS, Medal, Outplayed or
          NVIDIA / AMD replay.
        </p>
      </div>
      <ul className="space-y-2 text-text-2">
        {[
          "Your own first-person view",
          "MP4 or MOV",
          `Just the fights: trim out walking, buying and waiting, but keep about 2 seconds before each fight starts (max ${config.MAX_CLIP_SECONDS} s a clip)`,
          "OBS, Medal, Outplayed, NVIDIA or AMD replay",
          "Recording in OBS as MKV? File → Remux Recordings makes an MP4",
          "Avoid: spectator views, big facecam overlays, stream compilations",
        ].map((t) => (
          <li key={t} className="flex gap-2">
            <Dot />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

const FAQ: [string, React.ReactNode][] = [
  ["Which games work?", "Valorant for now. More shooters later."],
  ["Do I need to install anything?", "No. Record a clip with what you already use and upload it. Nothing runs next to the game, so there's no anti-cheat risk."],
  ["How long does an analysis take?", "Usually a few minutes. You get an email when it's ready."],
  ["Will it tell me what sensitivity to use?", "No, never. AimStrat reads what your crosshair does, not your settings."],
  ["Does it grade my shots?", "No. Headshots come from where your crosshair goes, so that's what it measures."],
  ["How accurate is it?", "Not perfect yet: it currently finds about 3 in 4 of the aim moves a person marks on the same clip, and it's improving. You can report any fight it misread."],
  ["What happens to my clips?", <>Private to you. Videos are deleted after {config.CLIP_RETENTION_DAYS} days, or right away if you ask. Never used for training unless you say yes. <Link href="/privacy" className="text-accent">Privacy</Link></>],
  ["Is there a free plan?", `Yes: ${config.MONTHLY_CLIP_LIMIT} clips a month, with no card needed. Paid plans add more clips and more of your history.`],
];

export function Faq({ items = FAQ }: { items?: [string, React.ReactNode][] }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
      {items.map(([q, a]) => (
        <details key={q} className="group bg-surface">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
            {q}
            <span className="text-xl text-text-3 transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <div className="px-5 pb-4 text-text-2">{a}</div>
        </details>
      ))}
    </div>
  );
}

const WHAT_COUNTS: [string, React.ReactNode] = [
  "What counts as a clip?",
  `One uploaded video, up to ${config.MAX_CLIP_SECONDS} seconds. Clips that fail the checks (too short, too low a resolution…) or that the engine can't read don't count.`,
];

/** Questions about plans: only what's decided and built (paying, cancelling and refunds once checkout is open). */
export const BILLING_FAQ: [string, React.ReactNode][] = [
  WHAT_COUNTS,
  ["What happens when I've used my clips?", "Uploads pause until the 1st of next month (UTC), or until you move to a bigger plan. Your reports and analyses stay."],
  ["Do unused clips roll over?", "No. Each month starts fresh on the 1st."],
  ...(checkoutOpen()
    ? ([
        ["How do I pay?", "By card at checkout. AimStrat never sees your card number."],
        ["Can I cancel anytime?", "Yes, from Billing. You keep your plan until the end of the period you paid for, and you won't be charged again."],
        ["Can I switch plan?", `Yes, from Billing. ${SWITCH_NOTE}`],
        ["Can I get a refund?", "No: payments aren't refunded, except where the law where you live requires it. The Free plan is there to try AimStrat on your own clips first."],
        ["Is there a free trial?", `The Free plan is the trial: ${config.MONTHLY_CLIP_LIMIT} clips a month, every fight read in full, for as long as you like.`],
      ] as [string, React.ReactNode][])
    : []),
  ["Why are there limits?", "Every clip is analysed on a cloud GPU, which costs money. Limits keep the Free plan possible."],
];

/** The plans (src/lib/plans.ts), with the player's current plan marked when signed in. */
export async function Plans() {
  const user = await currentUser();
  const current = user ? await planFor(user.id) : undefined;
  const open = checkoutOpen();
  return (
    <>
      <PlanCards plans={plans()} checkout={open} current={current} signedIn={Boolean(user)} />
      {open && (
        <p className="mt-4 max-w-3xl text-sm text-text-3" data-testid="checkout-note">
          {CHECKOUT_NOTE}{" "}
          <Link href="/terms" className="underline">
            Terms
          </Link>
        </p>
      )}
    </>
  );
}
