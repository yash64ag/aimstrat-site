/*
 * Reads an MP4 / MOV file's own header ("moov" box) to learn its length, picture size, frame
 * rate and video codec, using byte-range reads only: the video is never downloaded whole and
 * nothing is decoded. Pure TypeScript, no ffmpeg needed on the web server.
 */

export type VideoInfo = {
  container: "mp4" | "mov";
  durationS: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  codec: string | null; // sample entry: avc1 (H.264), hvc1/hev1 (HEVC), av01 (AV1)...
  fragmented: boolean;
};

export type RangeReader = (start: number, end: number) => Promise<Uint8Array>;

type Box = { type: string; start: number; size: number; header: number };

const MAX_MOOV = 64 * 1024 * 1024;

function u32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
}
function u64(b: Uint8Array, o: number): number {
  return u32(b, o) * 2 ** 32 + u32(b, o + 4);
}
function fourcc(b: Uint8Array, o: number): string {
  return String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
}

/** The boxes directly inside b[from..to). */
function children(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = u32(b, o);
    const type = fourcc(b, o + 4);
    let header = 8;
    if (size === 1) {
      if (o + 16 > to) break;
      size = u64(b, o + 8);
      header = 16;
    } else if (size === 0) size = to - o;
    if (size < header || o + size > to) break;
    out.push({ type, start: o, size, header });
    o += size;
  }
  return out;
}

const find = (b: Uint8Array, box: Box, type: string) =>
  children(b, box.start + box.header, box.start + box.size).find((c) => c.type === type);

function readTrack(b: Uint8Array, trak: Box) {
  const mdia = find(b, trak, "mdia");
  if (!mdia) return null;
  const hdlr = find(b, mdia, "hdlr");
  if (!hdlr || fourcc(b, hdlr.start + hdlr.header + 8) !== "vide") return null;

  let width: number | null = null;
  let height: number | null = null;
  const tkhd = find(b, trak, "tkhd");
  if (tkhd) {
    const p = tkhd.start + tkhd.header;
    const v = b[p];
    const o = p + 4 + (v === 1 ? 32 : 20) + 52;
    if (o + 8 <= tkhd.start + tkhd.size) {
      width = Math.round(u32(b, o) / 65536);
      height = Math.round(u32(b, o + 4) / 65536);
    }
  }

  let duration: number | null = null;
  const mdhd = find(b, mdia, "mdhd");
  if (mdhd) {
    const p = mdhd.start + mdhd.header;
    const v = b[p];
    const timescale = v === 1 ? u32(b, p + 20) : u32(b, p + 12);
    const d = v === 1 ? u64(b, p + 24) : u32(b, p + 16);
    if (timescale > 0 && d > 0 && d !== 0xffffffff) duration = d / timescale;
  }

  let codec: string | null = null;
  let samples = 0;
  const minf = find(b, mdia, "minf");
  const stbl = minf && find(b, minf, "stbl");
  if (stbl) {
    const stsd = find(b, stbl, "stsd");
    if (stsd && u32(b, stsd.start + stsd.header + 4) > 0) codec = fourcc(b, stsd.start + stsd.header + 12);
    const stts = find(b, stbl, "stts");
    if (stts) {
      const p = stts.start + stts.header;
      const n = u32(b, p + 4);
      for (let i = 0; i < n && p + 8 + i * 8 + 4 <= stts.start + stts.size; i++) samples += u32(b, p + 8 + i * 8);
    }
  }
  const fps = duration && samples > 0 ? samples / duration : null;
  return { width, height, duration, codec, fps };
}

/** Parses a whole "moov" box (its bytes, header included). */
export function parseMoov(moov: Uint8Array, container: VideoInfo["container"] = "mp4"): VideoInfo {
  const root: Box = { type: "moov", start: 0, size: moov.length, header: 8 };
  let durationS: number | null = null;
  const mvhd = find(moov, root, "mvhd");
  if (mvhd) {
    const p = mvhd.start + mvhd.header;
    const v = moov[p];
    const timescale = v === 1 ? u32(moov, p + 20) : u32(moov, p + 12);
    const d = v === 1 ? u64(moov, p + 24) : u32(moov, p + 16);
    if (timescale > 0 && d > 0 && d !== 0xffffffff) durationS = d / timescale;
    const mvex = find(moov, root, "mvex");
    const mehd = mvex && find(moov, mvex, "mehd");
    if (!durationS && mehd && timescale > 0) {
      const q = mehd.start + mehd.header;
      const fd = moov[q] === 1 ? u64(moov, q + 4) : u32(moov, q + 4);
      if (fd > 0) durationS = fd / timescale;
    }
  }
  const fragmented = Boolean(find(moov, root, "mvex"));
  const video = children(moov, 8, moov.length)
    .filter((c) => c.type === "trak")
    .map((t) => readTrack(moov, t))
    .find((t) => t !== null);
  return {
    container,
    durationS: durationS ?? video?.duration ?? null,
    width: video?.width ?? null,
    height: video?.height ?? null,
    fps: video?.fps ?? null,
    codec: video?.codec ?? null,
    fragmented,
  };
}

/**
 * Finds the "moov" box by walking the top-level boxes (it can be at the start or the end of the
 * file) and parses it. Throws when the file is not an MP4 / MOV.
 */
export async function probeVideo(read: RangeReader, fileSize: number): Promise<VideoInfo> {
  let container: VideoInfo["container"] = "mp4";
  let o = 0;
  for (let i = 0; i < 64 && o + 8 <= fileSize; i++) {
    const h = await read(o, Math.min(o + 15, fileSize - 1));
    if (h.length < 8) break;
    let size = u32(h, 0);
    const type = fourcc(h, 4);
    let header = 8;
    if (size === 1) {
      size = u64(h, 8);
      header = 16;
    } else if (size === 0) size = fileSize - o;
    if (i === 0 && type !== "ftyp" && type !== "moov" && type !== "wide" && type !== "free" && type !== "mdat") {
      throw new Error("This file isn't an MP4 or MOV video.");
    }
    if (type === "ftyp") {
      const f = await read(o, Math.min(o + 11, fileSize - 1));
      if (fourcc(f, 8) === "qt  ") container = "mov";
    }
    if (type === "moov") {
      if (size > MAX_MOOV) throw new Error("The video's header is unusually large.");
      const moov = await read(o, o + size - 1);
      return parseMoov(moov, container);
    }
    if (size < header) break;
    o += size;
  }
  throw new Error("Couldn't find the video's header (is the file complete?).");
}
