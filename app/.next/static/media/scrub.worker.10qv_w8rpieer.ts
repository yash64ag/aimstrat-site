/// <reference lib="webworker" />
/**
 * Builds the frames for smooth scrubbing, off the page's main thread: downloads the clip, reads
 * its frames out of the MP4 (mp4box), decodes every one with the browser's video decoder
 * (WebCodecs, hardware where there is one), shrinks it to the player's size and keeps it as a
 * JPEG. The page then shows these while the timeline is dragged, instead of asking the video to
 * seek (which decodes from the last keyframe, often seconds back, for every move).
 *
 * In:  { type: "build", url, maxWidth, budgetBytes }
 * Out: { type: "info", total, width, height }, then { type: "frames", times, blobs } in batches,
 *      then { type: "done" } or, at any point, { type: "fail", reason }.
 */
import { createFile, DataStream, Endianness, MP4BoxBuffer, type Movie, type Sample } from "mp4box";

type Build = { type: "build"; url: string; maxWidth: number; budgetBytes: number };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: unknown) => scope.postMessage(m);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Bytes a JPEG of game footage takes per pixel at QUALITY, roughly (corrected as frames come in). */
const BYTES_PER_PIXEL = 0.1;
const QUALITY = 0.82;
const MIN_WIDTH = 320;
// The whole file sits in this worker while its frames are decoded: past this, the player seeks as before.
const MAX_DOWNLOAD = 400 * 2 ** 20;

scope.onmessage = (e: MessageEvent<Build>) => {
  if (e.data?.type === "build") {
    build(e.data).catch((err: unknown) => post({ type: "fail", reason: err instanceof Error ? err.message : String(err) }));
  }
};

async function build({ url, maxWidth, budgetBytes }: Build) {
  if (typeof VideoDecoder === "undefined" || typeof OffscreenCanvas === "undefined") {
    return post({ type: "fail", reason: "This browser can't decode video frames by itself." });
  }
  const { track, samples, description } = await readMp4(url);
  const src = track.video ?? { width: track.track_width, height: track.track_height };
  const config: VideoDecoderConfig = {
    codec: track.codec,
    codedWidth: src.width,
    codedHeight: src.height,
    ...(description ? { description } : {}),
  };
  if (!(await VideoDecoder.isConfigSupported(config)).supported) {
    return post({ type: "fail", reason: `Can't decode ${track.codec} here.` });
  }

  // As sharp as the player shows it, unless that would take more memory than the budget allows.
  const total = samples.length;
  const aspect = src.width / src.height;
  const byBudget = Math.sqrt((budgetBytes / total / BYTES_PER_PIXEL) * aspect);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  let width = even(Math.max(MIN_WIDTH, Math.min(maxWidth, src.width, byBudget)));
  let canvas = new OffscreenCanvas(width, even(width / aspect));
  let ctx = canvas.getContext("2d", { alpha: false })!;
  post({ type: "info", total, width: canvas.width, height: canvas.height });

  let minCts = Infinity;
  for (const s of samples) minCts = Math.min(minCts, s.cts);

  const waiting: VideoFrame[] = [];
  let busy = false;
  let failed: unknown = null;
  let built = 0;
  let bytes = 0;
  let times: number[] = [];
  let blobs: Blob[] = [];
  let lastPost = 0;
  const send = () => {
    if (!times.length) return;
    post({ type: "frames", times, blobs });
    times = [];
    blobs = [];
    lastPost = performance.now();
  };

  // Each decoded frame, in the order it's shown: shrink it, keep it as a JPEG, let the frame go.
  const pump = async () => {
    if (busy) return;
    busy = true;
    try {
      while (waiting.length) {
        const frame = waiting.shift()!;
        ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
        const t = frame.timestamp / 1e6;
        frame.close();
        const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
        times.push(t);
        blobs.push(blob);
        built++;
        bytes += blob.size;
        if (times.length >= 24 || performance.now() - lastPost > 250) send();
        // Over budget at this size: smaller frames from here on (the player scales them up).
        if (built % 30 === 0 && built < total) {
          const projected = (bytes / built) * total;
          if (projected > budgetBytes * 1.05 && width > MIN_WIDTH) {
            width = even(Math.max(MIN_WIDTH, width * Math.sqrt(budgetBytes / projected)));
            canvas = new OffscreenCanvas(width, even(width / aspect));
            ctx = canvas.getContext("2d", { alpha: false })!;
          }
        }
      }
    } catch (err) {
      failed = err;
    } finally {
      busy = false;
    }
  };

  const decoder = new VideoDecoder({
    output: (frame) => {
      waiting.push(frame);
      void pump();
    },
    error: (err) => {
      failed = err;
    },
  });
  decoder.configure(config);
  for (const s of samples) {
    while (!failed && (decoder.decodeQueueSize > 6 || waiting.length > 6)) await sleep(1);
    if (failed) break;
    decoder.decode(
      new EncodedVideoChunk({
        type: s.is_sync ? "key" : "delta",
        timestamp: Math.round(((s.cts - minCts) * 1e6) / s.timescale),
        duration: Math.round((s.duration * 1e6) / s.timescale),
        data: s.data!,
      }),
    );
    s.data = undefined; // the decoder has its own copy
  }
  if (!failed) await decoder.flush().catch((err) => (failed = err));
  while (busy || waiting.length) {
    if (!busy) void pump();
    await sleep(5);
  }
  decoder.close();
  send();
  if (failed) throw failed instanceof Error ? failed : new Error(String(failed));
  post({ type: "done", bytes });
}

