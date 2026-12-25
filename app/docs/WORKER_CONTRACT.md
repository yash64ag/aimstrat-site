# Worker contract: how the engine plugs into AimStrat

This is the agreement between the web app (this repository) and the GPU worker that runs the
AimStrat analysis engine (the private engine repository). The engine chat builds the real worker
against this page; `worker/stub_worker.py` in this repository already follows it and is the
reference client.

The web app never runs the engine and never sees its code. The worker never gets database
credentials: it only talks to the web app over HTTPS with one token.

## The flow

```
browser ── parts ──▶ storage (R2)          web app (Vercel)                 GPU worker (engine container)
                       ▲                     │  clip checked, job queued       │
                       │                     │◀──── POST /api/worker/claim ────┤  every few seconds,
                       │                     ├───── job + signed video URL ───▶│  or when woken
                       └──── GET video (signed URL, byte ranges) ──────────────┤
                                             │◀── POST .../heartbeat ──────────┤  every ≤ 60 s
                                             │◀── POST .../complete (result) ──┤
                                             │   result stored, player emailed │
```

## Authentication

Every call carries `Authorization: Bearer <WORKER_TOKEN>`. The token is set on the web app
(environment variable `WORKER_TOKEN`) and given to the worker the same way. A wrong or missing
token gets `401`.

`worker_id` in each body names the worker process (any string up to 100 characters, e.g.
`modal-<container id>`). A job belongs to the worker that claimed it; calls about a job from
another worker get `409`.

## Endpoints

All bodies are JSON. Base URL: the app's `APP_URL` (e.g. `https://aimstrat.gg`).

### `POST /api/worker/claim`

```json
{ "worker_id": "modal-ab12" }
```

- `204` (no body): nothing to do. Poll again in a few seconds, or exit if you are serverless.
- `200`:

```json
{
  "job_id": "1d6c…",
  "clip_id": "aa72…",
  "attempt": 1,
  "lease_seconds": 300,
  "result_schema": "aimstrat.clip_result/0",
  "video_url": "https://…signed…",
  "video": {
    "content_type": "video/mp4",
    "size_bytes": 21949623,
    "duration_s": 12.0,
    "width": 1280,
    "height": 720,
    "fps": 60.0,
    "codec": "avc1"
  }
}
```

`video_url` is a signed `GET` link valid for 2 hours. It supports byte ranges. The `video` facts
were read from the file's header by the web app; the clip has already passed the limits (MP4 or
MOV, 720p or higher, 25 fps or more, 5 to 90 s by default). Decode problems are still possible
(for example an unusual codec): report them with `fail`.

The job is yours for `lease_seconds`. If neither a heartbeat nor a result arrives in that time,
the job goes back to the queue for another worker (up to 3 tries in all, then it fails).

### `POST /api/worker/jobs/{job_id}/heartbeat`

```json
{ "worker_id": "modal-ab12", "progress": 0.4, "stage": "finding heads" }
```

Renews the lease. Send one at least every minute, more often is fine. `progress` (0 to 1) and
`stage` (a few plain words) are shown to the player while they wait. `200 {"lease_until": …}`, or
`409` if the job is no longer yours (stop working on it).

### `POST /api/worker/jobs/{job_id}/complete`

```json
{ "worker_id": "modal-ab12", "result": { …the clip result, below… } }
```

`200 {"ok": true}`: stored; the player is emailed. `422 {"error": "invalid_result", "detail": …}`:
the results page cannot read it (the detail says which field); fix and send again while the lease
lasts. `409`: the job is no longer yours.

### `POST /api/worker/jobs/{job_id}/fail`

```json
{ "worker_id": "modal-ab12", "error": "This clip doesn't look like a first-person view.", "retryable": false }
```

- `retryable: true` for passing trouble (out of GPU memory, a download that broke): the job is
  queued again after a pause (30 s, 60 s…), while tries remain.
- `retryable: false` when another try would fail the same way. `error` is **shown to the
  player**, so write it in plain words, and say what they can do.

## The clip result

