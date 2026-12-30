"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteClipButton({ clipId, name }: { clipId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm text-danger disabled:opacity-60"
      onClick={async () => {
        if (!confirm(`Delete "${name}"? The video and its analysis are deleted for good.`)) return;
        setBusy(true);
        const r = await fetch(`/api/clips/${clipId}`, { method: "DELETE" });
        if (r.ok) {
          router.push("/reports");
          router.refresh();
        } else setBusy(false);
      }}
    >
      {busy ? "Deleting…" : "Delete clip"}
    </button>
  );
}
