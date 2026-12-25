import "server-only";
import { config } from "@/lib/config";
import { LocalStorage } from "./local";
import { S3Storage } from "./s3";

/**
 * Private object storage for clips. Browsers upload parts straight to it with short-lived signed
 * URLs (the video never passes through the web server), and the worker downloads with one.
 * Nothing in the bucket is public.
 */
export interface Storage {
  createMultipart(key: string, contentType: string): Promise<{ uploadId: string }>;
  /** A URL the browser can PUT one part to. Part numbers start at 1. */
  signPart(key: string, uploadId: string, partNumber: number, expiresInS: number): Promise<string>;
  /** The parts stored so far (to resume an upload, and to complete it). */
  listParts(key: string, uploadId: string): Promise<{ partNumber: number; etag: string; size: number }[]>;
  completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;
  /** Bytes start..end (inclusive) of a stored object. */
  readRange(key: string, start: number, end: number): Promise<Uint8Array>;
  size(key: string): Promise<number | null>;
  /** A URL to read the object (video player, worker). */
  signGet(key: string, expiresInS: number): Promise<string>;
  delete(key: string): Promise<void>;
}

const g = globalThis as unknown as { __aimstratStorage?: Storage };

export function getStorage(): Storage {
  if (!g.__aimstratStorage) {
    // "local" (development) and "disk" (a production server's own disk) are the same driver.
    g.__aimstratStorage = config.STORAGE_DRIVER === "s3" ? new S3Storage() : new LocalStorage();
  }
  return g.__aimstratStorage;
}

export function clipKey(userId: string, clipId: string, ext: string): string {
  return `clips/${userId}/${clipId}.${ext}`;
}
