"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Fight, GraphPoint, Move } from "@/lib/engine/model";
import { MOVE_INFO } from "@/lib/engine/words";

/*
 * The fight's gap graph: how far the crosshair is from the enemy's head, in head widths, over
 * time, with the engine's moves drawn as bands and each judged move's landing marked. It is
 * the graph the owner grades the engine with (scripts/phase_page in the engine repository).
 * Crosshair speed has its own small panel underneath on the same time axis (one scale per chart).
 * Click anywhere to jump the video there.
 */

const PAD_S = 0.15; // seconds shown either side of the fight
const TOP_HEADS = 8; // the gap axis stops here; larger gaps are drawn at the top
const GAP_H = 168;
const SPEED_GAP = 22; // space between the two panels, holding the speed panel's title
const SPEED_H = 46;
const GAP_TOP = 22; // room for the time ticks
const LEFT = 30;
const RIGHT = 10;

type Props = {
  fight: Fight;
  onHeadHeads: number;
  time: number | null;
  onSeek?: (t: number) => void;
};

function nearest(points: GraphPoint[], t: number): GraphPoint | null {
  if (!points.length) return null;
  let best = points[0];
  for (const p of points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  return best;
}

function moveAt(moves: Move[], t: number): Move | null {
  return moves.find((m) => t >= m.start && t <= m.end) ?? null;
}

function tickStep(span: number): number {
  return span > 4 ? 1 : span > 1.6 ? 0.5 : span > 0.7 ? 0.2 : 0.1;
}

function path(points: { x: number; y: number | null }[]): string {
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.y == null) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    pen = true;
  }
  return d;
}

