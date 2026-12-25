"use client";

import { useState } from "react";
import type { Trend } from "@/lib/engine/summary";

/**
 * One issue over time: the share of judged fights that had it, one point per clip (oldest on the
 * left). A single series, so the title names it; hover or focus a point for its numbers. Lower is better.
 */
export function IssueTrend({ trend }: { trend: Trend }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 320;
  const H = 120;
  const L = 34;
  const R = 10;
  const T = 10;
  const B = 22;
  const pts = trend.points;
  const n = pts.length;
  const X = (i: number) => (n === 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const Y = (v: number) => T + (1 - v) * (H - T - B);
  let d = "";
  let pen = false;
  pts.forEach((p, i) => {
    if (p.share == null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${X(i).toFixed(1)},${Y(p.share).toFixed(1)}`;
    pen = true;
  });
  const last = [...pts].reverse().find((p) => p.share != null);
  const h = hover != null ? pts[hover] : null;

  return (
    <figure className="rounded-xl border border-line bg-surface p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{trend.name}</span>
        {last && <span className="text-sm text-text-2 tabular">{Math.round((last.share ?? 0) * 100)}% of fights, latest</span>}
      </figcaption>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`${trend.name}: share of fights with it, per clip`}>
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeWidth={1} />
              <text x={L - 6} y={Y(v) + 3} fontSize={10} textAnchor="end" fill="var(--text-3)" className="tabular">
                {v * 100}%
              </text>
            </g>
          ))}
          <text x={L} y={H - 6} fontSize={10} fill="var(--text-3)">
            first clip
          </text>
          <text x={W - R} y={H - 6} fontSize={10} textAnchor="end" fill="var(--text-3)">
            latest
          </text>
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) =>
            p.share == null ? null : (
              <g
                key={p.clipId}
                tabIndex={0}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="outline-none"
              >
                <circle cx={X(i)} cy={Y(p.share)} r={12} fill="transparent" />
                <circle cx={X(i)} cy={Y(p.share)} r={hover === i ? 5.5 : 4} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            ),
          )}
        </svg>
        {h && h.share != null && (
          <div
            className="pointer-events-none absolute top-0 z-10 max-w-[220px] rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: `min(calc(${(X(hover!) / W) * 100}% + 8px), calc(100% - 220px))` }}
          >
            <div className="tabular">
              <b>{Math.round(h.share * 100)}%</b> <span className="text-text-3">({h.withIssue} of {h.applies} fights)</span>
            </div>
            <div className="truncate text-text-3">{h.label}</div>
          </div>
        )}
      </div>
    </figure>
  );
}
