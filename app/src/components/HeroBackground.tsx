"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import hero from "@/lib/hero-fight.json";
import { ANALYSIS_STAGES } from "@/lib/stages";
import { AnalysingScreen } from "./AnalysingScreen";

/*
 * The home page's moving background, in the spirit of a game launcher's hero. One clip, a double
 * kill from the owner's own gameplay (P_016, public/media/hero-labels.mp4), shown the way a player's
 * clip goes through AimStrat. It loops through:
 *   1. "plain":     the clip, zoomed in, as recorded;
 *   2. "analysing": it holds and dims while the waiting screen plays out, the same AnalysingScreen
 *                   a player sees on their clip's page;
 *   3. "labels":    the clip again with the labels from the owner's engine training page drawn on
 *                   it: a yellow box and number per enemy, the move under way (Flick / Micro
 *                   adjustment / Tracking / Moving) and the green head circle;
 *   4. "page":      a smooth zoom out to the whole screen, with the training page's analysis beside
 *                   it: each fight's graph with its coloured moves, drawn in step with the video.
 * Labels and graphs are the engine's real output for that clip (src/lib/hero-fight.json).
 * Only in the hero, so it scrolls away. A pause button stops all of it.
 */

type Fight = (typeof hero.fights)[number];
// "Moving" (not aim) is never shown to players (owner, 2026-12-26), here as on the results page.
const FIGHTS: Fight[] = hero.fights.map((f) => ({ ...f, moves: f.moves.filter((m) => m.kind !== "moving") }));
type Box = number[]; // [fight, x1, y1, x2, y2, head x, head y, head radius]
type Phase = "plain" | "analysing" | "labels" | "page";

const KIND: Record<string, [string, string]> = {
  flick: ["Flick", "#ff4d6d"],
  adjust: ["Micro adjustment", "#ffb000"],
  track: ["Tracking", "#22c9a0"],
};
const OTHER: [string, string] = ["Move", "#8a93a0"];
const LABEL_START = 0.35; // seconds into hero-labels.mp4
const PAGE_START = 0.85;
const END = 3.3; // after the second kill
const HOLD_MS = 2600;
const ANALYSE_S = 4; // how long the demo waiting screen runs
const FRAMES = Object.entries(hero.frames as Record<string, Box[]>)
  .map(([t, boxes]) => [Number(t), boxes] as const)
  .sort((a, b) => a[0] - b[0]);

