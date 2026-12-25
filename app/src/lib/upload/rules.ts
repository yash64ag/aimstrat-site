/*
 * What a clip must be before it is queued. Shared by the browser (checked before uploading, from
 * the file and the video element's metadata) and the server (checked after uploading, from the
 * file's own header: src/lib/upload/mp4.ts). The numbers come from the environment (config.ts).
 */

export type ClipLimits = {
  maxBytes: number;
  minSeconds: number;
  maxSeconds: number;
  minHeight: number;
  minFps: number;
};

export const ACCEPTED_EXTENSIONS = ["mp4", "mov", "m4v"] as const;
export const ACCEPT_ATTR = ".mp4,.mov,.m4v,video/mp4,video/quicktime";

/** Video codecs the engine's decoder is known to read. Others get a warning, not a refusal. */
const KNOWN_CODECS: Record<string, string> = { avc1: "H.264", avc3: "H.264", hvc1: "HEVC", hev1: "HEVC" };

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function contentTypeFor(ext: string): string {
  return ext === "mov" ? "video/quicktime" : "video/mp4";
}

const mb = (b: number) => `${Math.round(b / (1024 * 1024))} MB`;

/** Problems with the file itself (name, size), before anything is read. */
export function checkFile(name: string, size: number, limits: ClipLimits): string[] {
  const problems: string[] = [];
  const ext = extensionOf(name);
  if (ext === "mkv") {
    problems.push("MKV files aren't supported yet. In OBS, use File → Remux Recordings to make an MP4.");
  } else if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) {
    problems.push("Upload an MP4 or MOV video.");
  }
  if (size <= 0) problems.push("The file is empty.");
  if (size > limits.maxBytes) problems.push(`The file is ${mb(size)}; the limit is ${mb(limits.maxBytes)}. Trim the clip to the fights.`);
  return problems;
}

export type VideoFacts = {
  durationS: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  codec?: string | null;
};

/** Problems (refused) and warnings (accepted, but the analysis may be worse) from the video's facts. */
export function checkVideo(v: VideoFacts, limits: ClipLimits): { problems: string[]; warnings: string[] } {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (v.durationS == null) warnings.push("Couldn't read the clip's length; it will be checked during analysis.");
  else if (v.durationS > limits.maxSeconds + 0.5) {
    problems.push(`The clip is ${Math.round(v.durationS)} s long; the limit is ${limits.maxSeconds} s. Trim it to the fights.`);
  } else if (v.durationS < limits.minSeconds) {
    problems.push(`The clip is ${v.durationS.toFixed(1)} s long; it needs at least ${limits.minSeconds} s.`);
  }
  if (v.height != null && v.width != null) {
    const short = Math.min(v.width, v.height);
    if (short < limits.minHeight) problems.push(`The clip is ${v.width}×${v.height}; it needs to be ${limits.minHeight}p or higher.`);
  }
  if (v.fps != null) {
    if (v.fps < limits.minFps) problems.push(`The clip is ${Math.round(v.fps)} fps; it needs at least ${limits.minFps} fps.`);
    else if (v.fps < 50) warnings.push(`The clip is ${Math.round(v.fps)} fps. It will be analysed, but 60 fps gives a better reading.`);
  }
  if (v.codec && !KNOWN_CODECS[v.codec]) {
    warnings.push(`The video is encoded as "${v.codec}". If the analysis fails, export it as H.264 MP4.`);
  }
  return { problems, warnings };
}

/** Part size for multipart uploads: 8 MB, larger for big files (storage allows 10,000 parts). */
export function partSizeFor(size: number): number {
  const min = 8 * 1024 * 1024;
  return Math.max(min, Math.ceil(size / 9000));
}
