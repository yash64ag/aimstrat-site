"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { type OutOfClipsInfo, OutOfClipsDialog } from "@/components/app/OutOfClips";
import { ACCEPT_ATTR, ACCEPTED_EXTENSIONS, checkFile, checkVideo, extensionOf, type ClipLimits } from "@/lib/upload/rules";

/*
 * Takes clips any way they come: a folder, several files at once, or one after another while
 * earlier ones are still uploading. Every clip added on this page goes into one report (the server
 * groups them; /reports/[id] combines them). Clips upload one at a time, each straight to storage in
 * parts (three at a time) with signed URLs, so the first clips are being analysed while later ones
 * still upload. If the page closes or the connection drops, choosing the same file again resumes
 * from the parts already stored.
 */

type State =
  | "checking" // reading the file before it uploads
  | "waiting" // in line to upload
  | "uploading"
  | "finishing" // the server is checking the uploaded video
  | "queued" // waiting for a GPU
  | "analysing"
  | "done"
  | "refused" // didn't pass the checks here; never uploaded
  | "rejected" // uploaded, but the server's checks refused it (the video was deleted)
  | "failed" // the analysis failed
  | "error" // the upload stopped; can be retried
  | "unfinished"; // an upload from an earlier visit that didn't finish

type Item = {
  key: string;
  name: string;
  size: number;
  state: State;
  clipId?: string;
  sent?: number;
  resumed?: boolean;
  progress?: number;
  stage?: string | null;
  ahead?: number;
  message?: string;
  warnings?: string[];
};

type ServerClip = { id: string; name: string; status: string; progress: number; stage: string | null; ahead: number; reason: string | null };

const CONCURRENCY = 3;
const REPORT_KEY = "aimstrat-report";
const REPORT_KEEP_MS = 12 * 3600_000; // after this the page starts a new report (the server closes one after 24 h)
const fingerprint = (f: File) => `aimstrat-upload:${f.name}:${f.size}:${f.lastModified}`;
const PENDING_HERE: State[] = ["checking", "waiting", "uploading", "finishing"];
const PENDING_SERVER: State[] = ["queued", "analysing"];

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
  if (!r.ok) throw Object.assign(new Error(data.error ?? `Request failed (${r.status})`), { status: r.status, code: data.code as string | undefined });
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
const isVideoName = (name: string) => (ACCEPTED_EXTENSIONS as readonly string[]).includes(extensionOf(name));

/* Reading a dropped folder: the browser gives entries that are walked one level at a time. */
async function walk(entry: FileSystemEntry, out: File[], inFolder: boolean, skipped: { n: number }): Promise<void> {
  if (entry.isFile) {
    const f = await new Promise<File>((ok, bad) => (entry as FileSystemFileEntry).file(ok, bad)).catch(() => null);
    if (!f) return;
    if (inFolder && !isVideoName(f.name)) {
      if (!f.name.startsWith(".")) skipped.n++;
      return;
    }
    out.push(f);
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const children: FileSystemEntry[] = [];
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, bad) => reader.readEntries(ok, bad)).catch(() => [] as FileSystemEntry[]);
      if (!batch.length) break;
      children.push(...batch);
    }
    children.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const c of children) await walk(c, out, true, skipped);
  }
}

function savedReport(): string | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(REPORT_KEY) ?? "null") as { id: string; at: number } | null;
    return s && Date.now() - s.at < REPORT_KEEP_MS ? s.id : null;
  } catch {
    return null;
  }
}

function fromServer(c: ServerClip): Partial<Item> {
  const state: State =
    c.status === "uploading" ? "unfinished" : (["queued", "analysing", "done", "rejected", "failed"] as const).find((s) => s === c.status) ?? "queued";
  return { state, progress: c.progress, stage: c.stage, ahead: c.ahead, message: c.reason ?? undefined };
}

