"use client";

import Link from "next/link";
import { Dialog } from "@/components/Dialog";

/** What the out-of-uploads message needs to know (built on the server: usage.ts, outOfClipsInfo). */
export type OutOfClipsInfo = {
  planName: string;
  limit: number;
  /** "1 February": when the month's clips come back. */
  resets: string;
  /** The site's Free clips for the month are used up (not the player's own). */
  siteFull: boolean;
  /** The plan above the player's, if there is one. */
  next: { name: string; clips: number } | null;
};

function words(i: OutOfClipsInfo) {
  if (i.siteFull) {
    return {
      title: "Free uploads are full this month",
      text: `AimStrat has analysed all the Free clips it can this month. Upgrade your plan to keep analysing now, or Free uploads open again on ${i.resets}.`,
    };
  }
  if (!i.next) {
    return {
      title: "You've used this month's clips",
      text: `You've used all ${i.limit} clips on the ${i.planName} plan this month. You get ${i.limit} more on ${i.resets}.`,
    };
  }
  return {
    title: "You've run out of uploads",
    text: `You've used all ${i.limit} clips on the ${i.planName} plan this month. Upgrade your plan to continue analysing: ${i.next.name} has ${i.next.clips} clips a month. Or get ${i.limit} more on ${i.resets}.`,
  };
}

/** The message itself: a full meter, what happened, and the way on. */
function Message({ info, secondary }: { info: OutOfClipsInfo; secondary: React.ReactNode }) {
  const w = words(info);
  const upgrade = info.siteFull || info.next;
  return (
    <div className="relative overflow-hidden">
      <div className="phase-glow absolute inset-0 opacity-60" aria-hidden />
      <div className="relative p-6 sm:p-7">
        {!info.siteFull && (
          <div className="mb-5">
            <div className="mb-1.5 flex items-baseline justify-between text-xs text-text-3 tabular">
              <span>{info.planName} plan · this month</span>
              <span>
                <b className="text-text">{info.limit}</b> of {info.limit} clips used
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full w-full rounded-full bg-warn" />
            </div>
          </div>
        )}
        <h2 className="text-xl font-bold tracking-tight">{w.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-text-2">{w.text}</p>
        <p className="mt-2 text-sm text-text-3">Your reports and clips stay in My reports.</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {upgrade && (
            <Link href="/pricing" className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink hover:opacity-90" data-testid="upgrade-plan">
              Upgrade plan
            </Link>
          )}
          {secondary}
        </div>
      </div>
    </div>
  );
}

/** On the upload page when the month's clips are already used: in place of the drop box. */
export function OutOfClipsCard({ info }: { info: OutOfClipsInfo }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface" data-testid="upload-paused">
      <Message
        info={info}
        secondary={
          <Link href="/reports" className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:bg-surface-2">
            My reports
          </Link>
        }
      />
    </div>
  );
}

/** When a player adds more clips than they have left (or the server says they're out). */
export function OutOfClipsDialog({ info, onClose }: { info: OutOfClipsInfo; onClose: () => void }) {
  return (
    <Dialog label="Out of uploads" onClose={onClose} size="md">
      <div data-testid="out-of-clips">
        <Message
          info={info}
          secondary={
            <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:bg-surface-2">
              {info.siteFull || info.next ? "Not now" : "OK"}
            </button>
          }
        />
      </div>
    </Dialog>
  );
}