export function GapGraph({ fight, onHeadHeads, time, onSeek }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hoverT, setHoverT] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const g = fight.graph;
  const t0 = (g.length ? g[0].t : fight.from) - PAD_S;
  const t1 = (g.length ? g[g.length - 1].t : fight.to) + PAD_S;
  const plotW = width - LEFT - RIGHT;
  const X = (t: number) => LEFT + ((t - t0) / (t1 - t0)) * plotW;
  const T = (x: number) => t0 + ((x - LEFT) / plotW) * (t1 - t0);
  const Yg = (v: number) => GAP_TOP + (1 - Math.min(v, TOP_HEADS) / TOP_HEADS) * (GAP_H - GAP_TOP - 6);
  const speedMax = useMemo(() => {
    const m = Math.max(60, ...g.map((p) => p.speed ?? 0));
    return Math.ceil(m / 50) * 50;
  }, [g]);
  const speedTop = GAP_H + SPEED_GAP;
  const Ys = (v: number) => speedTop + (1 - Math.min(v, speedMax) / speedMax) * SPEED_H;
  const totalH = speedTop + SPEED_H + 4;

  const ticks: number[] = [];
  const step = tickStep(t1 - t0);
  for (let v = Math.ceil(t0 / step) * step; v <= t1 + 1e-9; v += step) ticks.push(Number(v.toFixed(3)));

  const gapPath = path(g.map((p) => ({ x: X(p.t), y: p.gap == null ? null : Yg(p.gap) })));
  const speedPath = path(g.map((p) => ({ x: X(p.t), y: p.speed == null ? null : Ys(p.speed) })));

  const landings = fight.moves
    .filter((m) => m.kind === "flick" || m.kind === "adjust")
    .map((m) => {
      const p = nearest(g, m.end);
      return p && p.gap != null ? { m, p } : null;
    })
    .filter((v): v is { m: Move; p: GraphPoint } => v !== null);

  const hover = hoverT != null ? nearest(g, hoverT) : null;
  const hoverMove = hover ? moveAt(fight.moves, hover.t) : null;
  const playing = time != null && time >= t0 && time <= t1 ? time : null;

  function tFromEvent(e: React.PointerEvent<SVGSVGElement>): number | null {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * width;
    if (x < LEFT || x > width - RIGHT) return null;
    return T(x);
  }

  const label = `Gap to the head for fight ${fight.index}, from ${t0.toFixed(2)} to ${t1.toFixed(2)} seconds`;

  return (
    <div ref={wrap} className="relative w-full select-none">
      <svg
        width={width}
        height={totalH}
        viewBox={`0 0 ${width} ${totalH}`}
        role="img"
        aria-label={label}
        className="block cursor-crosshair touch-none"
        onPointerMove={(e) => setHoverT(tFromEvent(e))}
        onPointerLeave={() => setHoverT(null)}
        onPointerDown={(e) => {
          const t = tFromEvent(e);
          if (t != null) onSeek?.(t);
        }}
      >
        {/* on the head */}
        <rect x={LEFT} y={Yg(onHeadHeads)} width={plotW} height={Yg(0) - Yg(onHeadHeads)} fill="var(--on-head)" opacity={0.14} />
        <text x={LEFT + 4} y={Yg(0) - 4} fontSize={10} fill="var(--text-3)">
          on the head
        </text>

        {/* gridlines and axis labels: head widths */}
        {[2, 4, 6, 8].map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={width - RIGHT} y1={Yg(v)} y2={Yg(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={LEFT - 6} y={Yg(v) + 3} fontSize={10} textAnchor="end" fill="var(--text-3)" className="tabular">
              {v}
            </text>
          </g>
        ))}
        <line x1={LEFT} x2={width - RIGHT} y1={Yg(0)} y2={Yg(0)} stroke="var(--line)" strokeWidth={1} />

        {/* time ticks along the top */}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={10} y2={15} stroke="var(--text-3)" strokeWidth={1} />
            <text x={X(v) + 3} y={12} fontSize={10} fill="var(--text-3)" className="tabular">
              {v.toFixed(1)} s
            </text>
          </g>
        ))}

        {/* moves: a band each, with a short label */}
        {fight.moves.map((m, i) => {
          const info = MOVE_INFO[m.kind];
          const x = X(m.start);
          const w = Math.max(2, X(m.end) - x);
          return (
            <g key={i}>
              <rect x={x} y={GAP_TOP - 4} width={w} height={GAP_H - GAP_TOP + 4} fill={info.colour} opacity={0.12} />
              <rect x={x} y={GAP_TOP - 4} width={w} height={3} rx={1.5} fill={info.colour} />
              {w > 26 && (
                <text x={x + 3} y={GAP_TOP + 9} fontSize={10} fontWeight={600} fill="var(--text-2)">
                  {info.short}
                </text>
              )}
            </g>
          );
        })}

        {/* the gap line, clipped to the axis */}
        <path d={gapPath} fill="none" stroke="var(--text)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {/* where each judged move landed */}
        {landings.map(({ m, p }, i) => (
          <g key={i}>
            <circle cx={X(p.t)} cy={Yg(p.gap!)} r={5} fill={MOVE_INFO[m.kind].colour} stroke="var(--surface)" strokeWidth={2} />
            <text x={X(p.t) + 7} y={Math.max(GAP_TOP + 10, Yg(p.gap!) - 6)} fontSize={10} fontWeight={600} fill="var(--text)" className="tabular">
              {p.gap!.toFixed(1)}
            </text>
          </g>
        ))}

        {/* the kill */}
        {fight.killAt != null && fight.killAt >= t0 && fight.killAt <= t1 && (
          <g>
            <line x1={X(fight.killAt)} x2={X(fight.killAt)} y1={GAP_TOP - 4} y2={GAP_H} stroke="var(--danger)" strokeWidth={2} />
            <text
              x={X(fight.killAt) > width - RIGHT - 30 ? X(fight.killAt) - 4 : X(fight.killAt) + 4}
              y={GAP_TOP + 9}
              fontSize={10}
              fontWeight={600}
              textAnchor={X(fight.killAt) > width - RIGHT - 30 ? "end" : "start"}
              fill="var(--text)"
            >
              kill
            </text>
          </g>
        )}

        {/* crosshair speed, own panel */}
        <text x={LEFT} y={GAP_H + 15} fontSize={10} fill="var(--text-3)" className="tabular">
          Crosshair speed, 0 to {speedMax} degrees per second
        </text>
        <line x1={LEFT} x2={width - RIGHT} y1={Ys(0)} y2={Ys(0)} stroke="var(--line)" strokeWidth={1} />
        <path d={speedPath} fill="none" stroke="var(--text-3)" strokeWidth={1.5} strokeLinejoin="round" />

        {/* hover crosshair */}
        {hover && (
          <line x1={X(hover.t)} x2={X(hover.t)} y1={GAP_TOP - 4} y2={totalH - 4} stroke="var(--text-3)" strokeWidth={1} />
        )}
        {/* the video's playhead */}
        {playing != null && (
          <line x1={X(playing)} x2={X(playing)} y1={0} y2={totalH} stroke="var(--accent)" strokeWidth={2} />
        )}
      </svg>
      {g.length > 0 && (g[0].gap ?? 0) > TOP_HEADS && (
        <p className="mt-1 px-1 text-[11px] text-text-3">
          The line starts off the top: the crosshair was {(g[0].gap ?? 0).toFixed(1)} head widths from the head when they
          appeared. The axis stops at {TOP_HEADS}.
        </p>
      )}

      {hover && (
        <div
          className="pointer-events-none absolute top-6 z-10 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(X(hover.t) + 10, 0), width - 170) }}
        >
          <div className="tabular">
            <b className="text-text">{hover.gap != null ? hover.gap.toFixed(2) : "–"}</b>{" "}
            <span className="text-text-3">head widths from the head</span>
          </div>
          <div className="tabular">
            <b className="text-text">{hover.speed != null ? Math.round(hover.speed) : "–"}</b>{" "}
            <span className="text-text-3">°/s crosshair speed</span>
          </div>
          <div className="tabular text-text-3">
            {hover.t.toFixed(2)} s{hoverMove ? ` · ${MOVE_INFO[hoverMove.kind].label}` : ""}
          </div>
        </div>
      )}
    </div>
  );
}
