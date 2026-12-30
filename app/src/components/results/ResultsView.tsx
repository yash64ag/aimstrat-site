"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipReport, Fight } from "@/lib/engine/model";
import { MOVE_INFO } from "@/lib/engine/words";
import { FightDetail } from "./FightDetail";
import { FightTimeline } from "./FightTimeline";
import { GapGraph } from "./GapGraph";
import { type FeedbackSetup, FightReportBox, MisreadForm, ProblemChooser, type Target } from "./MisreadReport";
import { useScrubFrames } from "./scrubFrames";
import { toggleFullscreen, VideoControls } from "./VideoControls";

const SPEEDS = [0.25, 0.5, 1] as const;

/** Which view on the page answers the keyboard: the one last pressed or focused (a report can show several). */
let keyboardOwner: symbol | null = null;
let pageOwner: symbol | null = null;

const inFight = (f: Fight, t: number) => t >= f.from - 0.05 && t <= f.to + 0.05;

/**
 * The results of one clip: the video (or, on the demo, a stand-in clock) with its own controls, the
 * fight timeline as the one to scrub with, and beside them, in tabs, the selected fight's gap graph
 * and diagnosis, and (with `workOn`) what to work on. Keys: ← → one second (Shift: five), , . one
 * frame, Space or K play, F full screen, M mute: at once with `keys="page"` (the clip's own page),
 * else once the view is clicked, until a click elsewhere (so Space still scrolls the home page). With
 * `feedback` (the player's own clip), each fight can be reported as misread, and any problem at the
 * current moment can be reported.
 *
 * Dragging the timeline shows frames built in the background (scrubFrames.ts), so it runs at the
 * screen's rate; the video itself seeks to the exact frame when the drag ends. With `fit` (the clip
 * page, and an open clip in a report, on screens big enough), the view fills the height it's given:
 * the video side doesn't scroll, the Fights tab scrolls on its own.
 */
