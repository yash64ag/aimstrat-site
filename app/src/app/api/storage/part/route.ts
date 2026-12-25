
import { getStorage } from "@/lib/storage";
import { LocalStorage, diskStorageEnabled, verifyLocal } from "@/lib/storage/local";

/** Disk storage: receives one part of a multipart upload (a signed PUT, like S3's). */
export async function PUT(req: Request) {
  if (!diskStorageEnabled()) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const uploadId = q.get("u") ?? "";
  const n = Number(q.get("n"));
  if (!verifyLocal(["part", uploadId, String(n)], Number(q.get("exp")), q.get("sig") ?? "")) {
    return new Response("Signature invalid or expired", { status: 403 });
  }
  const storage = getStorage() as LocalStorage;
  const etag = await storage.putPart(uploadId, n, new Uint8Array(await req.arrayBuffer()));
  return new Response(null, { status: 200, headers: { ETag: etag } });
}
