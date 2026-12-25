import "server-only";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/*
 * Videos shown on the public pages, from the owner's own gameplay, in public/media:
 *   hero-labels.mp4    the double kill (P_016) behind the home page's headline
 *   example-fight.mp4  the clip the example analysis belongs to (P_021, fixtures/example_result.json)
 * Each is optional: the pages work without it.
 */
const versions = new Map<string, string>();

/**
 * The file's address with a short hash of its content: browsers and Cloudflare keep media for hours, so
 * a replaced video must get a new address or players keep seeing the old one.
 */
function mediaUrl(file: string): string | null {
  const full = path.join(process.cwd(), "public", "media", file);
  if (!fs.existsSync(full)) return null;
  let v = versions.get(full);
  if (!v) {
    v = createHash("sha1").update(fs.readFileSync(full)).digest("hex").slice(0, 10);
    versions.set(full, v);
  }
  return `/media/${file}?v=${v}`;
}

export const exampleVideo = () => mediaUrl("example-fight.mp4");
export const heroLabels = () => mediaUrl("hero-labels.mp4");
export const heroLabelsPoster = () => mediaUrl("hero-labels-poster.jpg");