export function ResultsView({
  report,
  videoUrl,
  duration: givenDuration,
  feedback,
  workOn,
  fps,
  keys = "focus",
  fit = false,
  note,
}: {
  report: ClipReport;
  videoUrl: string | null;
  duration: number | null;
  feedback?: FeedbackSetup;
  /** "What to work on" for this clip: shown as a second tab beside the fights. */
  workOn?: React.ReactNode;
  /** The clip's frame rate, for stepping one frame with , and . (60 when unknown). */
  fps?: number | null;
  /** "page": the keys work as soon as the page opens. "focus": only after a click in the view. */
  keys?: "page" | "focus";
  /** Fill the height it's given, with only the Fights tab scrolling (screens big enough). */
  fit?: boolean;
  /** A small line under the controls (e.g. the engine's version). */
  note?: React.ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const videoBox = useRef<HTMLDivElement>(null);
  const scrubCanvas = useRef<HTMLCanvasElement>(null);
  const canvasOn = useRef(false);
  const { frames, state: scrubState } = useScrubFrames(videoUrl, () => videoBox.current?.clientWidth ?? 960);
  const [time, setTime] = useState(report.fights[0]?.from ?? 0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<number>(videoUrl ? 1 : 0.25);
  const [selectedId, setSelectedId] = useState<string | null>(report.fights[0]?.id ?? null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [tab, setTab] = useState<"fights" | "work">("fights");
  const [fullscreen, setFullscreen] = useState(false);
  const stopAt = useRef<number | null>(null);
  const lastFrame = useRef<number | null>(null);
  const timeRef = useRef(time);
  const scrubbing = useRef(false);
  const resumeAfterScrub = useRef(false);
  const pendingSeek = useRef<number | null>(null);
  const me = useRef(Symbol("results"));
  const [reported, setReported] = useState(feedback?.reported ?? []);
  const [problemOpen, setProblemOpen] = useState(false);
  const [problemTarget, setProblemTarget] = useState<Target | null>(null);
  const [problemSent, setProblemSent] = useState(false);
  const isReported = (fightId: string) => reported.some((r) => r.fightId === fightId);
  const sent = (r: { fightId: string | null; fromS: number }) => setReported((list) => [...list, r]);

  const fights = report.fights;
  const lastFightEnd = Math.max(0, ...fights.map((f) => f.to));
  const duration = videoDuration ?? givenDuration ?? lastFightEnd + 1;
  const frameS = 1 / (fps && fps > 0 ? fps : 60);
  // While playing, the fight under the playhead is the one shown; otherwise the one picked.
  const underPlayhead = playing ? fights.find((x) => time >= x.from - 0.2 && time <= x.to + 0.3) : undefined;
  const selected = underPlayhead ?? fights.find((f) => f.id === selectedId) ?? fights[0] ?? null;
  const keepShown = () => {
    if (underPlayhead) setSelectedId(underPlayhead.id);
  };

  /** The quick frame over the video while dragging; the video takes over once it's at the spot. */
  const showCanvas = (on: boolean) => {
    if (canvasOn.current === on) return;
    canvasOn.current = on;
    if (scrubCanvas.current) scrubCanvas.current.style.visibility = on ? "visible" : "hidden";
    if (!on) frames.current?.reset();
  };
  const hideCanvas = useRef(() => showCanvas(false));
  useEffect(() => {
    hideCanvas.current = () => showCanvas(false);
  });
  const hideCanvasOnceShown = (v: HTMLVideoElement) => {
    let done = false;
    const hide = () => {
      if (done) return;
      done = true;
      if (!scrubbing.current) showCanvas(false);
    };
    if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(hide);
    setTimeout(hide, 150);
  };

  // Keep the clock in step with the video (or run the stand-in clock), every frame while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      let t: number;
      if (video.current) {
        t = video.current.currentTime;
        if (canvasOn.current && !video.current.seeking) hideCanvas.current();
      } else {
        const dt = lastFrame.current == null ? 0 : (now - lastFrame.current) / 1000;
        t = Math.min(duration, timeRef.current + dt * rate);
        if (t >= duration) setPlaying(false);
      }
      lastFrame.current = now;
      if (stopAt.current != null && t >= stopAt.current) {
        stopAt.current = null;
        video.current?.pause();
        setPlaying(false);
      }
      timeRef.current = t;
      setTime(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      lastFrame.current = null;
    };
  }, [playing, rate, duration]);

  /** Moves the playhead now; the video follows, one seek at a time, always to the newest spot. */
  const seek = useCallback(
    (t: number) => {
      const c = Math.min(duration, Math.max(0, t));
      timeRef.current = c;
      setTime(c);
      const v = video.current;
      if (!v) return;
      if (v.seeking) pendingSeek.current = c;
      else v.currentTime = c;
    },
    [duration],
  );

  const play = useCallback(() => {
    if (video.current) void video.current.play();
    setPlaying(true);
  }, []);

  const pause = () => {
    keepShown();
    video.current?.pause();
    setPlaying(false);
  };
  const toggle = () => (playing ? pause() : play());

  const playFight = useCallback(() => {
    if (!selected) return;
    seek(Math.max(0, selected.from - 0.4));
    stopAt.current = selected.to + 0.4;
    play();
  }, [selected, seek, play]);

  // Scrubbing the timeline: the video holds still while dragging and plays on after if it was playing.
  const scrubStart = () => {
    scrubbing.current = true;
    stopAt.current = null;
    resumeAfterScrub.current = playing;
    if (playing) pause();
  };
  const scrub = (t: number) => {
    const store = frames.current;
    const c = Math.min(duration, Math.max(0, t));
    if (scrubbing.current && store && scrubCanvas.current && store.covers(c)) {
      // A built frame, painted at once; the video isn't asked to seek until the drag ends.
      store.show(c, scrubCanvas.current);
      showCanvas(true);
      timeRef.current = c;
      setTime(c);
    } else {
      showCanvas(false);
      seek(c);
    }
    // The graph follows: the picked fight while the playhead is in it, else the fight it's in now.
    setSelectedId((cur) => {
      const current = fights.find((f) => f.id === cur);
      if (current && inFight(current, t)) return cur;
      return fights.find((f) => inFight(f, t))?.id ?? cur;
    });
  };
  const scrubEnd = (t: number) => {
    scrub(t);
    scrubbing.current = false;
    if (canvasOn.current) seek(t); // the exact frame, at full quality, replaces the quick one
    if (resumeAfterScrub.current) play();
  };

  // The keyboard, read through a ref so the listener is added once.
  const keys_ = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    keys_.current = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "ArrowLeft" || k === "ArrowRight") {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        seek(timeRef.current + (k === "ArrowLeft" ? -step : step));
      } else if (k === "," || k === ".") {
        e.preventDefault();
        if (playing) pause();
        seek(timeRef.current + (k === "," ? -frameS : frameS));
      } else if (k === "k" || (k === " " && !el?.closest("button, a, summary"))) {
        e.preventDefault();
        toggle();
      } else if (k === "f" && videoUrl) {
        e.preventDefault();
        toggleFullscreen(player.current, video.current);
      } else if (k === "m" && video.current) {
        e.preventDefault();
        video.current.muted = !video.current.muted;
      }
    };
  });
  useEffect(() => {
    const mine = me.current;
    if (keys === "page") keyboardOwner = pageOwner = mine;
    const onKey = (e: KeyboardEvent) => {
      if (keyboardOwner === mine && !e.altKey && !e.ctrlKey && !e.metaKey) keys_.current(e);
    };
    // A click outside the view hands the keys back to the page (or to the page's own clip).
    const onOutside = (e: PointerEvent) => {
      if (keyboardOwner === mine && keys !== "page" && !root.current?.contains(e.target as Node)) keyboardOwner = pageOwner;
    };
    const onFullscreen = () => setFullscreen(document.fullscreenElement != null && document.fullscreenElement === player.current);
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside, true);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (pageOwner === mine) pageOwner = null;
      if (keyboardOwner === mine) keyboardOwner = pageOwner;
    };
  }, [keys]);
  const takeKeyboard = () => {
    keyboardOwner = me.current;
  };

  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate]);

  // Once the video is known, it opens where the playhead is (the first fight). Its length may load
  // before this page is ready to hear about it.
  const ready = useCallback((v: HTMLVideoElement) => {
    if (Number.isFinite(v.duration)) setVideoDuration(v.duration || null);
    if (v.currentTime === 0 && timeRef.current > 0 && !v.seeking) v.currentTime = timeRef.current;
  }, []);
  useEffect(() => {
    if (video.current && video.current.readyState >= 1) ready(video.current);
  }, [ready]);

  const fightsHere = fights.filter((f) => inFight(f, time));
  const tabs = Boolean(workOn);
  const scrubNote =
    scrubState && !scrubState.done && !scrubState.failed && scrubState.total > 0
      ? `smooth scrubbing ${Math.round((100 * scrubState.built) / scrubState.total)}%`
      : null;
  // With `fit`, a tab's content scrolls inside it and never scrolls the page.
  // (relative: so hidden screen-reader labels inside stay inside it and don't stretch the page)
  const panel = fit ? "fit:relative fit:min-h-0 fit:flex-1 fit:overflow-y-auto fit:overscroll-contain fit:pr-2 scroll-thin" : "";
  const closeProblem = () => {
    setProblemOpen(false);
    setProblemTarget(null);
  };

  return (
    <div
      ref={root}
      className={`grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] ${fit ? "fit:min-h-0 fit:flex-1 fit:grid-rows-[minmax(0,1fr)] fit:gap-5" : ""}`}
      onPointerDownCapture={takeKeyboard}
      onFocusCapture={takeKeyboard}
    >
      {/* The video side: with `fit` it fills the height (the video gives way first on short screens);
          otherwise pinned below the site's header (3.5rem) while the other side scrolls. */}
      <div className={fit ? "flex flex-col gap-3 fit:min-h-0" : "flex flex-col gap-3 lg:sticky lg:top-[4.5rem] lg:self-start"}>
        <div
          ref={player}
          className={fullscreen ? "flex h-full w-full flex-col justify-center gap-4 bg-black p-4 sm:p-8" : "flex flex-col gap-3 fit:min-h-0"}
        >
          <div
            ref={videoBox}
            className={`group relative w-full overflow-hidden bg-black ${
              videoUrl
                ? fullscreen
                  ? "min-h-0 flex-1"
                  : `aspect-video rounded-xl border border-line ${fit ? "fit:min-h-0" : ""}`
                : "h-44 shrink-0 rounded-xl border border-line"
            }`}
          >
            {videoUrl ? (
              <>
                <video
                  ref={video}
                  src={videoUrl}
                  className="h-full w-full cursor-pointer object-contain"
                  playsInline
                  preload="auto"
                  onClick={toggle}
                  onDoubleClick={() => toggleFullscreen(player.current, video.current)}
                  onLoadedMetadata={(e) => ready(e.currentTarget)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => {
                    keepShown();
                    setPlaying(false);
                  }}
                  onSeeked={(e) => {
                    const v = e.currentTarget;
                    if (pendingSeek.current != null) {
                      const t = pendingSeek.current;
                      pendingSeek.current = null;
                      v.currentTime = t;
                      return;
                    }
                    if (scrubbing.current) return;
                    if (canvasOn.current) hideCanvasOnceShown(v);
                    timeRef.current = v.currentTime;
                    setTime(v.currentTime);
                  }}
                />
                <canvas
                  ref={scrubCanvas}
                  aria-hidden
                  data-testid="scrub-canvas"
                  data-scrub-frames={scrubState ? `${scrubState.built}/${scrubState.total}${scrubState.done ? " done" : ""}` : undefined}
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  style={{ visibility: "hidden" }}
                />
                <VideoControls
                  video={video}
                  src={videoUrl}
                  fullscreenTarget={player}
                  playing={playing}
                  time={time}
                  duration={duration}
                  rate={rate}
                  onRate={setRate}
                  onToggle={toggle}
                  fullscreen={fullscreen}
                />
              </>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
                <div className="text-4xl font-semibold tabular text-white">{time.toFixed(2)} s</div>
                <p className="max-w-sm text-sm text-white/60">
                  Your clip plays here, with the graph and timeline following it. This example has no video.
                </p>
              </div>
            )}
          </div>
          <div className="shrink-0">
            <FightTimeline
              fights={fights}
              duration={duration}
              time={time}
              selected={selected?.id ?? null}
              onScrubStart={scrubStart}
              onScrub={scrub}
              onScrubEnd={scrubEnd}
              onSelect={setSelectedId}
              note={scrubNote}
            />
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" onClick={toggle} className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-ink">
            {playing ? "Pause" : "Play"}
          </button>
          {selected && (
            <button type="button" onClick={playFight} className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium">
              Play fight {selected.index}
            </button>
          )}
          <span className="ml-auto inline-flex overflow-hidden rounded-md border border-line" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={rate === s}
                onClick={() => setRate(s)}
                className={`px-2.5 py-1.5 text-xs tabular ${rate === s ? "bg-surface-2 font-semibold" : "bg-surface text-text-3"}`}
              >
                {s}×
              </button>
            ))}
          </span>
        </div>
        <p className="hidden shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-3 sm:flex" aria-label="Keyboard shortcuts">
          <span>
            <Kbd>←</Kbd> <Kbd>→</Kbd> 1 s
          </span>
          <span>
            <Kbd>Shift</Kbd> + <Kbd>←</Kbd> <Kbd>→</Kbd> 5 s
          </span>
          <span>
            <Kbd>,</Kbd> <Kbd>.</Kbd> one frame
          </span>
          <span>
            <Kbd>Space</Kbd> play / pause
          </span>
        </p>
        {feedback && (
          <p className="shrink-0 text-xs text-text-3">
            {problemSent && <span className="text-accent">Reported, thanks. </span>}
            Did your analysis misread something?{" "}
            <button
              type="button"
              onClick={() => {
                pause();
                setProblemOpen(true);
              }}
              className="font-medium text-text-2 underline hover:text-text"
              data-testid="report-problem"
            >
              Report a problem here
            </button>
            , such as a missed fight or a falsely flagged enemy.
          </p>
        )}
        {note && <p className="shrink-0 text-[11px] text-text-3">{note}</p>}
      </div>

      <div className={`min-w-0 ${fit ? "fit:flex fit:min-h-0 fit:flex-col" : ""}`}>
        {tabs && (
          <div role="tablist" aria-label="Analysis" className="mb-3 flex shrink-0 gap-1 rounded-lg border border-line bg-surface p-1">
            <TabButton active={tab === "fights"} onClick={() => setTab("fights")} testId="tab-fights">
              Fights
              <span className={`ml-1.5 rounded px-1.5 text-xs tabular ${tab === "fights" ? "bg-black/15" : "bg-surface-2"}`}>{fights.length}</span>
            </TabButton>
            <TabButton active={tab === "work"} onClick={() => setTab("work")} testId="tab-work">
              What to work on
            </TabButton>
          </div>
        )}
        <div className={`space-y-4 ${panel}`} hidden={tabs && tab !== "fights"} role={tabs ? "tabpanel" : undefined} data-testid="fights-panel">
          {fights.length > 1 && (
            <div className={`flex flex-wrap gap-1.5 ${fit ? "fit:sticky fit:top-0 fit:z-10 fit:bg-bg fit:pb-2" : ""}`} role="group" aria-label="Fights">
              {fights.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={f.id === selected?.id}
                  onClick={() => {
                    pause();
                    setSelectedId(f.id);
                    seek(f.from);
                  }}
                  className={`rounded-md px-3 py-1 text-sm ${
                    f.id === selected?.id ? "bg-text font-semibold text-bg" : "border border-line bg-surface text-text-2"
                  }`}
                >
                  Fight {f.index}
                  {feedback && isReported(f.id) && (
                    <span className="ml-1 opacity-70" title="You reported this fight">
                      ⚑
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          {selected ? (
            <>
              <div className="rounded-xl border border-line bg-surface p-3">
                <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-text-3">
                  <span className="font-medium text-text-2">Distance from the head, in head widths</span>
                  <span className="ml-auto flex flex-wrap gap-x-3">
                    {(["flick", "adjust", "track"] as const).map((k) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span className="h-2 w-3 rounded-sm" style={{ background: MOVE_INFO[k].colour }} aria-hidden />
                        {MOVE_INFO[k].label}
                      </span>
                    ))}
                  </span>
                </div>
                <GapGraph fight={selected} onHeadHeads={report.onHeadHeads} time={time} onSeek={seek} />
              </div>
              <FightDetail fight={selected} />
              {feedback && (
                <FightReportBox
                  key={selected.id}
                  setup={feedback}
                  fight={{ id: selected.id, index: selected.index }}
                  reported={isReported(selected.id)}
                  onSent={sent}
                  onOpen={pause}
                />
              )}
            </>
          ) : (
            <p className="text-text-2">The engine found no enemy fights in this clip.</p>
          )}
        </div>
        {tabs && (
          <div className={panel} hidden={tab !== "work"} role="tabpanel" data-testid="work-panel">
            <p className="mb-3 text-sm text-text-3">From the fights in this clip, most important first.</p>
            {workOn}
          </div>
        )}
      </div>
      {feedback && (problemOpen || problemTarget) && (
        <Dialog label="Report a problem" onClose={closeProblem}>
          {problemTarget ? (
            <MisreadForm
              key={problemTarget.kind === "fight" ? problemTarget.fightId : problemTarget.kind}
              setup={feedback}
              target={problemTarget}
              onClose={() => setProblemTarget(null)}
              onSent={(r) => {
                sent(r);
                closeProblem();
                setProblemSent(true);
              }}
            />
          ) : (
            <ProblemChooser at={Math.round(time * 10) / 10} fights={fightsHere} onPick={setProblemTarget} onClose={closeProblem} />
          )}
        </Dialog>
      )}
    </div>
  );
}

/** A box over the page (Escape or a click outside closes it). */
function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={label} className="scroll-thin max-h-[88dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-xl bg-surface">
        {children}
      </div>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-grid min-w-5 place-items-center rounded border border-line bg-surface-2 px-1 py-px font-sans text-[10px] font-medium text-text-2">
      {children}
    </kbd>
  );
}

function TabButton({ active, onClick, children, testId }: { active: boolean; onClick: () => void; children: React.ReactNode; testId: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      data-testid={testId}
      className={`flex flex-1 items-center justify-center rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
        active ? "bg-accent text-accent-ink" : "text-text-2 hover:bg-surface-2 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}
