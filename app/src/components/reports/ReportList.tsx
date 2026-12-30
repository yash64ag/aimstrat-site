import Link from "next/link";

export type ReportListItem = { id: string; createdAt: Date; clips: number; analysed: number; pending: number; href?: string };

export const reportDate = (d: Date) =>
  `${d.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

/** The player's reports, newest first: when, how many clips, and whether it's ready. */
export function ReportList({ reports }: { reports: ReportListItem[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {reports.map((r) => (
        <li key={r.id}>
          <Link href={r.href ?? `/reports/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
            <div className="min-w-0 flex-1">
              <div className="font-medium">
                {r.clips} {r.clips === 1 ? "clip" : "clips"}
              </div>
              <div className="text-xs text-text-3 tabular">{reportDate(r.createdAt)}</div>
            </div>
            <span className={`shrink-0 text-sm font-medium ${r.pending ? "text-text-2" : r.analysed ? "text-accent" : "text-danger"}`}>
              {r.pending ? `${r.pending} being read` : r.analysed ? "Ready" : "Couldn't be analysed"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
