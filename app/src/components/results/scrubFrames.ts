"use client";

import { useEffect, useRef, useState } from "react";

/** How many decoded frames stay ready to paint (both sides of the playhead). */
const KEEP_DECODED = 30;

/**
 * Every frame of the clip as a small JPEG, built in the background (scrub.worker.ts), so dragging
 * the timeline can paint the frame under the pointer at once, in either direction.
 */
export class ScrubFrames {
  times: number[] = [];
  private blobs: Blob[] = [];
  total = 0;
  done = false;
  private decoded = new Map<number, ImageBitmap>();
  private decoding = new Map<number, Promise<ImageBitmap | null>>();
  private asked = 0;
  private painted = 0;
  private shown = -1;
  private disposed = false;
  draws = 0;

  add(times: number[], blobs: Blob[]) {
    for (let k = 0; k < times.length; k++) {
      const t = times[k];
      let i = this.times.length;
      while (i > 0 && this.times[i - 1] > t) i--; // frames come in order; this is only a safeguard
      this.times.splice(i, 0, t);
      this.blobs.splice(i, 0, blobs[k]);
    }
  }

  /** The frame showing at time t: the last one that starts at or before it. */
  indexAt(t: number) {
    let lo = 0;
    let hi = this.times.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.times[mid] <= t + 1e-4) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found;
  }

  /** Whether the frames built so far reach time t (they're built from the start of the clip). */
  covers(t: number) {
    const n = this.times.length;
    if (n < 2) return false;
    if (this.done) return true;
    const step = (this.times[n - 1] - this.times[0]) / (n - 1);
    return t <= this.times[n - 1] + step;
  }

  /** Paints the frame at time t on the canvas: at once when it's decoded, else as soon as it is. */
  show(t: number, canvas: HTMLCanvasElement) {
    const i = Math.max(0, this.indexAt(t));
    if (i === this.shown) return;
    const ticket = ++this.asked;
    const ready = this.decoded.get(i);
    if (ready) this.paint(ready, i, ticket, canvas);
    else
      void this.decode(i).then((bitmap) => {
        if (bitmap) this.paint(bitmap, i, ticket, canvas);
      });
    for (const d of [1, -1, 2, -2, 3, -3, 4, 5, 6]) {
      const j = i + d;
      if (j >= 0 && j < this.times.length && this.decoding.size < 6) void this.decode(j);
    }
  }

  private paint(bitmap: ImageBitmap, i: number, ticket: number, canvas: HTMLCanvasElement) {
    if (ticket <= this.painted || this.disposed) return; // a later frame is already up
    this.painted = ticket;
    this.shown = i;
    if (!canvas.width || canvas.dataset.sized !== "1") {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.dataset.sized = "1";
    }
    canvas.getContext("2d", { alpha: false })?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    this.draws++;
    canvas.dataset.draws = String(this.draws);
  }

  private decode(i: number): Promise<ImageBitmap | null> {
    const have = this.decoded.get(i);
    if (have) {
      this.decoded.delete(i); // most recently used goes last
      this.decoded.set(i, have);
      return Promise.resolve(have);
    }
    const pending = this.decoding.get(i);
    if (pending) return pending;
    const p = createImageBitmap(this.blobs[i])
      .then((bitmap) => {
        this.decoding.delete(i);
        if (this.disposed) {
          bitmap.close();
          return null;
        }
        this.decoded.set(i, bitmap);
        while (this.decoded.size > KEEP_DECODED) {
          const [oldest, old] = this.decoded.entries().next().value as [number, ImageBitmap];
          if (oldest === this.shown) break;
          this.decoded.delete(oldest);
          old.close();
        }
        return bitmap;
      })
      .catch(() => {
        this.decoding.delete(i);
        return null;
      });
    this.decoding.set(i, p);
    return p;
  }

  /** Forget which frame is up, so the next show() paints even if it's the same one. */
  reset() {
    this.shown = -1;
  }

  dispose() {
    this.disposed = true;
    for (const b of this.decoded.values()) b.close();
    this.decoded.clear();
    this.blobs = [];
    this.times = [];
  }
}

export type ScrubState = { built: number; total: number; done: boolean; failed: boolean };

/**
 * Builds the clip's scrub frames in a background worker once the page has it. Returns the frames
 * (null until any exist, or when this browser can't build them: then the video seeks as before)
 * and how far along they are.
 */
export function useScrubFrames(videoUrl: string | null, boxWidth: () => number) {
  const frames = useRef<ScrubFrames | null>(null);
  const [state, setState] = useState<ScrubState | null>(null);
  const width = useRef(boxWidth);
  useEffect(() => {
    width.current = boxWidth;
  });

  useEffect(() => {
    if (!videoUrl || typeof Worker === "undefined" || typeof VideoDecoder === "undefined" || typeof OffscreenCanvas === "undefined") return;
    const store = new ScrubFrames();
    let worker: Worker;
    try {
      worker = new Worker(new URL("./scrub.worker.ts", import.meta.url), { type: "module" });
    } catch {
      return;
    }
    // Memory for the frames: more on bigger machines, never so much that a phone struggles.
    const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const budgetBytes = Math.min(320, Math.max(96, memoryGb * 48)) * 1024 * 1024;
    const maxWidth = Math.min(1280, Math.round(width.current() * (window.devicePixelRatio || 1)));
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as
        | { type: "info"; total: number }
        | { type: "frames"; times: number[]; blobs: Blob[] }
        | { type: "done" }
        | { type: "fail"; reason: string };
      if (m.type === "info") {
        store.total = m.total;
        setState({ built: 0, total: m.total, done: false, failed: false });
      } else if (m.type === "frames") {
        store.add(m.times, m.blobs);
        if (!frames.current) frames.current = store;
        setState({ built: store.times.length, total: store.total, done: false, failed: false });
      } else if (m.type === "done") {
        store.done = true;
        setState({ built: store.times.length, total: store.times.length, done: true, failed: false });
        worker.terminate();
      } else if (m.type === "fail") {
        // Keep what was built (the start of the clip); the rest seeks the video as before.
        console.info("[scrub] smooth scrubbing unavailable:", m.reason);
        setState((s) => ({ built: store.times.length, total: s?.total ?? 0, done: false, failed: true }));
        worker.terminate();
      }
    };
    worker.postMessage({ type: "build", url: new URL(videoUrl, location.href).href, maxWidth, budgetBytes });
    return () => {
      worker.terminate();
      store.dispose();
      frames.current = null;
      setState(null);
    };
  }, [videoUrl]);

  return { frames, state };
}
