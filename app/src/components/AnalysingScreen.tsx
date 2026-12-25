import { ANALYSIS_STAGES } from "@/lib/stages";

/**
 * What a player sees while their clip is analysed: the steps, the one under way, and how far along it is.
 * Used for real on a clip's page (ClipStatus) and played as a demo in the home page's hero.
 */
export function AnalysingScreen({
  status,
  progress,
  stage,
  ahead = 0,
  smooth = true,
  children,
}: {
  status: "queued" | "analysing";
  progress: number; // 0 to 1
  stage: string | null;
  ahead?: number;
  smooth?: boolean; // ease the bar between updates; off when the caller updates it every frame
  children?: React.ReactNode;
}) {
  const queued = status === "queued";
  const pct = queued ? 0 : Math.round(Math.min(1, Math.max(0, progress)) * 100);
  const known = stage ? ANALYSIS_STAGES.indexOf(stage as (typeof ANALYSIS_STAGES)[number]) : -1;
  const current = queued ? -1 : known >= 0 ? known : Math.min(ANALYSIS_STAGES.length - 1, Math.floor(progress * ANALYSIS_STAGES.length));

  return (
    <div className="rounded-xl border border-white/10 bg-[#0b0d10]/90 p-5 shadow-2xl backdrop-blur" aria-live="polite">
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 24 24" className={`h-7 w-7 shrink-0 text-accent ${queued ? "animate-pulse" : "animate-[spin_2.4s_linear_infinite]"}`} aria-hidden>
          <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="30 14" />
          <path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div className="min-w-0 flex-1">
          <div className="font-bold">{queued ? "Waiting for a GPU" : "Analysing your clip"}</div>
          <div className="text-xs text-text-3">{queued ? (ahead > 0 ? `${ahead} ahead of you` : "You're next") : "AimStrat engine · beta"}</div>
        </div>
        <span className="text-2xl font-bold tabular text-accent">{queued ? "" : `${pct}%`}</span>
      </div>

      <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full bg-accent ${smooth ? "transition-[width] duration-500" : ""} ${queued ? "animate-pulse" : ""}`}
          style={{ width: `${queued ? 4 : Math.max(4, pct)}%` }}
        />
      </div>

      <ol className="mt-4 space-y-1.5 text-sm">
        {ANALYSIS_STAGES.map((s, i) => {
          const done = i < current;
          const now = i === current;
          return (
            <li key={s} className={`flex items-center gap-2.5 ${done ? "text-text-2" : now ? "font-semibold text-text" : "text-text-3"}`}>
              <span
                className={`grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] ${
                  done ? "bg-accent text-black" : now ? "border border-accent" : "border border-white/20"
                }`}
                aria-hidden
              >
                {done ? "✓" : now ? <span className="h-1.5 w-1.5 animate-ping rounded-full bg-accent" /> : null}
              </span>
              <span className="first-letter:uppercase">{s}</span>
            </li>
          );
        })}
        {known < 0 && stage && !queued && <li className="pl-[26px] text-text-2 first-letter:uppercase">{stage}</li>}
      </ol>

      {children && <div className="mt-4 border-t border-white/10 pt-3 text-sm text-text-2">{children}</div>}
    </div>
  );
}
