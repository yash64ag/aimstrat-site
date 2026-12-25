import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { probeVideo } from "@/lib/upload/mp4";
import { checkFile, checkVideo, type ClipLimits } from "@/lib/upload/rules";

const limits: ClipLimits = { maxBytes: 1024 ** 3, minSeconds: 5, maxSeconds: 90, minHeight: 720, minFps: 25 };
let dir = "";
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function make(name: string, args: string[]) {
  const out = path.join(dir, name);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args, out]);
  return out;
}

async function probe(file: string) {
  const buf = fs.readFileSync(file);
  let reads = 0;
  const info = await probeVideo(async (s, e) => {
    reads++;
    return new Uint8Array(buf.subarray(s, e + 1));
  }, buf.length);
  return { info, reads };
}

describe.skipIf(!hasFfmpeg)("reading a video's header", () => {
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "aimstrat-mp4-"));
  });

  const src = (s: number, size: string, rate: number) => ["-f", "lavfi", "-i", `testsrc2=duration=${s}:size=${size}:rate=${rate}`];

  it("reads length, size, frame rate and codec (header at the end)", async () => {
    const f = make("end.mp4", [...src(6, "1280x720", 60), "-c:v", "libx264", "-preset", "ultrafast"]);
    const { info } = await probe(f);
    expect(info.container).toBe("mp4");
    expect(info.durationS).toBeCloseTo(6, 1);
    expect(info.width).toBe(1280);
    expect(info.height).toBe(720);
    expect(info.fps).toBeCloseTo(60, 0);
    expect(info.codec).toBe("avc1");
    expect(checkVideo(info, limits).problems).toEqual([]);
  });

  it("reads a header at the start with few reads", async () => {
    const f = make("start.mp4", [...src(6, "1920x1080", 30), "-c:v", "libx264", "-preset", "ultrafast", "-movflags", "+faststart"]);
    const { info, reads } = await probe(f);
    expect(info.height).toBe(1080);
    expect(info.fps).toBeCloseTo(30, 0);
    expect(reads).toBeLessThanOrEqual(4);
    expect(checkVideo(info, limits).warnings.join(" ")).toMatch(/30 fps/);
  });

  it("reads a MOV and a fragmented MP4", async () => {
    const mov = make("clip.mov", [...src(6, "1280x720", 60), "-c:v", "libx264", "-preset", "ultrafast"]);
    expect((await probe(mov)).info).toMatchObject({ container: "mov", width: 1280, height: 720 });
    const frag = make("frag.mp4", [...src(6, "1280x720", 60), "-c:v", "libx264", "-preset", "ultrafast", "-movflags", "frag_keyframe+empty_moov"]);
    const { info } = await probe(frag);
    expect(info.fragmented).toBe(true);
    expect(info.height).toBe(720);
  });

  it("refuses short, small or long clips and non-videos", async () => {
    const small = make("small.mp4", [...src(2, "640x360", 60), "-c:v", "libx264", "-preset", "ultrafast"]);
    const { info } = await probe(small);
    const { problems } = checkVideo(info, limits);
    expect(problems.join(" ")).toMatch(/at least 5 s/);
    expect(problems.join(" ")).toMatch(/720p/);
    expect(checkVideo({ durationS: 120, width: 1920, height: 1080, fps: 60 }, limits).problems[0]).toMatch(/limit is 90 s/);
    const text = path.join(dir, "notes.mp4");
    fs.writeFileSync(text, "this is not a video at all, just some text padding padding");
    await expect(probe(text)).rejects.toThrow(/isn't an MP4/);
  });
});

describe("file checks", () => {
  it("explains MKV and refuses other types and big files", () => {
    expect(checkFile("match.mkv", 100, limits)[0]).toMatch(/Remux/);
    expect(checkFile("match.avi", 100, limits)[0]).toMatch(/MP4 or MOV/);
    expect(checkFile("match.mp4", 2 * 1024 ** 3, limits)[0]).toMatch(/limit is 1024 MB/);
    expect(checkFile("Match.MP4", 1000, limits)).toEqual([]);
  });
});