function boxesAt(t: number): Box[] {
  let best: Box[] = [];
  let bestD = 0.05; // only within a few frames
  for (const [ft, b] of FRAMES) {
    const d = Math.abs(ft - t);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

const moveAt = (f: Fight | undefined, t: number) => f?.moves.find((m) => t >= m.t0 - 0.004 && t <= m.t1 + 0.004);

/** Where the screen sits when zoomed out, and where the analysis goes (hero pixels). */
function layout(W: number, H: number) {
  if (W < 768) {
    const sw = W * 0.92;
    return { screen: { x: (W - sw) / 2, y: H * 0.06, w: sw, h: (sw * 9) / 16 }, panel: null };
  }
  const textLeft = Math.max(24, (W - 1152) / 2 + 24); // the headline's left edge (max-w-6xl, px-6)
  const areaX = Math.max(W * 0.47, textLeft + 560);
  const areaW = W - areaX - 24;
  const sw = areaW * 0.6;
  const sh = (sw * 9) / 16;
  const y = Math.max(24, (H - sh) / 2 - 20);
  return { screen: { x: areaX, y, w: sw, h: sh }, panel: { x: areaX + sw + 16, y: y - 34, w: areaW - sw - 16, h: sh + 68 } };
}

export function HeroBackground({ labelsSrc, poster }: { labelsSrc: string | null; poster?: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLVideoElement>(null);
  const screenEl = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ W: 1280, H: 640 });
  const [phase, setPhase] = useState<Phase>("plain");
  const [analysed, setAnalysed] = useState(0); // seconds into the demo waiting screen
  const analysedRef = useRef(0);
  const [t, setT] = useState(LABEL_START);
  const [paused, setPaused] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ W: e.contentRect.width, H: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const L = layout(size.W, size.H);
  // Zoomed in: the screen covers the hero, a little closer than that.
  const s = Math.max(size.W / L.screen.w, size.H / L.screen.h) * 1.25;
  const zoomIn = `translate(${(size.W - L.screen.w * s) / 2 - L.screen.x}px, ${(size.H - L.screen.h * s) / 2 - L.screen.y}px) scale(${s})`;

  const startLabels = useCallback(() => {
    const v = labels.current;
    setPhase("labels");
    if (!v) return;
    v.playbackRate = 0.6;
    v.currentTime = LABEL_START;
    void v.play().catch(() => undefined);
  }, []);

  const startPlain = useCallback(() => {
    const v = labels.current;
    setPhase("plain");
    analysedRef.current = 0;
    setAnalysed(0);
    if (!v) return;
    v.playbackRate = 1;
    v.currentTime = 0;
    void v.play().catch(() => undefined);
  }, []);

  // Follow the clip's time (and the waiting screen's), and move between the phases.
  useEffect(() => {
    if (paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (stamp: number) => {
      const dt = (stamp - last) / 1000;
      last = stamp;
      const v = labels.current;
      if (phaseRef.current === "analysing") {
        analysedRef.current = Math.min(ANALYSE_S, analysedRef.current + dt);
        setAnalysed(analysedRef.current);
        if (analysedRef.current >= ANALYSE_S) startLabels();
      } else if (v) {
        const now = v.currentTime;
        setT(now);
        if (now >= END && !v.paused) {
          if (phaseRef.current === "plain") {
            v.pause();
            v.currentTime = LABEL_START;
            analysedRef.current = 0;
            setAnalysed(0);
            setPhase("analysing");
          } else if (phaseRef.current === "labels") {
            setPhase("page");
            v.playbackRate = 0.5;
            v.currentTime = PAGE_START;
          } else {
            v.pause();
            holdTimer.current = setTimeout(() => {
              holdTimer.current = null;
              startPlain();
            }, HOLD_MS);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, startLabels, startPlain]);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }, []);

  // Draw the training page's labels on the clip, at a steady on-screen size whatever the zoom.
  useEffect(() => {
    const cv = canvas.current;
    const scr = screenEl.current;
    if (!cv || !scr) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = (() => {
      const m = new DOMMatrixReadOnly(getComputedStyle(scr).transform);
      return m.a || 1;
    })();
    const Wc = Math.round(L.screen.w * dpr * Math.min(3, Math.max(1, scale)));
    const Hc = Math.round(L.screen.h * dpr * Math.min(3, Math.max(1, scale)));
    if (cv.width !== Wc || cv.height !== Hc) {
      cv.width = Wc;
      cv.height = Hc;
    }
    const g = cv.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, Wc, Hc);
    if (phase === "plain" || phase === "analysing") return;
    const sx = Wc / hero.w;
    const sy = Hc / hero.h;
    const px = Wc / L.screen.w / scale; // canvas pixels per on-screen pixel
    const fs = Math.round(13 * px);
    g.font = `700 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    for (const [n, x1, y1, x2, y2, hx, hy, hr] of boxesAt(t)) {
      const fight = FIGHTS.find((f) => f.n === n);
      const readable = Boolean(fight);
      const colour = readable ? "#ffd400" : "#9aa3af";
      g.lineWidth = 2 * px;
      g.strokeStyle = colour;
      g.strokeRect(x1 * sx, y1 * sy, (x2 - x1) * sx, (y2 - y1) * sy);
      const label = readable ? String(n) : `${n} too brief`;
      const tw = g.measureText(label).width + 8 * px;
      g.fillStyle = colour;
      g.fillRect(x1 * sx, y1 * sy - fs - 6 * px, tw, fs + 5 * px);
      g.fillStyle = "#111";
      g.fillText(label, x1 * sx + 4 * px, y1 * sy - 5 * px);
      const m = moveAt(fight, t);
      if (m) {
        const [name, c] = KIND[m.kind] ?? OTHER;
        const nw = g.measureText(name).width + 8 * px;
        g.fillStyle = c;
        g.fillRect(x1 * sx, y2 * sy + 4 * px, nw, fs + 5 * px);
        g.fillStyle = "#111";
        g.fillText(name, x1 * sx + 4 * px, y2 * sy + 3 * px + fs);
      }
      if (hr > 0) {
        g.beginPath();
        g.arc(hx * sx, hy * sy, Math.max(4 * px, hr * sy), 0, 7);
        g.lineWidth = 3.5 * px;
        g.strokeStyle = "#000";
        g.stroke();
        g.lineWidth = 2 * px;
        g.strokeStyle = "#3cff3c";
        g.stroke();
      }
    }
  });

  const togglePause = () => {
    const active = labels.current;
    if (paused) {
      setPaused(false);
      if (holdTimer.current === null && (phase === "plain" || phase === "labels" || phase === "page"))
        void active?.play().catch(() => undefined);
    } else {
      setPaused(true);
      active?.pause();
    }
  };

  const zoomedOut = phase === "page";
  const analysing = phase === "analysing";
  // The demo waiting screen: the stages one after another, the bar filling.
  const demoProgress = analysed / ANALYSE_S;
  const demoStage = ANALYSIS_STAGES[Math.min(ANALYSIS_STAGES.length - 1, Math.floor(demoProgress * ANALYSIS_STAGES.length))];

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      {/* the clip: zoomed in (plain, then labelled), then out to the whole screen */}
      {labelsSrc && (
        <div
          ref={screenEl}
          className={`pointer-events-none absolute origin-top-left overflow-hidden transition-[transform,opacity,border-radius] duration-[1600ms] ease-[cubic-bezier(.65,0,.35,1)] ${
            analysing ? "opacity-35" : "opacity-80"
          } ${zoomedOut ? "rounded-xl border border-white/15 shadow-2xl" : ""}`}
          style={{
            left: L.screen.x,
            top: L.screen.y,
            width: L.screen.w,
            height: L.screen.h,
            transform: zoomedOut ? "none" : zoomIn,
          }}
          aria-hidden
        >
          <video
            ref={labels}
            className="h-full w-full object-cover"
            src={labelsSrc}
            poster={poster ?? undefined}
            autoPlay
            muted
            playsInline
            preload="auto"
          />
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
          {/* a scan line sweeping the clip while it is analysed */}
          {analysing && <div className="absolute inset-x-0 h-24 animate-[hero-scan_1.6s_linear_infinite] bg-gradient-to-b from-transparent via-accent/25 to-transparent" />}
        </div>
      )}

      {/* the training page's analysis, beside the screen */}
      {L.panel && (
        <div
          className={`pointer-events-none absolute transition-all delay-500 duration-700 ${zoomedOut ? "translate-x-0 opacity-100" : "translate-x-6 opacity-0"}`}
          style={{ left: L.panel.x, top: L.panel.y, width: L.panel.w }}
          aria-hidden
        >
          <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-white/80">
            {Object.entries(KIND).map(([k, [name, c]]) => (
              <span key={k} className="inline-flex items-center gap-1">
                <span className="h-2 w-3 rounded-sm" style={{ background: c }} />
                {name}
              </span>
            ))}
          </div>
          <div className="space-y-2">
            {FIGHTS
              .filter((f) => f.kill != null)
              .map((f) => (
                <FightGraph key={f.n} fight={f} t={zoomedOut ? t : -1} width={L.panel!.w} height={(L.panel!.h - 70) / 2} on={hero.on} />
              ))}
          </div>
        </div>
      )}

      {/* the waiting screen a player sees, played as a demo */}
      {L.panel && (
        <div
          className={`pointer-events-none absolute z-10 transition-all duration-500 ${analysing ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
          style={{ left: L.screen.x + (L.screen.w + L.panel.w + 16) / 2 - 190, top: Math.max(16, size.H / 2 - 170), width: 380 }}
          aria-hidden
        >
          <AnalysingScreen status="analysing" progress={demoProgress} stage={demoStage} smooth={false} />
        </div>
      )}

      {/* keep the headline readable, and fade into the page */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black via-black/55 to-black/5" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-black" />

      <div className="absolute right-4 bottom-4 z-20 flex items-center gap-2 sm:right-6">
        <span className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-semibold text-text-2 backdrop-blur">
          <span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${phase === "plain" ? "bg-danger" : "bg-accent"}`} />
          {phase === "plain"
            ? "Your clip"
            : analysing
              ? `Analysing ${Math.round(demoProgress * 100)}%`
              : phase === "labels"
                ? "What the engine sees"
                : "AimStrat analysis"}
        </span>
        <button
          type="button"
          onClick={togglePause}
          className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-semibold text-text-2 backdrop-blur hover:text-text"
          aria-label={paused ? "Play background" : "Pause background"}
        >
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </div>
  );
}

/** One fight's graph, as on the training page: distance from the head over time, moves as coloured bands. */
function FightGraph({ fight, t, width, height, on }: { fight: Fight; t: number; width: number; height: number; on: number }) {
  const W = Math.max(160, width);
  const H = Math.max(70, height);
  const TOP = 8;
  const t0 = fight.ts[0] - 0.12;
  const t1 = fight.ts[fight.ts.length - 1] + 0.12;
  const X = (v: number) => ((v - t0) / (t1 - t0)) * W;
  const Y = (g: number) => H - 4 - (Math.min(g, TOP) / TOP) * (H - 20);
  const upTo = t < 0 ? Infinity : t;
  const pts = fight.ts.map((tt, i) => [tt, fight.gap[i], fight.v[i]] as const).filter(([tt]) => tt <= upTo);
  const gapPath = pts.map(([tt, g], i) => `${i ? "L" : "M"}${X(tt).toFixed(1)},${Y(g).toFixed(1)}`).join("");
  const top = Math.max(60, ...fight.v);
  const speedPath = pts
    .map(([tt, , v], i) => `${i ? "L" : "M"}${X(tt).toFixed(1)},${(H - 4 - Math.sqrt(Math.max(v, 0) / top) * (H - 20) * 0.6).toFixed(1)}`)
    .join("");
  return (
    <div className="rounded-lg border border-[#2a313a] bg-[#171b21]/95 p-2">
      <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-white/80">
        <span className="rounded-sm bg-[#ffd400] px-1.5 text-black">{fight.n}</span>
        Fight {fight.n}
        {fight.kill != null && <span className="ml-auto text-[#ff7b80]">Kill</span>}
      </div>
      <svg width={W - 16} height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full">
        <rect x={0} y={Y(on)} width={W} height={Y(0) - Y(on)} fill="#2a313a" opacity={0.8} />
        {[2, 4, 6].map((v) => (
          <line key={v} x1={0} x2={W} y1={Y(v)} y2={Y(v)} stroke="#2a313a" strokeWidth={1} />
        ))}
        {fight.moves.map((m, i) => {
          const c = (KIND[m.kind] ?? OTHER)[1];
          const x = X(m.t0);
          const w = Math.max(2, X(m.t1) - x);
          return (
            <g key={i} opacity={upTo >= m.t0 ? 1 : 0.15}>
              <rect x={x} y={12} width={w} height={H - 12} fill={c} opacity={0.3} />
              <rect x={x} y={12} width={w} height={4} fill={c} />
            </g>
          );
        })}
        <path d={speedPath} fill="none" stroke="#97a1ad" strokeWidth={1} opacity={0.6} />
        <path d={gapPath} fill="none" stroke="#e7ebf0" strokeWidth={2} strokeLinejoin="round" />
        {fight.moves
          .filter((m) => (m.kind === "flick" || m.kind === "adjust") && m.t1 <= upTo)
          .map((m, i) => {
            let k = 0;
            while (k + 1 < fight.ts.length && fight.ts[k + 1] <= m.t1) k++;
            return (
              <circle key={i} cx={X(m.t1)} cy={Y(fight.gap[k])} r={4} fill={(KIND[m.kind] ?? OTHER)[1]} stroke="#e7ebf0" strokeWidth={1.5} />
            );
          })}
        {fight.kill != null && upTo >= fight.kill && (
          <line x1={X(fight.kill)} x2={X(fight.kill)} y1={12} y2={H} stroke="#c2333a" strokeWidth={2} />
        )}
        {t >= t0 && t <= t1 && <line x1={X(t)} x2={X(t)} y1={0} y2={H} stroke="#7aa2ff" strokeWidth={2} />}
      </svg>
    </div>
  );
}
