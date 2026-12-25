"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnalysingScreen } from "@/components/AnalysingScreen";

type Status = {
  status: string;
  progress: number;
  stage: string | null;
  ahead: number;
  attempts: number;
  error: string | null;
};

/** Polls a queued or running clip every few seconds and reloads the page when it is done. */
export function ClipStatus({
  clipId,
  initial,
}: {
  clipId: string;
  initial: Status;
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/clips/${clipId}`, { cache: "no-store" });
        if (r.ok) {
          const next = (await r.json()) as Status;
          if (stop) return;
          setS(next);
          if (next.status !== "queued" && next.status !== "analysing") {
            router.refresh();
            return;
          }
        }
      } catch {
        /* try again on the next tick */
      }
      if (!stop) timer = setTimeout(tick, 3000);
    };
    let timer = setTimeout(tick, 2000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [clipId, router]);

  return (
    <div className="max-w-xl">
      <AnalysingScreen
        status={s.status === "analysing" ? "analysing" : "queued"}
        progress={s.progress}
        stage={s.stage}
        ahead={s.ahead}
      >
        This usually takes a few minutes. You can close this page: we&apos;ll
        email you when it&apos;s ready.
        {s.attempts > 1
          ? ` (Try ${s.attempts}: the first attempt didn't finish.)`
          : ""}
      </AnalysingScreen>
    </div>
  );
}
