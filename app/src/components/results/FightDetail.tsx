import type { Fight, Landing } from "@/lib/engine/model";
import { DEGREE_WORD, MOVE_INFO, heads, landingPhrase, outcomeWord, percent, seconds } from "@/lib/engine/words";

function DegreeDots({ degree }: { degree: number }) {
  return (
    <span className="inline-flex gap-0.5 align-middle" aria-hidden>
      {[1, 2, 3].map((d) => (
        <span key={d} className={`h-1.5 w-1.5 rounded-full ${d <= degree ? "bg-text" : "bg-line"}`} />
      ))}
    </span>
  );
}

function LandingCell({ l, axis }: { l: Landing | null; axis: "x" | "y" }) {
  if (!l) return <span className="text-text-3">–</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      {l.dir === "on" ? (
        <span className="font-medium text-accent">on the head</span>
      ) : (
        <>
          <DegreeDots degree={l.degree} />
          <span>{landingPhrase(l)}</span>
        </>
      )}
      <span className="sr-only">{axis} axis</span>
    </span>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <div className="text-[11px] text-text-3">{label}</div>
      <div className="text-base font-semibold">{value}</div>
      {note && <div className="text-[11px] text-text-3">{note}</div>}
    </div>
  );
}

/** One fight: what the engine says to the player, the three phases in numbers, and the moves. */
export function FightDetail({ fight }: { fight: Fight }) {
  const p = fight.phases;
  const h = p?.holding;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-lg font-semibold">Fight {fight.index}</h3>
        <span className="text-sm text-text-3 tabular">
          {fight.from.toFixed(2)}–{fight.to.toFixed(2)} s
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            fight.outcome === "killed" ? "bg-accent-soft text-text" : "bg-surface-2 text-text-2"
          }`}
        >
          {outcomeWord(fight.outcome, fight.killAt)}
        </span>
      </div>

      {fight.sentences.length > 0 && (
        <ul className="space-y-1.5 text-[15px] leading-relaxed">
          {fight.sentences.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              <span>{s}</span>
            </li>
          ))}
        </ul>
      )}

      {p && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-text-3">1 · Placement</div>
            <Stat
              label="Gap to the head as they appeared"
              value={heads(p.placementGapHeads)}
              note={p.byPlacement ? "already on the head" : undefined}
            />
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-text-3">2 · Acquisition</div>
            <Stat
              label="Time to the head"
              value={seconds(p.acquireSeconds)}
              note={p.movesToHead != null ? `in ${p.movesToHead} aim move${p.movesToHead === 1 ? "" : "s"}` : undefined}
            />
          </div>
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-text-3">3 · Holding</div>
            <Stat
              label="Time on the head after reaching it"
              value={percent(h?.onShare)}
              note={
                h
                  ? `${seconds(h.seconds)} held · came off ${h.lost ?? 0}× · ${h.corrections ?? 0} correction${h.corrections === 1 ? "" : "s"}`
                  : undefined
              }
            />
          </div>
        </div>
      )}

      {fight.moves.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">The moves of fight {fight.index}</caption>
            <thead className="bg-surface-2 text-xs text-text-3">
              <tr>
                <th className="px-3 py-2 font-medium">Move</th>
                <th className="px-3 py-2 font-medium">Where it landed</th>
              </tr>
            </thead>
            <tbody>
              {fight.moves.map((m, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="px-3 py-2.5">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: MOVE_INFO[m.kind].colour }} aria-hidden />
                      {MOVE_INFO[m.kind].label}
                    </span>
                    <div className="mt-0.5 pl-[18px] text-xs text-text-3 tabular">
                      {m.start.toFixed(2)}–{m.end.toFixed(2)} s
                      {m.travelDeg != null ? ` · ${m.travelDeg.toFixed(1)}° travelled` : ""}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    {m.kind === "moving" ? (
                      <span className="text-text-3">Not aim; never judged</span>
                    ) : m.kind === "track" ? (
                      <span className="text-text-3">Tracking: see holding</span>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex gap-2">
                          <span className="w-16 shrink-0 text-xs leading-5 text-text-3">Left–right</span>
                          <LandingCell l={m.x} axis="x" />
                        </div>
                        <div className="flex gap-2">
                          <span className="w-16 shrink-0 text-xs leading-5 text-text-3">Up–down</span>
                          <LandingCell l={m.y} axis="y" />
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-text-3">
        Distances are in head widths{fight.headWidthDeg != null ? ` (one head width was ${fight.headWidthDeg.toFixed(2)}° in this fight)` : ""}.
        Degrees: {DEGREE_WORD[1]}, {DEGREE_WORD[2]}, {DEGREE_WORD[3]}.
      </p>
    </div>
  );
}
