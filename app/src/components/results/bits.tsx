import { PHASE_INFO, type Phase } from "@/lib/engine/words";

/** A phase's name in a pill tinted with its colour (the name is always written: never colour alone). */
export function PhaseChip({ phase, numbered = false }: { phase: Phase; numbered?: boolean }) {
  const c = PHASE_INFO[phase].colour;
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium text-text"
      style={{ background: `color-mix(in oklab, ${c} 16%, transparent)`, borderColor: `color-mix(in oklab, ${c} 45%, transparent)` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} aria-hidden />
      {numbered ? `${PHASE_INFO[phase].n} · ${phase}` : phase}
    </span>
  );
}

/** A thin bar for a share (0 to 1), filled in the given colour; the number beside it says the value. */
export function Meter({ share, colour, className = "" }: { share: number; colour: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, share)) * 100;
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-surface-2 ${className}`} aria-hidden>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, minWidth: pct > 0 ? 4 : 0, background: colour }} />
    </div>
  );
}

/** 1 to 3 dots for slightly, clearly, badly (the word is written next to them). */
export function DegreeDots({ degree }: { degree: number }) {
  const d = Math.round(degree);
  return (
    <span className="inline-flex gap-0.5 align-middle" aria-hidden>
      {[1, 2, 3].map((k) => (
        <span key={k} className={`h-1.5 w-1.5 rounded-full ${k <= d ? "bg-text" : "bg-line"}`} />
      ))}
    </span>
  );
}