The web app reads the result in one place (`src/lib/engine/raw.ts` and `parse.ts`). The fight
shape is the engine's `docs/sample_fight.json` (copied here as `fixtures/sample_fight.json`); the
envelope around the fights is this:

```json
{
  "schema": "aimstrat.clip_result/0",
  "engine_version": "2026.11.27-abc1234",
  "on_head_heads": 0.68,
  "clip": { "duration_s": 12.0, "fps": 60, "width": 1280, "height": 720 },
  "fights": [ { …one object per fight, as in sample_fight.json… } ],
  "issues": [
    { "code": "C3y", "name": "Undershoot, y axis", "applies": 9, "with_issue": 4,
      "share": 0.444, "mean_degree": 1.75, "weight": 1.0, "score": 0.778 }
  ]
}
```

- `engine_version`: anything that identifies the engine build. Stored with each result, so
  results can be traced to the engine that made them.
- `on_head_heads`: the engine's "on the head" distance in head widths (`AimRules.on_head_heads`).
  Draws the band on the gap graph. Optional (0.68 if left out).
- `fights`: every fight, any order (the app sorts them by time). Times are seconds from the
  start of the uploaded file.
- `issues`: the engine's `summarise()` rows for this clip (`aim.py`), all of them, including
  those with `with_issue: 0`: the progress page needs to know an issue was judged and not found.
  Leave the key out only if the engine has no ranking; an empty list means "nothing found".
- Unknown keys are kept and ignored, so the engine can add fields at any time. The final player
  report and practice advice are expected to arrive as new keys; tell the web side their shape.

What the app relies on in each fight (the rest is optional):

| Field | Used for |
|---|---|
| `fight_id`, `enemy_seen_from_s`, `to_s` | the timeline and fight tabs |
| `outcome` (`killed` / `out_of_view`), `kill_at_s` | the outcome label and kill ticks |
| `moves[]`: `kind`, `start_s`, `end_s`, `travel_deg`, `landing_x`, `landing_y`, `landing_off_heads` | the moves table and graph bands |
| `phases` | the placement / acquisition / holding numbers |
| `text_for_the_player[]` | the diagnosis, shown as written |
| `graph`: `t_s`, `gap_heads`, `crosshair_speed_deg_s` | the gap graph (same length arrays; `null` allowed for a gap) |

`kind` values: `flick`, `adjust`, `track`, `moving` (`moving` is never judged: its landings are
ignored). Landings: `on`, `left:1`…`right:3` on x, `high:1`…`low:3` on y (degree 1 slightly,
2 clearly, 3 badly).

When the shape changes, bump `schema` (`aimstrat.clip_result/1`) and tell the web side; old
results stay stored as they were.

## Packaging and hosting the engine

Recommended first: **Modal** (serverless GPUs, billed per second, nothing runs while idle).

- The engine repository gets a small entry point (e.g. `worker/modal_app.py`) that builds an
  image from the engine's own code and model weights, and a function that loops: claim, download
  the clip, run the engine with heartbeats, complete or fail, until `claim` answers `204`.
- Modal builds the image from the private repository on the owner's machine (`modal deploy`), so
  the code never goes anywhere public. Model weights are baked into the image or kept in a Modal
  Volume.
- To start a worker when a clip is queued, give the function a web endpoint and set
  `WORKER_WAKE_URL` (and `WORKER_WAKE_TOKEN`) on the web app: the app POSTs `{"job_id": …}` there
  after queueing. Polling still works without it (a scheduled function every minute, for example).
- Keep the GPU light: `T4` or `L4`, one clip per container at a time.
- Licences: the rule carries over. Anything the worker adds must be Apache-2.0, MIT or similarly
  permissive; nothing AGPL.

The same worker loop runs unchanged on a rented GPU machine or the owner's PC (a process that
polls), which is also the cheapest way to test it: run it locally against a deployed or local web
app with the right `--url` and token.

## Trying it locally

```bash
npm run dev
```

```bash
python worker/stub_worker.py --url http://localhost:3000
```

The stub reads the start of each clip through the signed URL, reports five stages, and returns
`fixtures/stub_result.json`. The real worker replaces only what happens between the first
heartbeat and `complete`.
