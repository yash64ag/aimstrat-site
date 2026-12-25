"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ACCEPT_ATTR, checkFile, checkVideo, type ClipLimits } from "@/lib/upload/rules";

/*
 * Uploads a clip straight to storage in parts (8 MB+ each, three at a time), with signed URLs
 * from the app. If the page closes or the connection drops, choosing the same file again resumes
 * from the parts already stored: the app asks storage which parts it has.
 */

type Phase =
  | { kind: "idle" }
  | { kind: "checking"; file: File }
  | { kind: "refused"; file: File; problems: string[] }
  | { kind: "uploading"; file: File; clipId: string; sent: number; warnings: string[]; resumed: boolean }
  | { kind: "finishing"; file: File; clipId: string }
  | { kind: "rejected"; file: File; reason: string }
  | { kind: "error"; file: File; message: string; clipId?: string };

const CONCURRENCY = 3;
const fingerprint = (f: File) => `aimstrat-upload:${f.name}:${f.size}:${f.lastModified}`;

function readMeta(file: File): Promise<{ durationS: number | null; width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (r: { durationS: number | null; width: number | null; height: number | null }) => {
      URL.revokeObjectURL(url);
      resolve(r);
    };
    const timer = setTimeout(() => done({ durationS: null, width: null, height: null }), 8000);
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      done({
        durationS: Number.isFinite(v.duration) ? v.duration : null,
        width: v.videoWidth || null,
        height: v.videoHeight || null,
      });
    };
    // A codec this browser can't play (some HEVC) still uploads; the server reads the file itself.
    v.onerror = () => {
      clearTimeout(timer);
      done({ durationS: null, width: null, height: null });
    };
    v.src = url;
  });
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error ?? `Request failed (${r.status})`), { status: r.status });
  return data as T;
}

