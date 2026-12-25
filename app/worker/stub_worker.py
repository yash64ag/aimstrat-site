#!/usr/bin/env python3
"""Stub GPU worker for AimStrat.

Speaks the worker contract (docs/WORKER_CONTRACT.md) exactly as the real engine worker will:
claims a job, reads the start of the clip through the signed URL it is given (proving access),
reports progress with heartbeats, and returns fixtures/stub_result.json (the engine's one sample
fight) as the result. It lets the whole upload -> queue -> results flow work before the engine
is packaged.

Python 3.9+, standard library only.

    python worker/stub_worker.py                     # poll http://localhost:3000 for ever
    python worker/stub_worker.py --once              # one job (or none) and exit
    python worker/stub_worker.py --url https://... --token $WORKER_TOKEN
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import socket
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

RESULT = Path(__file__).resolve().parent.parent / "fixtures" / "stub_result.json"
STAGES = ["reading the video", "finding enemies", "finding heads", "reading the crosshair", "reading the fights"]


def call(base: str, token: str, path: str, payload: dict) -> tuple[int, dict | None]:
    req = urllib.request.Request(
        base.rstrip("/") + path,
        data=json.dumps(payload).encode(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read()
            return r.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        body = e.read()
        try:
            return e.code, json.loads(body)
        except ValueError:
            return e.code, {"error": body.decode(errors="replace")}


def read_start(url: str) -> int:
    """Reads the first 64 KB of the clip (a byte range), as the real worker downloads it."""
    req = urllib.request.Request(url, headers={"Range": "bytes=0-65535"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return len(r.read())


def stub_result(duration_s: float | None) -> dict:
    result = json.loads(RESULT.read_text(encoding="utf-8"))
    # Keep the sample fight inside a short clip: shift its times earlier if it would run past the end.
    if duration_s:
        end = max(f["to_s"] for f in result["fights"])
        shift = min(0.0, duration_s - 0.3 - max(end, max((f.get("kill_at_s") or 0) for f in result["fights"])))
        if shift < 0:
            result = shift_times(result, shift)
    return result


def shift_times(result: dict, dt: float) -> dict:
    r = copy.deepcopy(result)
    for f in r["fights"]:
        for k in ("enemy_seen_from_s", "to_s", "kill_at_s"):
            if f.get(k) is not None:
                f[k] = round(f[k] + dt, 3)
        for m in f.get("moves", []):
            m["start_s"] = round(m["start_s"] + dt, 3)
            m["end_s"] = round(m["end_s"] + dt, 3)
        g = f.get("graph")
        if g:
            g["t_s"] = [round(t + dt, 3) for t in g["t_s"]]
    return r


def work_one(base: str, token: str, worker_id: str, stage_s: float) -> bool:
    status, job = call(base, token, "/api/worker/claim", {"worker_id": worker_id})
    if status == 204:
        return False
    if status != 200 or not job:
        raise RuntimeError(f"claim failed: {status} {job}")
    jid = job["job_id"]
    print(f"[stub] job {jid} (clip {job['clip_id']}, try {job['attempt']})", flush=True)
    try:
        got = read_start(job["video_url"])
        print(f"[stub]   read {got} bytes of the clip", flush=True)
        for i, stage in enumerate(STAGES):
            s, b = call(base, token, f"/api/worker/jobs/{jid}/heartbeat",
                        {"worker_id": worker_id, "progress": i / len(STAGES), "stage": stage})
            if s != 200:
                print(f"[stub]   lost the job ({s} {b}); stopping it", flush=True)
                return True
            time.sleep(stage_s)
        result = stub_result(job.get("video", {}).get("duration_s"))
        s, b = call(base, token, f"/api/worker/jobs/{jid}/complete", {"worker_id": worker_id, "result": result})
        print(f"[stub]   complete: {s} {b}", flush=True)
    except Exception as e:  # report and let the queue retry
        call(base, token, f"/api/worker/jobs/{jid}/fail",
             {"worker_id": worker_id, "error": f"Stub worker error: {e}", "retryable": True})
        print(f"[stub]   failed: {e}", flush=True)
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default=os.environ.get("AIMSTRAT_URL", "http://localhost:3000"))
    ap.add_argument("--token", default=os.environ.get("WORKER_TOKEN", "dev-worker-token"))
    ap.add_argument("--once", action="store_true", help="do at most one job, then exit")
    ap.add_argument("--poll", type=float, default=3.0, help="seconds between checks when idle")
    ap.add_argument("--stage-seconds", type=float, default=1.0, help="pretend time per analysis stage")
    a = ap.parse_args()
    worker_id = f"stub-{socket.gethostname()}-{uuid.uuid4().hex[:6]}"
    print(f"[stub] {worker_id} polling {a.url}", flush=True)
    while True:
        try:
            did = work_one(a.url, a.token, worker_id, a.stage_seconds)
        except (urllib.error.URLError, RuntimeError) as e:
            print(f"[stub] {e}", file=sys.stderr, flush=True)
            did = False
        if a.once:
            return 0
        if not did:
            time.sleep(a.poll)


if __name__ == "__main__":
    sys.exit(main())
