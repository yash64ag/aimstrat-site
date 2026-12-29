"use client";

import Link from "next/link";
import { useState } from "react";
import { DESCRIPTION_MAX, FEEDBACK_GROUPS } from "@/lib/feedback-kinds";

/** What the clip view needs to let a player report misreads (absent on the demo page). */
export type FeedbackSetup = {
  clipId: string;
  trainingOptIn: boolean;
  /** The player's earlier reports on this clip: a fight id, or null for a missed fight. */
  reported: { fightId: string | null; fromS: number }[];
};

export type Target = { kind: "fight"; fightId: string; index: number } | { kind: "missed"; at: number } | { kind: "moment"; at: number };

/**
 * The report form: for a fight the engine read, what's wrong with it (the same things the owner
 * corrected on the engine's training pages) and what really happened; for a fight it missed, what
 * happened at that moment. Reports go to the owner's review bank.
 */
export function MisreadForm({
  setup,
  target,
  onClose,
  onSent,
}: {
  setup: FeedbackSetup;
  target: Target;
  onClose: () => void;
  onSent: (r: { fightId: string | null; fromS: number }) => void;
}) {
  const [kinds, setKinds] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [allowTraining, setAllowTraining] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missed = target.kind === "missed";
  const atMoment = target.kind !== "fight"; // a moment of the video, not one fight

  const toggle = (code: string) => setKinds((k) => (k.includes(code) ? k.filter((x) => x !== code) : [...k, code]));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!atMoment && kinds.length === 0) return setError("Tick at least one thing that's wrong.");
    if ((atMoment || kinds.includes("other")) && description.trim().length < 3) return setError("Say what happened in the box.");
    setSending(true);
    try {
      const res = await fetch(`/api/clips/${setup.clipId}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target.kind === "fight"
            ? { fightId: target.fightId, kinds, description, allowTraining }
            : { at: target.at, kinds: [missed ? "missed_fight" : "moment_other"], description, allowTraining },
        ),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string };
        setError(b.error ?? "The report couldn't be sent. Try again.");
        return;
      }
      onSent(target.kind === "fight" ? { fightId: target.fightId, fromS: 0 } : { fightId: null, fromS: target.at });
    } catch {
      setError("The report couldn't be sent: check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={send} className="space-y-4 rounded-xl border border-line bg-surface-2 p-4" data-testid="misread-form">
      <div>
        <p className="font-semibold">
          {target.kind === "fight"
            ? `What did the engine get wrong in fight ${target.index}?`
            : missed
              ? `A fight the engine missed, at ${target.at.toFixed(1)} s`
              : `Something else the engine got wrong, at ${target.at.toFixed(1)} s`}
        </p>
        <p className="text-sm text-text-2">
          {target.kind === "fight"
            ? "Tick everything that applies, then say what really happened."
            : missed
              ? "Say what happened here: who you fought and roughly how long it lasted."
              : "Say what's wrong at this moment."}
        </p>
      </div>

      {!atMoment && (
        <div className="grid gap-4 sm:grid-cols-2">
          {FEEDBACK_GROUPS.map((g) => (
            <fieldset key={g.title} className="space-y-1.5">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-text-3">{g.title}</legend>
              {g.kinds.map((k) => (
                <label key={k.code} className="flex cursor-pointer gap-2 text-sm leading-snug">
                  <input
                    type="checkbox"
                    checked={kinds.includes(k.code)}
                    onChange={() => toggle(k.code)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                    data-kind={k.code}
                  />
                  <span>{k.label}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      )}

      <label className="block">
        <span className="text-sm font-medium">{atMoment ? "What happened here?" : "What actually happened?"}</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={DESCRIPTION_MAX}
          rows={3}
          placeholder={
            missed
              ? "e.g. An enemy peeked from the left and I flicked to them, but no fight shows here."
              : atMoment
                ? "e.g. The fight on the timeline ends before the enemy died."
                : "e.g. That was a Sova recon dart, not an enemy. / The flick ended on the head, not under it."
          }
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm placeholder:text-text-3"
          data-testid="misread-description"
        />
      </label>

      {setup.trainingOptIn ? (
        <p className="text-xs text-text-3">
          You allow AimStrat to use your clips to improve the engine (
          <Link href="/settings" className="underline">
            Settings
          </Link>
          ), so if we approve this report, this moment can help train it.
        </p>
      ) : (
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={allowTraining} onChange={(e) => setAllowTraining(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
          <span>
            Let AimStrat use my clips to improve the engine
            <span className="block text-xs text-text-3">
              The same switch as in Settings, where you can turn it off. Without it, we read your report but don&apos;t train on your
              clip.
            </span>
          </span>
        </label>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={sending}
          className="rounded-md bg-text px-3 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
          data-testid="misread-send"
        >
          {sending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={onClose} className="rounded-md border border-line px-3 py-1.5 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Under a fight's diagnosis: "Did the engine get this fight wrong?" and the form when opened. */
export function FightReportBox({
  setup,
  fight,
  reported,
  onSent,
  onOpen,
}: {
  setup: FeedbackSetup;
  fight: { id: string; index: number };
  reported: boolean;
  onSent: (r: { fightId: string | null; fromS: number }) => void;
  /** Called as the form opens (the clip view pauses the video, so the fight shown stays put). */
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
  if (open) {
    return (
      <MisreadForm
        key={fight.id}
        setup={setup}
        target={{ kind: "fight", fightId: fight.id, index: fight.index }}
        onClose={() => setOpen(false)}
        onSent={(r) => {
          setOpen(false);
          setThanks(true);
          onSent(r);
        }}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-line px-4 py-3 text-sm">
      <span className="text-text-2">
        {thanks || reported ? (
          <>
            <b className="text-accent">Reported.</b> Thanks: we look at every report, and approved ones help train the engine.
          </>
        ) : (
          <>Did the engine misread this fight?</>
        )}
      </span>
      <button
        type="button"
        onClick={() => {
          onOpen?.();
          setOpen(true);
        }}
        className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1 font-medium hover:bg-surface-2"
        data-testid="report-misread"
      >
        <span aria-hidden>⚑</span>
        {thanks || reported ? "Report something else" : "Report a misread"}
      </button>
    </div>
  );
}

/**
 * "Report a problem" at the current moment of the video: what kind of problem, then the matching
 * form. Fights under the playhead are offered first (a falsely flagged enemy is one of those), then a
 * fight the engine missed, then anything else. Follows the playhead while open.
 */
export function ProblemChooser({
  at,
  fights,
  onPick,
  onClose,
}: {
  at: number;
  fights: { id: string; index: number }[];
  onPick: (t: Target) => void;
  onClose: () => void;
}) {
  const choices: { key: string; title: string; text: string; target: Target; testId: string }[] = [
    ...fights.map((f) => ({
      key: f.id,
      title: `Something about fight ${f.index}`,
      text: "It isn't a real enemy, it's a teammate, the head is in the wrong place, a move is wrong, or the kill is wrong.",
      target: { kind: "fight" as const, fightId: f.id, index: f.index },
      testId: "problem-fight",
    })),
    {
      key: "missed",
      title: "A fight is missing here",
      text: "You fought someone at this moment, but no fight shows on the timeline.",
      target: { kind: "missed", at },
      testId: "problem-missed",
    },
    {
      key: "other",
      title: "Something else",
      text: "Anything else the analysis got wrong at this moment.",
      target: { kind: "moment", at },
      testId: "problem-other",
    },
  ];
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-4" data-testid="problem-chooser">
      <div>
        <p className="font-semibold">What did the analysis get wrong at {at.toFixed(1)} s?</p>
        <p className="text-sm text-text-2">Move the timeline to the moment it happens, then pick what&apos;s wrong.</p>
      </div>
      <div className="grid gap-2">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => onPick(c.target)}
            data-testid={c.testId}
            className="rounded-lg border border-line bg-surface px-3 py-2.5 text-left hover:border-text-3 hover:bg-bg"
          >
            <span className="block text-sm font-semibold">{c.title}</span>
            <span className="block text-xs text-text-3">{c.text}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} className="rounded-md border border-line px-3 py-1.5 text-sm">
        Cancel
      </button>
    </div>
  );
}
