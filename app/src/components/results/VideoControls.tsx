"use client";

import { useEffect, useRef, useState } from "react";

const SPEEDS = [0.25, 0.5, 1] as const;

/**
 * The bar over the video, in place of the browser's own controls: play, time, volume, fullscreen and
 * a menu (speed, picture in picture, download). There is no progress bar here on purpose: the fight
 * timeline under the video is the one to scrub with.
 */
export function VideoControls({
  video,
  src,
  fullscreenTarget,
  playing,
  time,
  duration,
  rate,
  onRate,
  onToggle,
  fullscreen,
}: {
  video: React.RefObject<HTMLVideoElement | null>;
  src: string;
  fullscreenTarget: React.RefObject<HTMLElement | null>;
  playing: boolean;
  time: number;
  duration: number;
  rate: number;
  onRate: (r: number) => void;
  onToggle: () => void;
  fullscreen: boolean;
}) {
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [menu, setMenu] = useState(false);
  const menuBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const sync = () => {
      setMuted(v.muted);
      setVolume(v.volume);
    };
    sync();
    v.addEventListener("volumechange", sync);
    return () => v.removeEventListener("volumechange", sync);
  }, [video]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuBox.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  const pipOk = typeof document !== "undefined" && "pictureInPictureEnabled" in document && document.pictureInPictureEnabled;

  return (
    <div
      className={`absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2 pb-1.5 pt-6 text-white transition-opacity duration-200 ${
        playing && !menu ? "opacity-0 group-hover:opacity-100 focus-within:opacity-100" : "opacity-100"
      }`}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <IconButton label={playing ? "Pause" : "Play"} onClick={onToggle} testId="player-toggle">
        {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
      </IconButton>
      <span className="px-1 text-xs tabular text-white/90" data-testid="player-time">
        {time.toFixed(1)} / {duration.toFixed(1)} s
      </span>
      <span className="flex-1" />
      <span className="group/vol flex items-center">
        <IconButton
          label={muted || volume === 0 ? "Unmute" : "Mute"}
          onClick={() => setSound(video.current, { muted: !(muted || volume === 0) })}
        >
          {muted || volume === 0 ? (
            <path d="M4 9v6h4l5 4V5L8 9H4zm12.6 3 2.2-2.2-1.1-1.1-2.2 2.2-2.2-2.2-1.1 1.1 2.2 2.2-2.2 2.2 1.1 1.1 2.2-2.2 2.2 2.2 1.1-1.1z" />
          ) : (
            <path d="M4 9v6h4l5 4V5L8 9H4zm11.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM13 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
          )}
        </IconButton>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          onChange={(e) => setSound(video.current, { volume: Number(e.target.value) })}
          aria-label="Volume"
          className="w-0 cursor-pointer accent-white opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 focus:w-20 focus:opacity-100"
        />
      </span>
      <IconButton
        label={fullscreen ? "Exit full screen" : "Full screen"}
        onClick={() => toggleFullscreen(fullscreenTarget.current, video.current)}
      >
        {fullscreen ? (
          <path d="M8 4v4H4v2h6V4H8zm8 0h-2v6h6V8h-4V4zM4 14v2h4v4h2v-6H4zm10 0v6h2v-4h4v-2h-6z" />
        ) : (
          <path d="M4 4v6h2V6h4V4H4zm10 0v2h4v4h2V4h-6zM6 14H4v6h6v-2H6v-4zm12 0v4h-4v2h6v-6h-2z" />
        )}
      </IconButton>
      <div ref={menuBox} className="relative">
        <IconButton label="More options" onClick={() => setMenu((m) => !m)}>
          <path d="M12 7.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zm0 6.25a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5zM12 20a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5z" />
        </IconButton>
        {menu && (
          <div role="menu" className="absolute bottom-full right-0 mb-2 w-52 overflow-hidden rounded-lg border border-white/10 bg-neutral-900 py-1 text-sm shadow-xl">
            <div className="px-3 pb-1 pt-1.5 text-xs text-white/50">Speed</div>
            <div className="flex gap-1 px-2 pb-2">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="menuitemradio"
                  aria-checked={rate === s}
                  onClick={() => onRate(s)}
                  className={`flex-1 rounded px-2 py-1 text-xs tabular ${rate === s ? "bg-white/20 font-semibold" : "hover:bg-white/10"}`}
                >
                  {s}×
                </button>
              ))}
            </div>
            {pipOk && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  if (document.pictureInPictureElement) void document.exitPictureInPicture();
                  else void video.current?.requestPictureInPicture();
                }}
                className="block w-full px-3 py-2 text-left hover:bg-white/10"
              >
                Picture in picture
              </button>
            )}
            {src && (
              <a role="menuitem" href={src} download onClick={() => setMenu(false)} className="block px-3 py-2 hover:bg-white/10">
                Download
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Mute or unmute (back to full volume if it was at zero), or set the volume (zero mutes). */
export function setSound(v: HTMLVideoElement | null, to: { muted?: boolean; volume?: number }) {
  if (!v) return;
  if (to.volume != null) {
    v.volume = to.volume;
    v.muted = to.volume === 0;
  } else if (to.muted != null) {
    v.muted = to.muted;
    if (!to.muted && v.volume === 0) v.volume = 1;
  }
}

/** Full screen for the player (video and timeline together); on iPhone, which only allows the video itself, the video. */
export function toggleFullscreen(target: HTMLElement | null, video: HTMLVideoElement | null) {
  if (document.fullscreenElement) return void document.exitFullscreen();
  if (target?.requestFullscreen) return void target.requestFullscreen();
  (video as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
}

function IconButton({ label, onClick, children, testId }: { label: string; onClick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-testid={testId}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-md hover:bg-white/15 focus-visible:bg-white/15"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
