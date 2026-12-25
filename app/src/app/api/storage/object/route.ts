import fs from "node:fs";
import { Readable } from "node:stream";

import { getStorage } from "@/lib/storage";
import { LocalStorage, diskStorageEnabled, verifyLocal } from "@/lib/storage/local";

/** Disk storage: a signed read of a stored clip, with byte ranges (the video player seeks). */
export async function GET(req: Request) {
  if (!diskStorageEnabled()) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const key = q.get("k") ?? "";
  if (!verifyLocal(["get", key], Number(q.get("exp")), q.get("sig") ?? "")) {
    return new Response("Signature invalid or expired", { status: 403 });
  }
  const file = (getStorage() as LocalStorage).objectPath(key);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  const size = fs.statSync(file).size;
  const type = key.endsWith(".mov") ? "video/quicktime" : "video/mp4";
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start >= size || end < start) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const body = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
    return new Response(body, {
      status: 206,
      headers: {
        "Content-Type": type,
        "Content-Length": String(end - start + 1),
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
      },
    });
  }
  const body = Readable.toWeb(fs.createReadStream(file)) as ReadableStream;
  return new Response(body, {
    headers: { "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" },
  });
}
