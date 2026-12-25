import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config, isProduction } from "@/lib/config";
import type { Storage } from "./index";

/*
 * Storage on this machine's disk: files under LOCAL_DATA_DIR/storage, with signed URLs served by
 * /api/storage. It behaves like the S3 driver (parts PUT by the browser, ranges, signed reads).
 * Used in development ("local") and on a single production server ("disk", docs/SERVER.md).
 */

/** Whether the /api/storage routes are on: always for "disk", for "local" only in development. */
export function diskStorageEnabled(): boolean {
  return config.STORAGE_DRIVER === "disk" || (config.STORAGE_DRIVER === "local" && !isProduction);
}

const secret = () => crypto.createHash("sha256").update(`disk-storage:${config.BETTER_AUTH_SECRET}`).digest();

export function signLocal(parts: string[], exp: number): string {
  return crypto.createHmac("sha256", secret()).update([...parts, String(exp)].join("\n")).digest("base64url");
}

export function verifyLocal(parts: string[], exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const want = Buffer.from(signLocal(parts, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

const safe = (s: string) => {
  if (!/^[A-Za-z0-9._/-]+$/.test(s) || s.includes("..")) throw new Error("Bad storage key");
  return s;
};

export class LocalStorage implements Storage {
  root = path.resolve(config.LOCAL_DATA_DIR, "storage");

  objectPath(key: string) {
    return path.join(this.root, "objects", safe(key));
  }

  partPath(uploadId: string, n: number) {
    return path.join(this.root, "multipart", safe(uploadId), String(n));
  }

  async createMultipart(key: string) {
    void key;
    const uploadId = crypto.randomUUID();
    fs.mkdirSync(path.join(this.root, "multipart", uploadId), { recursive: true });
    return { uploadId };
  }

  async signPart(key: string, uploadId: string, partNumber: number, expiresInS: number) {
    const exp = Math.floor(Date.now() / 1000) + expiresInS;
    const sig = signLocal(["part", uploadId, String(partNumber)], exp);
    const q = new URLSearchParams({ u: uploadId, n: String(partNumber), exp: String(exp), sig });
    return `${config.APP_URL}/api/storage/part?${q}`;
  }

  /** Called by the storage route with the body of a part. */
  async putPart(uploadId: string, n: number, body: Uint8Array): Promise<string> {
    const dir = path.join(this.root, "multipart", safe(uploadId));
    if (!fs.existsSync(dir)) throw new Error("No such upload");
    fs.writeFileSync(this.partPath(uploadId, n), body);
    return `"${crypto.createHash("md5").update(body).digest("hex")}"`;
  }

  async listParts(key: string, uploadId: string) {
    void key;
    const dir = path.join(this.root, "multipart", safe(uploadId));
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .sort((a, b) => a - b)
      .map((n) => {
        const buf = fs.readFileSync(this.partPath(uploadId, n));
        return { partNumber: n, etag: `"${crypto.createHash("md5").update(buf).digest("hex")}"`, size: buf.length };
      });
  }

  async completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]) {
    const out = this.objectPath(key);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const fd = fs.openSync(out, "w");
    try {
      for (const p of [...parts].sort((a, b) => a.partNumber - b.partNumber)) {
        fs.writeSync(fd, fs.readFileSync(this.partPath(uploadId, p.partNumber)));
      }
    } finally {
      fs.closeSync(fd);
    }
    fs.rmSync(path.join(this.root, "multipart", safe(uploadId)), { recursive: true, force: true });
  }

  async abortMultipart(key: string, uploadId: string) {
    void key;
    fs.rmSync(path.join(this.root, "multipart", safe(uploadId)), { recursive: true, force: true });
  }

  async readRange(key: string, start: number, end: number) {
    const fd = fs.openSync(this.objectPath(key), "r");
    try {
      const size = fs.fstatSync(fd).size;
      const last = Math.min(end, size - 1);
      if (last < start) return new Uint8Array();
      const buf = Buffer.alloc(last - start + 1);
      fs.readSync(fd, buf, 0, buf.length, start);
      return new Uint8Array(buf);
    } finally {
      fs.closeSync(fd);
    }
  }

  async size(key: string) {
    try {
      return fs.statSync(this.objectPath(key)).size;
    } catch {
      return null;
    }
  }

  async signGet(key: string, expiresInS: number) {
    const exp = Math.floor(Date.now() / 1000) + expiresInS;
    const sig = signLocal(["get", key], exp);
    const q = new URLSearchParams({ k: key, exp: String(exp), sig });
    return `${config.APP_URL}/api/storage/object?${q}`;
  }

  async delete(key: string) {
    fs.rmSync(this.objectPath(key), { force: true });
  }
}
