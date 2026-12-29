"use client";

import { useRef, useState } from "react";
import type { Fight } from "@/lib/engine/model";

/**
 * The clip's main timeline: one block per fight, a tick at each kill, and the playhead. Press
 * anywhere (on a fight, between fights or on the playhead) and drag to scrub; a press inside a fight
 * also picks that fight, at the moment pressed. The playhead follows the pointer every frame.
 */
export function FightTimeline({
  fights,
  duration,
  time,
  selected,
  onScrubStart,
  onScrub,
  onScrubEnd,
  onSelect,
  note,
}: {
  fights: Fight[];
  duration: number;
  time: number;
  selected: string | null;
  onScrubStart: () => void;
  onScrub: (t: number) => void;
  onScrubEnd: (t: number) => void;
  onSelect: (id: string) => void;
  /** A short status after the fight count (e.g. how far the smooth-scrubbing frames are). */
  note?: string | null;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const frame = useRef(0);
  const lastT = useRef(0);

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
  const height = 8 + lanes * rowPx;

  const tAt = (clientX: number) => {
    const box = bar.current!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, ((clientX - box.left) / box.width) * duration));
  };
  /** The fight under the pointer: its time span, and its row when fights overlap. */
  const fightAt = (clientX: number, clientY: number) => {
    const box = bar.current!.getBoundingClientRect();
    const t = tAt(clientX);
    const row = Math.floor((clientY - box.top - 4) / rowPx);
    const slack = (6 / box.width) * duration; // a short fight is drawn at least 6 px wide
    const hits = fights.filter((f) => t >= f.from - slack && t <= Math.max(f.to, f.from + slack));
    return hits.find((f) => lane.get(f.id) === row) ?? hits[0];
  };

  return (
    <div className="w-full select-none">
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label="Clip timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 10) / 10}
        aria-valuenow={Math.round(time * 10) / 10}
        aria-valuetext={`${time.toFixed(1)} seconds`}
        data-testid="timeline"
        className={`relative w-full touch-none rounded-md border border-line bg-surface-2 ${dragging ? "cursor-grabbing" : "cursor-pointer"}`}
        style={{ height }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus({ preventScroll: true });
          setDragging(true);
          const hit = fightAt(e.clientX, e.clientY);
          if (hit) onSelect(hit.id);
          onScrubStart();
          lastT.current = tAt(e.clientX);
          onScrub(lastT.current);
        }}
        onPointerMove={(e) => {
          const t = tAt(e.clientX);
          if (!dragging) return setHover(t);
          lastT.current = t;
          // At most one seek per screen frame, always to where the pointer is now.
          if (!frame.current) {
            frame.current = requestAnimationFrame(() => {
              frame.current = 0;
              onScrub(lastT.current);
            });
          }
        }}
        onPointerUp={(e) => {
          if (!dragging) return;
          cancelAnimationFrame(frame.current);
          frame.current = 0;
          setDragging(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
          onScrubEnd(tAt(e.clientX));
        }}
        onPointerCancel={() => {
          if (!dragging) return;
          setDragging(false);
          onScrubEnd(lastT.current);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {fights.map((f) => (
          <span
            key={f.id}
            title={`Fight ${f.index}: ${f.from.toFixed(2)}–${f.to.toFixed(2)} s`}
            className={`pointer-events-none absolute min-w-[6px] rounded-sm transition-colors ${
              selected === f.id ? "bg-accent" : "bg-text-3/60"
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
            <span key={`k${f.id}`} className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-danger" style={{ left: pct(f.killAt!) }} />
          ))}
        {hover != null && !dragging && (
          <span className="pointer-events-none absolute inset-y-0 w-px bg-text/40" style={{ left: pct(hover) }}>
            <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-2 tabular shadow">
              {hover.toFixed(1)} s
            </span>
          </span>
        )}
        {/* The playhead: a line with a handle on top, easy to grab. */}
        <span className="pointer-events-none absolute -top-2 -bottom-1.5 w-0.5 -translate-x-1/2 bg-text" style={{ left: pct(time) }} data-testid="playhead">
          <span
            className={`absolute -top-1 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-text shadow ${dragging ? "scale-125" : ""} transition-transform`}
          />
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[11px] text-text-3 tabular">
        <span>0 s</span>
        <span>
          {fights.length} fight{fights.length === 1 ? "" : "s"} · red ticks are kills
          {note && <span className="text-text-3/80"> · {note}</span>}
        </span>
        <span>{duration.toFixed(1)} s</span>
      </div>
    </div>
  );
}
