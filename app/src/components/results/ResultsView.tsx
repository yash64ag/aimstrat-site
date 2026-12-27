"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipReport } from "@/lib/engine/model";
import { MOVE_INFO } from "@/lib/engine/words";
import { FightDetail } from "./FightDetail";
import { FightTimeline } from "./FightTimeline";
import { GapGraph } from "./GapGraph";
import { type FeedbackSetup, FightReportBox, MisreadForm } from "./MisreadReport";

const SPEEDS = [0.25, 0.5, 1] as const;

/**
 * The results of one clip: the video (or, on the demo, a stand-in clock), the fight timeline,
 * the selected fight's gap graph kept in step with the video, and the fight's diagnosis. With
 * `feedback` (the player's own clip), each fight can be reported as misread, and a missed fight can
 * be reported at the current moment of the video.
 */
export function ResultsView({
  report,
  videoUrl,
  duration: givenDuration,
  feedback,
}: {
  report: ClipReport;
  videoUrl: string | null;
  duration: number | null;
  feedback?: FeedbackSetup;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(report.fights[0]?.from ?? 0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<number>(videoUrl ? 1 : 0.25);
  const [selectedId, setSelectedId] = useState<string | null>(report.fights[0]?.id ?? null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const stopAt = useRef<number | null>(null);
  const lastFrame = useRef<number | null>(null);
  const timeRef = useRef(time);
  const [reported, setReported] = useState(feedback?.reported ?? []);
  const [missedAt, setMissedAt] = useState<number | null>(null);
  const [missedSent, setMissedSent] = useState(false);
  const isReported = (fightId: string) => reported.some((r) => r.fightId === fightId);
  const sent = (r: { fightId: string | null; fromS: number }) => setReported((list) => [...list, r]);

  const lastFightEnd = Math.max(0, ...report.fights.map((f) => f.to));
  const duration = videoDuration ?? givenDuration ?? lastFightEnd + 1;
  // While playing, the fight under the playhead is the one shown; otherwise the one picked.
  const underPlayhead = playing ? report.fights.find((x) => time >= x.from - 0.2 && time <= x.to + 0.3) : undefined;
  const selected = underPlayhead ?? report.fights.find((f) => f.id === selectedId) ?? report.fights[0] ?? null;
  const keepShown = () => {
    if (underPlayhead) setSelectedId(underPlayhead.id);
  };

  // Keep the clock in step with the video (or run the stand-in clock), every frame while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      let t: number;
      if (video.current) {
        t = video.current.currentTime;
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

  const seek = useCallback((t: number) => {
    const c = Math.max(0, t);
    timeRef.current = c;
    setTime(c);
    if (video.current) video.current.currentTime = c;
  }, []);

  const play = useCallback(() => {
    if (video.current) void video.current.play();
    setPlaying(true);
  }, []);

  const pause = () => {
    keepShown();
    video.current?.pause();
    setPlaying(false);
  };

  const playFight = useCallback(() => {
    if (!selected) return;
    seek(Math.max(0, selected.from - 0.4));
    stopAt.current = selected.to + 0.4;
    play();
  }, [selected, seek, play]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate]);

  // The video's length may load before this page is ready to hear about it.
  useEffect(() => {
    const v = video.current;
    if (v && v.readyState >= 1 && Number.isFinite(v.duration)) setVideoDuration(v.duration);
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
        <div
          className={`relative w-full overflow-hidden rounded-xl border border-line bg-black ${videoUrl ? "aspect-video" : "h-44"}`}
        >
          {videoUrl ? (
            <video
              ref={video}
              src={videoUrl}
              className="h-full w-full"
              playsInline
              preload="metadata"
              controls
              onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration || null)}
              onPlay={() => setPlaying(true)}
              onPause={() => {
                keepShown();
                setPlaying(false);
              }}
              onSeeked={(e) => {
                timeRef.current = e.currentTarget.currentTime;
                setTime(e.currentTarget.currentTime);
              }}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
              <div className="text-4xl font-semibold tabular text-white">{time.toFixed(2)} s</div>
              <p className="max-w-sm text-sm text-white/60">
                Your clip plays here, with the graph and timeline following it. This example has no video.
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={playing ? pause : play}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-accent-ink"
          >
            {playing ? "Pause" : "Play"}
          </button>
          {selected && (
            <button
              type="button"
              onClick={playFight}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium"
            >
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
        <FightTimeline
          fights={report.fights}
          duration={duration}
          time={time}
          selected={selected?.id ?? null}
          onSeek={seek}
          onSelect={setSelectedId}
        />
        {feedback &&
          (missedAt != null ? (
            <MisreadForm
              setup={feedback}
              target={{ kind: "missed", at: missedAt }}
              onClose={() => setMissedAt(null)}
              onSent={(r) => {
                sent(r);
                setMissedAt(null);
                setMissedSent(true);
              }}
            />
          ) : (
            <p className="text-xs text-text-3">
              {missedSent && <span className="text-accent">Reported, thanks. </span>}
              Did the engine miss a fight?{" "}
              <button
                type="button"
                onClick={() => {
                  pause();
                  setMissedAt(Math.round(timeRef.current * 10) / 10);
                }}
                className="underline hover:text-text"
                data-testid="missed-fight"
              >
                Report one at {time.toFixed(1)} s
              </button>{" "}
              (pause the video where it happens first).
            </p>
          ))}
      </div>

      <div className="min-w-0 space-y-5">
        {report.fights.length > 1 && (
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Fights">
            {report.fights.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={f.id === selected?.id}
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
    </div>
  );
}
