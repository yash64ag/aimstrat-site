"use client";

import type { Fight } from "@/lib/engine/model";

/** The whole clip as a bar: one block per fight, a tick at each kill, the playhead. Click to jump. */
export function FightTimeline({
  fights,
  duration,
  time,
  selected,
  onSeek,
  onSelect,
}: {
  fights: Fight[];
  duration: number;
  time: number;
  selected: string | null;
  onSeek: (t: number) => void;
  onSelect: (id: string) => void;
}) {
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / duration) * 100))}%`;
  // Fights can overlap (two enemies on screen at once): each goes on the first row that is free.
  const lane = new Map<string, number>();
  const ends: number[] = [];
  for (const f of [...fights].sort((a, b) => a.from - b.from)) {
    let i = ends.findIndex((end) => end <= f.from);
    if (i < 0) i = ends.push(0) - 1;
    ends[i] = f.to;
    lane.set(f.id, i);
  }
  const lanes = Math.max(1, ends.length);
  const rowPx = lanes === 1 ? 28 : 18;
  return (
    <div className="w-full">
      <div
        className="relative w-full cursor-pointer rounded-md border border-line bg-surface-2"
        style={{ height: 8 + lanes * rowPx }}
        onPointerDown={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - box.left) / box.width) * duration);
        }}
        aria-label="Clip timeline"
      >
        {fights.map((f) => (
          <button
            key={f.id}
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect(f.id);
              onSeek(f.from);
            }}
            title={`Fight ${f.index}: ${f.from.toFixed(2)}–${f.to.toFixed(2)} s`}
            aria-label={`Fight ${f.index}, ${f.from.toFixed(1)} to ${f.to.toFixed(1)} seconds`}
            aria-pressed={selected === f.id}
            className={`absolute min-w-[6px] rounded-sm ${
              selected === f.id ? "bg-accent" : "bg-text-3/60 hover:bg-text-2"
            }`}
            style={{
              left: pct(f.from),
              width: `max(6px, ${((f.to - f.from) / duration) * 100}%)`,
              top: 4 + (lane.get(f.id) ?? 0) * rowPx,
              height: rowPx - (lanes === 1 ? 0 : 3),
            }}
          />
        ))}
        {fights
          .filter((f) => f.killAt != null)
          .map((f) => (
            <span
              key={`k${f.id}`}
              className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-danger"
              style={{ left: pct(f.killAt!) }}
            />
          ))}
        <span className="pointer-events-none absolute -top-1.5 -bottom-1.5 w-0.5 bg-text" style={{ left: pct(time) }} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-text-3 tabular">
        <span>0 s</span>
        <span>
          {fights.length} fight{fights.length === 1 ? "" : "s"} · red ticks are kills
        </span>
        <span>{duration.toFixed(1)} s</span>
      </div>
    </div>
  );
}