/** The clip's video track, its frames in decoding order, and the decoder setup it needs. */
async function readMp4(url: string) {
  const res = await fetch(url, { priority: "low" } as RequestInit);
  if (!res.ok || !res.body) throw new Error(`Couldn't download the clip (${res.status}).`);
  const tooBig = () => new Error(`The clip is over ${MAX_DOWNLOAD / 2 ** 20} MB: too big to hold in memory here.`);
  if (Number(res.headers.get("content-length")) > MAX_DOWNLOAD) {
    void res.body.cancel();
    throw tooBig();
  }
  const file = createFile(true); // keep the frames' data: recorders often write the header last
  let movie: Movie | null = null;
  let error: string | null = null;
  const samples: Sample[] = [];
  file.onError = (_module: string, message: string) => {
    error = message;
  };
  file.onSamples = (_id: number, _user: unknown, s: Sample[]) => {
    for (const x of s) samples.push(x);
  };
  file.onReady = (m: Movie) => {
    movie = m;
    const v = m.videoTracks[0];
    if (v) {
      file.setExtractionOptions(v.id, null, { nbSamples: 500 });
      file.start();
    }
  };
  const reader = res.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.byteLength > MAX_DOWNLOAD) {
      void reader.cancel();
      throw tooBig();
    }
    file.appendBuffer(MP4BoxBuffer.fromArrayBuffer(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength), at));
    at += value.byteLength;
  }
  file.flush();
  const m = movie as Movie | null;
  if (error) throw new Error(error);
  const track = m?.videoTracks[0];
  if (!track || !samples.length) throw new Error("No video frames found in the clip.");

  let description: Uint8Array | undefined;
  const trak = file.getTrackById(track.id) as unknown as {
    mdia: { minf: { stbl: { stsd: { entries: Record<string, { write(s: DataStream): void } | undefined>[] } } } };
  };
  for (const entry of trak.mdia.minf.stbl.stsd.entries) {
    const box = entry.avcC ?? entry.hvcC ?? entry.vpcC ?? entry.av1C;
    if (box) {
      const stream = new DataStream(undefined, 0, Endianness.BIG_ENDIAN);
      box.write(stream);
      description = new Uint8Array(stream.buffer, 8); // without the box's own header
      break;
    }
  }
  return { track, samples, description };
}
