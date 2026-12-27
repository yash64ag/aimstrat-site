"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type C = { id: string; name: string; status: string; progress: number; stage: string | null; ahead: number };

/** While clips in a report are still being read: how far along, refreshing the report as each one finishes. */
export function ReportProgress({ reportId, initial }: { reportId: string; initial: C[] }) {
  const router = useRouter();
  const [clips, setClips] = useState(initial);
  const lastPending = useRef(initial.filter((c) => pending(c.status)).length);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch(`/api/reports/${reportId}`, { cache: "no-store" });
        if (r.ok) {
          const next = (await r.json()) as { clips: C[]; pending: number };
          if (stop) return;
          setClips(next.clips);
          if (next.pending !== lastPending.current) {
            lastPending.current = next.pending;
            router.refresh(); // a clip finished: the report above updates with it
          }
          if (next.pending === 0) return;
        }
      } catch {
        /* try again on the next tick */
      }
      if (!stop) timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 2000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [reportId, router]);

  const left = clips.filter((c) => pending(c.status));
  if (!left.length) return null;
  const done = clips.filter((c) => c.status === "done").length;
  return (
    <div className="rounded-xl border border-line bg-surface p-4" aria-live="polite" data-testid="report-progress">
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 animate-[spin_2.4s_linear_infinite] text-accent" aria-hidden>
          <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="30 14" />
        </svg>
        <div>
          <p className="font-semibold">
            {done} of {clips.length} clips analysed
          </p>
          <p className="text-sm text-text-3">The report updates as the rest finish. You can close this page: we&apos;ll email you when it&apos;s all done.</p>
        </div>
      </div>
      <ul className="mt-3 space-y-1 text-sm">
        {left.map((c) => (
          <li key={c.id} className="flex justify-between gap-3">
            <span className="truncate text-text-2">{c.name}</span>
            <span className="shrink-0 tabular text-text-3">
              {c.status === "analysing"
                ? `Analysing ${Math.round(c.progress * 100)}%${c.stage ? ` · ${c.stage}` : ""}`
                : c.status === "queued"
                  ? `Waiting for a GPU${c.ahead ? ` · ${c.ahead} ahead` : ""}`
                  : "Uploading"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function pending(s: string) {
  return s === "uploading" || s === "queued" || s === "analysing";
}
