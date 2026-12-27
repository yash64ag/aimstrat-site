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

### `GET /api/worker/queue`

```json
{ "waiting": 2, "queued": 7 }
```

`queued`: how many jobs a worker could claim right now (the same test as `claim`). `waiting`: how
many more workers are worth starting now, that is `queued`, but no more than `WORKER_MAX_PARALLEL`
(default 3) workers in all, counting the ones holding a job. The Modal worker's safety check reads
`waiting` every few minutes and starts that many GPUs, in case a wake-up was missed. A busy worker
claims the next job when it finishes its own, so a report of many clips is read by a few GPUs one
after another.

### `GET /api/worker/training-points`

The fights players reported as misread that the owner approved for training, from players who
allow training use right now. For the engine's training step; the format is in
`FEEDBACK_BANK.md`. Same worker token. Read-only: nothing is marked as used.

### The wake-up (`WORKER_WAKE_URL`, optional)

The web app POSTs to `WORKER_WAKE_URL` with `Authorization: Bearer <WORKER_WAKE_TOKEN>`:

- `{"warm": true}` when a player starts an upload: a GPU can start (and load the models) while
  the clip uploads. Nothing to claim yet. Sent at most once every 90 s, and not while a worker is
  busy (several clips uploading in a row need one warm-up).
- `{"job_id": "…"}` when a clip is queued: a worker should claim until the queue is empty. Not sent
  while `WORKER_MAX_PARALLEL` workers already hold jobs (one of them takes it next).

Best effort, 5 s timeout, never retried; a failure is written to the error log on `/admin`.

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
  results can be traced to the engine that made them, and shown under the result. The engine
  writes `<commit date>-<short commit>`, e.g. `2026.12.12-1d3239b`.
- `stub`: `true` only for the stub worker's sample result (shown with a "Test result" label).
- `fights_not_read`, `analysis` and fields inside moves not listed below (`start_gap_heads`,
  `early`, `mine`, `tracking`): sent by the engine, not read yet.
- `view`: `"spectating"` when the whole clip was a spectated view (the engine read it with the
  spectator check off), else `"own"` or left out. The site labels such clips and keeps them out of
  the player's own numbers. Optional.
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

Built (engine repository, `worker/`; its `README.md` has the owner's steps):

- `aimerai result clip.mp4 --out result.json`: one clip in, this result out (`src/aimerai/product.py`).
- `worker/aimstrat_worker.py`: the loop above (claim, download, run with heartbeats, complete or
  fail, delete the clip). Runs on any machine with a GPU, polling.
- `worker/modal_app.py`: the same loop on **Modal** (L4 GPUs, billed per second, nothing runs
  while idle): a wake-up endpoint (set its address as `WORKER_WAKE_URL`), a safety check every
  5 minutes against `GET /api/worker/queue`, at most 10 GPUs at once. Deployed from the owner's
  machine with `modal deploy`, so the private code never goes anywhere public; the commit being
  deployed becomes the `engine_version`.
- Licences: the rule carries over. Anything the worker adds must be Apache-2.0, MIT or similarly
  permissive; nothing AGPL.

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