export function UploadBox({
  limits,
  maxPerReport,
  clipsLeft = null,
  limitInfo,
}: {
  limits: ClipLimits;
  maxPerReport: number;
  /** Clips the player may still upload this month when the page opened (null: no limit). */
  clipsLeft?: number | null;
  /** What the out-of-uploads pop-up says. */
  limitInfo?: OutOfClipsInfo;
}) {
  const [items, setItemsState] = useState<Item[]>([]);
  // Clips added on this visit (the server's count at page load already has the earlier ones).
  const addedHere = useRef(new Set<string>());
  const [limitOpen, setLimitOpen] = useState(false);
  const limitShown = useRef(false);
  const showLimit = useCallback(() => {
    if (limitShown.current || !limitInfo) return;
    limitShown.current = true;
    setLimitOpen(true);
  }, [limitInfo]);
  const itemsRef = useRef<Item[]>([]);
  const files = useRef(new Map<string, File>());
  const aborts = useRef(new Map<string, AbortController>());
  const reportRef = useRef<string | null>(null);
  const [reportId, setReportIdState] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const pumping = useRef(false);
  const counter = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const setItems = useCallback((fn: (prev: Item[]) => Item[]) => {
    itemsRef.current = fn(itemsRef.current);
    setItemsState(itemsRef.current);
  }, []);
  const patch = useCallback((key: string, p: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...p } : i))), [setItems]);
  const setReport = useCallback((id: string | null) => {
    reportRef.current = id;
    setReportIdState(id);
    try {
      if (id) sessionStorage.setItem(REPORT_KEY, JSON.stringify({ id, at: Date.now() }));
      else sessionStorage.removeItem(REPORT_KEY);
    } catch {
      /* private mode: the report lasts as long as the page */
    }
  }, []);

  const busy = items.some((i) => PENDING_HERE.includes(i.state));

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  /** Merges the server's view of the report: states of clips already uploaded, and clips from an earlier visit. */
  const refresh = useCallback(async () => {
    const id = reportRef.current;
    if (!id) return;
    try {
      const r = await api<{ clips: ServerClip[] }>(`/api/reports/${id}`);
      setItems((all) => {
        const byClip = new Map(r.clips.map((c) => [c.id, c]));
        const next = all.map((i) => {
          const c = i.clipId ? byClip.get(i.clipId) : undefined;
          // Clips still uploading here keep the state this page knows best.
          if (!c || PENDING_HERE.includes(i.state) || i.state === "error") return i;
          return { ...i, ...fromServer(c) };
        });
        // A clip from an earlier visit that is being uploaded again here shows once, as this page's row.
        const local = new Set(next.filter((i) => !i.key.startsWith("server:")).map((i) => i.clipId).filter(Boolean));
        const kept = next.filter((i) => !(i.key.startsWith("server:") && local.has(i.clipId)));
        const known = new Set(kept.map((i) => i.clipId).filter(Boolean));
        for (const c of r.clips) {
          if (!known.has(c.id)) kept.push({ key: `server:${c.id}`, name: c.name, size: 0, clipId: c.id, ...fromServer(c) } as Item);
        }
        return kept;
      });
    } catch (e) {
      if ((e as { status?: number }).status === 404) setReport(null);
    }
  }, [setItems, setReport]);

  // Pick up the report this tab was filling (a reload keeps the list).
  useEffect(() => {
    const id = savedReport();
    if (!id) return;
    reportRef.current = id;
    const t = setTimeout(() => {
      setReportIdState(id);
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  // While clips are waiting for or on a GPU, follow them.
  const following = items.some((i) => PENDING_SERVER.includes(i.state));
  useEffect(() => {
    if (!following) return;
    const t = setInterval(() => void refresh(), 3000);
    return () => clearInterval(t);
  }, [following, refresh]);

  const uploadOne = useCallback(
    async (item: Item, file: File) => {
      const key = item.key;
      patch(key, { state: "checking", message: undefined });
      const problems = checkFile(file.name, file.size, limits);
      const meta = problems.length ? null : await readMeta(file);
      const facts = meta ? checkVideo({ ...meta, fps: null }, limits) : { problems: [], warnings: [] };
      const all = [...problems, ...facts.problems];
      if (all.length) {
        patch(key, { state: "refused", message: all.join(" ") });
        return;
      }

      const fp = fingerprint(file);
      let clipId: string | null = null;
      let partSize = 0;
      let partCount = 0;
      let done = new Set<number>();
      let resumed = false;
      try {
        const saved = localStorage.getItem(fp);
        if (saved) {
          try {
            const p = await api<{ partSize: number; partCount: number; done: number[] }>(`/api/uploads/${saved}/parts`);
            clipId = saved;
            partSize = p.partSize;
            partCount = p.partCount;
            done = new Set(p.done);
            resumed = done.size > 0;
          } catch {
            localStorage.removeItem(fp);
          }
        }
        if (!clipId) {
          const start = () =>
            api<{ clipId: string; reportId: string; partSize: number; partCount: number }>("/api/uploads", {
              method: "POST",
              body: JSON.stringify({ name: file.name, size: file.size, reportId: reportRef.current }),
            });
          let s;
          try {
            s = await start();
          } catch (e) {
            // The report closed (over a day old) or is gone: carry on in a new one.
            const st = (e as { status?: number }).status;
            if (reportRef.current && (st === 409 || st === 404)) {
              setReport(null);
              s = await start();
            } else throw e;
          }
          clipId = s.clipId;
          partSize = s.partSize;
          partCount = s.partCount;
          if (s.reportId !== reportRef.current) setReport(s.reportId);
          localStorage.setItem(fp, clipId);
        }
      } catch (e) {
        const { status, code } = e as { status?: number; code?: string };
        patch(key, { state: status === 429 ? "refused" : "error", message: (e as Error).message });
        if (code === "out_of_clips" || code === "site_full") showLimit();
        return;
      }

      const id = clipId;
      const ctrl = new AbortController();
      aborts.current.set(key, ctrl);
      const sizeOf = (n: number) => (n < partCount ? partSize : file.size - partSize * (partCount - 1));
      let confirmed = [...done].reduce((s, n) => s + sizeOf(n), 0);
      const inFlight = new Map<number, number>();
      let lastPaint = 0;
      const report = (force = false) => {
        const now = Date.now();
        if (!force && now - lastPaint < 150) return;
        lastPaint = now;
        const sent = confirmed + [...inFlight.values()].reduce((a, b) => a + b, 0);
        patch(key, { state: "uploading", clipId: id, sent, resumed, warnings: facts.warnings });
      };
      report(true);

      const queue = Array.from({ length: partCount }, (_, i) => i + 1).filter((n) => !done.has(n));
      const urls = new Map<number, string>();
      const urlFor = async (n: number) => {
        if (!urls.has(n)) {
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
        patch(key, { state: "finishing" });
        const r = await api<{ status: "queued" | "rejected"; reason?: string }>(`/api/uploads/${id}/complete`, {
          method: "POST",
          body: JSON.stringify({ reportId: reportRef.current }),
        });
        localStorage.removeItem(fp);
        files.current.delete(key);
        patch(key, r.status === "rejected" ? { state: "rejected", message: r.reason ?? "" } : { state: "queued", ahead: 0 });
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        patch(key, { state: "error", message: `${(e as Error).message}. Retry to continue where it stopped.` });
      } finally {
        aborts.current.delete(key);
      }
    },
    [limits, patch, setReport, showLimit],
  );

  /** Uploads waiting clips one at a time, in the order they were added, until none is left. */
  const pump = useCallback(async () => {
    if (pumping.current) return;
    pumping.current = true;
    try {
      for (;;) {
        const next = itemsRef.current.find((i) => i.state === "waiting");
        if (!next) break;
        const file = files.current.get(next.key);
        if (!file) {
          patch(next.key, { state: "error", message: "The file is no longer available. Add it again." });
          continue;
        }
        await uploadOne(next, file);
      }
    } finally {
      pumping.current = false;
    }
    void refresh();
  }, [patch, refresh, uploadOne]);

  /** Adds clips to the list. Files from a folder that aren't videos are left out and counted. */
  const add = useCallback(
    (list: File[], otherFiles = 0) => {
      // Adding a file again whose upload stopped replaces its row (and resumes from the parts stored).
      const again = new Set(list.map(fingerprint));
      const stopped = itemsRef.current.filter((i) => i.state === "error" && again.has(i.key.split("#")[0]));
      if (stopped.length) {
        for (const i of stopped) files.current.delete(i.key);
        setItems((all) => all.filter((i) => !stopped.includes(i)));
      }
      const inList = new Set(itemsRef.current.filter((i) => i.state !== "error").map((i) => i.key.split("#")[0]));
      const counted = itemsRef.current.filter((i) => !["refused", "rejected", "error"].includes(i.state)).length;
      let room = Math.max(0, maxPerReport - counted);
      // This month's clips: those added on this visit that count (refused or rejected ones don't).
      const usedHere = itemsRef.current.filter((i) => addedHere.current.has(i.key) && !["refused", "rejected"].includes(i.state)).length;
      let monthRoom = clipsLeft === null ? Infinity : Math.max(0, clipsLeft - usedHere);
      limitShown.current = false; // a new try: the pop-up may show again
      let dupes = 0;
      let over = 0;
      let overMonth = 0;
      const fresh: Item[] = [];
      for (const f of list) {
        const fp = fingerprint(f);
        if (inList.has(fp)) {
          dupes++;
          continue;
        }
        inList.add(fp);
        const key = `${fp}#${++counter.current}`;
        if (isVideoName(f.name) && monthRoom <= 0) {
          overMonth++;
          continue;
        }
        if (isVideoName(f.name) && room <= 0) {
          over++;
          continue;
        }
        if (isVideoName(f.name)) {
          room--;
          monthRoom--;
          addedHere.current.add(key);
        }
        files.current.set(key, f);
        fresh.push({ key, name: f.name, size: f.size, state: "waiting" });
      }
      const notes = [];
      if (overMonth) notes.push(`${overMonth} ${overMonth === 1 ? "clip wasn't" : "clips weren't"} added: you're out of uploads for this month.`);
      if (over) notes.push(`${over} ${over === 1 ? "clip wasn't" : "clips weren't"} added: a report holds up to ${maxPerReport} clips. Start a new report for more.`);
      if (dupes) notes.push(`${dupes} ${dupes === 1 ? "clip is" : "clips are"} already in the list.`);
      if (otherFiles) notes.push(`${otherFiles} ${otherFiles === 1 ? "file that isn't" : "files that aren't"} MP4 or MOV left out.`);
      setNote(notes.length ? notes.join(" ") : null);
      if (overMonth) showLimit();
      if (!fresh.length) return;
      setItems((all) => [...all, ...fresh]);
      void pump();
    },
    [maxPerReport, clipsLeft, pump, setItems, showLimit],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    // Entries must be taken during the event; the folders are read afterwards.
    const entries = [...e.dataTransfer.items]
      .map((i) => (i.kind === "file" ? (i.webkitGetAsEntry?.() ?? null) : null))
      .filter((x): x is FileSystemEntry => Boolean(x));
    const plain = [...e.dataTransfer.files];
    if (!entries.length) return add(plain);
    void (async () => {
      const out: File[] = [];
      const skipped = { n: 0 };
      for (const en of entries) await walk(en, out, false, skipped);
      add(out, skipped.n);
    })();
  };

  const cancel = async (item: Item) => {
    aborts.current.get(item.key)?.abort();
    if (item.clipId && (item.state === "uploading" || item.state === "error" || item.state === "unfinished")) {
      await fetch(`/api/uploads/${item.clipId}`, { method: "DELETE" }).catch(() => undefined);
    }
    const f = files.current.get(item.key);
    if (f) localStorage.removeItem(fingerprint(f));
    files.current.delete(item.key);
    setItems((all) => all.filter((i) => i.key !== item.key));
  };

  const retry = (item: Item) => {
    patch(item.key, { state: "waiting", message: undefined });
    void pump();
  };

  const startNew = () => {
    setReport(null);
    setItems(() => []);
    files.current.clear();
    setNote(null);
  };

  const inReport = items.filter((i) => !["refused", "rejected", "error"].includes(i.state));
  const analysed = items.filter((i) => i.state === "done").length;
  const pendingAll = items.some((i) => PENDING_HERE.includes(i.state) || PENDING_SERVER.includes(i.state));
  const ready = reportId && analysed > 0 && !pendingAll;

  return (
    <div className="space-y-4">
      {limitOpen && limitInfo && <OutOfClipsDialog info={limitInfo} onClose={() => setLimitOpen(false)} />}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${drag ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
      >
        <p className="font-medium">{items.length ? "Drop more clips here" : "Drop clips or a folder here"}</p>
        <p className="mt-1 text-sm text-text-3">
          MP4 or MOV · 720p or higher · up to {limits.maxSeconds} s and {Math.round(limits.maxBytes / 1024 / 1024)} MB each · up to{" "}
          {maxPerReport} clips in one report
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => fileInput.current?.click()} className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink">
            Choose clips
          </button>
          <button type="button" onClick={() => folderInput.current?.click()} className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-surface-2">
            Choose a folder
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          className="hidden"
          data-testid="clip-input"
          onChange={(e) => {
            add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <input
          ref={(el) => {
            folderInput.current = el;
            el?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          className="hidden"
          data-testid="folder-input"
          onChange={(e) => {
            const all = [...(e.target.files ?? [])];
            const vids = all.filter((f) => isVideoName(f.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
            add(vids, all.filter((f) => !isVideoName(f.name) && !f.name.startsWith(".")).length);
            e.target.value = "";
          }}
        />
      </div>

      {note && (
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text-2" role="status">
          {note}
        </p>
      )}

      {items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="text-sm">
              <b>Your report</b>
              <span className="text-text-3 tabular">
                {" "}
                · {inReport.length} {inReport.length === 1 ? "clip" : "clips"} · {analysed} analysed
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              {reportId && (
                <Link href={`/reports/${reportId}`} className="font-semibold text-accent" data-testid="report-link">
                  Open the report →
                </Link>
              )}
              {!busy && (
                <button type="button" onClick={startNew} className="text-text-2 underline">
                  Start a new report
                </button>
              )}
            </div>
          </div>
          <ul className="divide-y divide-line" aria-live="polite">
            {items.map((i) => (
              <Row key={i.key} item={i} onCancel={() => void cancel(i)} onRetry={() => retry(i)} canRetry={!i.key.startsWith("server:")} />
            ))}
          </ul>
          {busy && <p className="border-t border-line px-4 py-2 text-xs text-text-3">Keep this tab open until the uploads finish. You can add more clips while it works.</p>}
        </div>
      )}

      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/50 bg-accent-soft p-4" role="status">
          <div>
            <p className="font-semibold">Your report is ready</p>
            <p className="text-sm text-text-2">
              Your top problems across {analysed === 1 ? "the clip" : `all ${analysed} clips`}, then each clip on its own.
            </p>
          </div>
          <Link href={`/reports/${reportId}`} className="rounded-lg bg-accent px-4 py-2 font-bold text-accent-ink">
            See the report
          </Link>
        </div>
      )}
    </div>
  );
}

const LABEL: Record<State, string> = {
  checking: "Checking…",
  waiting: "Waiting to upload",
  uploading: "Uploading",
  finishing: "Checking the video…",
  queued: "Waiting for a GPU",
  analysing: "Analysing",
  done: "Analysed",
  refused: "Can't be analysed",
  rejected: "Can't be analysed",
  failed: "Analysis failed",
  error: "Upload stopped",
  unfinished: "Upload not finished",
};

function Row({ item: i, onCancel, onRetry, canRetry }: { item: Item; onCancel: () => void; onRetry: () => void; canRetry: boolean }) {
  const pct =
    i.state === "uploading" && i.size ? Math.round(((i.sent ?? 0) / i.size) * 100) : i.state === "analysing" ? Math.round((i.progress ?? 0) * 100) : null;
  const bad = i.state === "refused" || i.state === "rejected" || i.state === "failed" || i.state === "error";
  const tone = bad ? "text-danger" : i.state === "done" ? "text-accent" : i.state === "unfinished" ? "text-warn" : "text-text-2";
  let detail = "";
  if (i.state === "uploading") detail = `${mb(i.sent ?? 0)} of ${mb(i.size)}${i.resumed ? " · resumed" : ""}`;
  else if (i.state === "queued") detail = i.ahead ? `${i.ahead} ahead` : "";
  else if (i.state === "analysing") detail = i.stage ?? "";
  else if (i.state === "unfinished") detail = "Choose the same file again to continue";
  return (
    <li className="px-4 py-3" data-testid="upload-row" data-state={i.state}>
      <div className="flex items-baseline gap-3">
        <span className="min-w-0 flex-1 truncate font-medium">
          {i.state === "done" && i.clipId ? (
            <Link href={`/clips/${i.clipId}`} className="hover:underline">
              {i.name}
            </Link>
          ) : (
            i.name
          )}
        </span>
        <span className={`shrink-0 text-sm tabular ${tone}`}>
          {LABEL[i.state]}
          {pct != null ? ` ${pct}%` : ""}
        </span>
      </div>
      {(detail || pct != null) && (
        <div className="mt-1 flex items-center gap-3">
          {pct != null && (
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`${i.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          )}
          {detail && <span className="shrink-0 text-xs text-text-3 tabular">{detail}</span>}
        </div>
      )}
      {i.message && <p className={`mt-1 text-sm ${bad ? "text-text-2" : "text-text-3"}`}>{i.message}</p>}
      {i.state === "uploading" && i.warnings?.map((w) => (
        <p key={w} className="mt-1 text-sm text-warn">
          {w}
        </p>
      ))}
      {(i.state === "waiting" || i.state === "uploading" || i.state === "error" || i.state === "refused" || i.state === "unfinished") && (
        <div className="mt-1 flex gap-3 text-xs">
          {i.state === "error" && canRetry && (
            <button type="button" onClick={onRetry} className="font-semibold text-accent underline">
              Retry
            </button>
          )}
          <button type="button" onClick={onCancel} className="text-text-3 underline">
            {i.state === "uploading" || i.state === "waiting" ? "Cancel" : "Remove"}
          </button>
        </div>
      )}
    </li>
  );
}
