import Link from "next/link";

export type ClipListItem = { id: string; name: string; status: string; when: Date; href: string };

const STATUS: Record<string, { label: string; tone: string }> = {
  uploading: { label: "Upload not finished", tone: "text-warn" },
  rejected: { label: "Couldn't be analysed", tone: "text-danger" },
  queued: { label: "Waiting", tone: "text-text-2" },
  analysing: { label: "Analysing", tone: "text-accent" },
  done: { label: "Ready", tone: "text-accent" },
  failed: { label: "Analysis failed", tone: "text-danger" },
};

/** The player's clips, newest first, each linking to its own page. */
export function ClipList({ clips }: { clips: ClipListItem[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {clips.map((c) => (
        <li key={c.id}>
          <Link href={c.href} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{c.name}</div>
              <div className="text-xs text-text-3 tabular">
                {c.when.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
              </div>
            </div>
            <span className={`shrink-0 text-sm font-medium ${STATUS[c.status]?.tone ?? ""}`}>{STATUS[c.status]?.label ?? c.status}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