function putPart(url: string, blob: Blob, onProgress: (bytes: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Part refused (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error"));
    signal.addEventListener("abort", () => {
      xhr.abort();
      reject(new DOMException("Cancelled", "AbortError"));
    });
    xhr.send(blob);
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mb = (b: number) => `${(b / (1024 * 1024)).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} MB`;

export function UploadBox({ limits }: { limits: ClipLimits }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const busy = phase.kind === "uploading" || phase.kind === "finishing" || phase.kind === "checking";

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const upload = useCallback(
    async (file: File) => {
      setPhase({ kind: "checking", file });
      const problems = checkFile(file.name, file.size, limits);
      const meta = problems.length ? null : await readMeta(file);
      const facts = meta ? checkVideo({ ...meta, fps: null }, limits) : { problems: [], warnings: [] };
      const all = [...problems, ...facts.problems];
      if (all.length) {
        setPhase({ kind: "refused", file, problems: all });
        return;
      }

      const key = fingerprint(file);
      let clipId: string | null = null;
      let partSize = 0;
      let partCount = 0;
      let done = new Set<number>();
      let resumed = false;
      try {
        const saved = localStorage.getItem(key);
        if (saved) {
          try {
            const p = await api<{ partSize: number; partCount: number; done: number[] }>(`/api/uploads/${saved}/parts`);
            clipId = saved;
            partSize = p.partSize;
            partCount = p.partCount;
            done = new Set(p.done);
            resumed = done.size > 0;
          } catch {
            localStorage.removeItem(key);
          }
        }
        if (!clipId) {
          const s = await api<{ clipId: string; partSize: number; partCount: number }>("/api/uploads", {
            method: "POST",
            body: JSON.stringify({ name: file.name, size: file.size }),
          });
          clipId = s.clipId;
          partSize = s.partSize;
          partCount = s.partCount;
          localStorage.setItem(key, clipId);
        }
      } catch (e) {
        setPhase({ kind: "error", file, message: (e as Error).message });
        return;
      }

      const id = clipId;
      const ctrl = new AbortController();
      abort.current = ctrl;
      const sizeOf = (n: number) => (n < partCount ? partSize : file.size - partSize * (partCount - 1));
      let confirmed = [...done].reduce((s, n) => s + sizeOf(n), 0);
      const inFlight = new Map<number, number>();
      const report = () => {
        const sent = confirmed + [...inFlight.values()].reduce((a, b) => a + b, 0);
        setPhase({ kind: "uploading", file, clipId: id, sent, warnings: facts.warnings, resumed });
      };
      report();

      const queue = Array.from({ length: partCount }, (_, i) => i + 1).filter((n) => !done.has(n));
      const urls = new Map<number, string>();
      const urlFor = async (n: number) => {
        if (!urls.has(n)) {
          // This part and the next few waiting, in one request.
          const batch = [n, ...queue.filter((x) => !urls.has(x)).slice(0, 9)];
          const r = await api<{ urls: Record<string, string> }>(`/api/uploads/${id}/parts`, {
            method: "POST",
            body: JSON.stringify({ parts: batch }),
          });
          for (const [k, v] of Object.entries(r.urls)) urls.set(Number(k), v);
        }
        return urls.get(n)!;
      };

      const worker = async () => {
        while (queue.length) {
          const n = queue.shift()!;
          for (let attempt = 1; ; attempt++) {
            try {
              const blob = file.slice((n - 1) * partSize, (n - 1) * partSize + sizeOf(n));
              await putPart(await urlFor(n), blob, (b) => {
                inFlight.set(n, b);
                report();
              }, ctrl.signal);
              inFlight.delete(n);
              confirmed += sizeOf(n);
              report();
              break;
            } catch (e) {
              inFlight.delete(n);
              if ((e as Error).name === "AbortError" || attempt >= 5) throw e;
              urls.delete(n); // a fresh signature, in case the old one expired
              await sleep(1000 * 2 ** attempt);
            }
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length || 1) }, worker));
        setPhase({ kind: "finishing", file, clipId: id });
        const r = await api<{ status: "queued" | "rejected"; reason?: string }>(`/api/uploads/${id}/complete`, { method: "POST" });
        localStorage.removeItem(key);
        if (r.status === "rejected") setPhase({ kind: "rejected", file, reason: r.reason ?? "" });
        else router.push(`/clips/${id}`);
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setPhase({
          kind: "error",
          file,
          clipId: id,
          message: `${(e as Error).message}. Choose the same file again to continue where it stopped.`,
        });
      }
    },
    [limits, router],
  );

  async function cancel() {
    if (phase.kind !== "uploading" && phase.kind !== "error") return;
    abort.current?.abort();
    const id = phase.clipId;
    if (id) await fetch(`/api/uploads/${id}`, { method: "DELETE" }).catch(() => undefined);
    localStorage.removeItem(fingerprint(phase.file));
    setPhase({ kind: "idle" });
  }

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f && !busy) void upload(f);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          pick(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
          drag ? "border-accent bg-accent-soft" : "border-line bg-surface"
        }`}
      >
        {phase.kind === "uploading" || phase.kind === "finishing" ? (
          <div className="space-y-3 text-left" aria-live="polite">
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate font-medium">{phase.file.name}</span>
              <span className="shrink-0 text-sm tabular text-text-2">
                {phase.kind === "finishing"
                  ? "Checking the video…"
                  : `${mb(phase.sent)} of ${mb(phase.file.size)}${phase.resumed ? " · resumed" : ""}`}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Upload progress"
              aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={phase.kind === "finishing" ? 100 : Math.round((phase.sent / phase.file.size) * 100)}>
              <div
                className="h-full rounded-full bg-accent transition-[width]"
                style={{ width: `${phase.kind === "finishing" ? 100 : (phase.sent / phase.file.size) * 100}%` }}
              />
            </div>
            {phase.kind === "uploading" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-text-3">You can keep this tab in the background.</span>
                <button type="button" onClick={cancel} className="text-sm text-text-2 underline">
                  Cancel
                </button>
              </div>
            )}
            {phase.kind === "uploading" &&
              phase.warnings.map((w) => (
                <p key={w} className="text-sm text-warn">
                  {w}
                </p>
              ))}
          </div>
        ) : (
          <>
            <p className="font-medium">Drop a clip here</p>
            <p className="mt-1 text-sm text-text-3">
              MP4 or MOV · 720p or higher · up to {limits.maxSeconds} s and {Math.round(limits.maxBytes / 1024 / 1024)} MB
            </p>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="mt-4 rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink disabled:opacity-60"
            >
              {phase.kind === "checking" ? "Checking…" : "Choose a clip"}
            </button>
            <input
              ref={input}
              type="file"
              accept={ACCEPT_ATTR}
              className="hidden"
              data-testid="clip-input"
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
      </div>
      {phase.kind === "refused" && (
        <div className="rounded-lg border border-line bg-surface p-3 text-sm" role="alert">
          <b>{phase.file.name}</b> can&apos;t be analysed:
          <ul className="mt-1 list-disc pl-5 text-text-2">
            {phase.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {phase.kind === "rejected" && (
        <div className="rounded-lg border border-line bg-surface p-3 text-sm" role="alert">
          <b>{phase.file.name}</b> was uploaded but can&apos;t be analysed, so it was deleted: {phase.reason}
        </div>
      )}
      {phase.kind === "error" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3 text-sm" role="alert">
          <span className="text-danger">{phase.message}</span>
          {phase.clipId && (
            <button type="button" onClick={cancel} className="text-text-2 underline">
              Discard this upload
            </button>
          )}
        </div>
      )}
    </div>
  );
}
