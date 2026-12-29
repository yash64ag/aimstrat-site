# AimStrat web app

The website, accounts, uploads, job pipeline and results for **AimStrat**, the video-only aim
coach for Valorant. The analysis engine is separate and private (`yash64ag/aimerai`); this app
sends it clips and shows what it finds.

**Status:** everything runs end to end with a **stub worker** that returns the engine's one
sample fight. Access is **closed**: only allow-listed addresses can sign in. Nothing is deployed
yet (`docs/DEPLOY.md`).

| | |
|---|---|
| `docs/DECISIONS.md` | what was decided, why, and the owner's open questions |
| `docs/LAUNCH_CHECKLIST.md` | **the road to release:** the owner's decisions (pricing first), what's left to build, the order |
| `docs/OPENING.md` | **opening to the public:** what players can do, the limits, prices, the switch, backups and restoring |
| `docs/SERVER.md` | **how it is hosted:** the owner's server behind Cloudflare, like ClimaClue |
| `docs/DEPLOY.md` | the alternative: Vercel, Neon, R2, Resend, Modal |
| `docs/WORKER_CONTRACT.md` | how the engine plugs in (for the engine chat) |
| `CLAUDE.md` | rules for future Claude sessions |

## What it does

1. **Landing page** (`/`): what AimStrat is, how it reads aim, a real example fight with the gap
   graph, the ground rules, the clip guide, an honest note on accuracy, the plans.
2. **Accounts** (`/sign-up`, `/sign-in`): email and password with a confirmation email, an emailed link, or Discord (once its ID and secret are set); forgot and reset password; a player profile (`/profile`). Closed: only `ALLOWED_EMAILS` can make an account.
   **Plans:** Free, Pro and Elite (`src/lib/plans.ts`), paid through Stripe (`src/lib/stripe.ts`): checkout,
   a webhook at `/api/stripe/webhook`, and Manage billing (Stripe's portal). Off until the Stripe keys
   and `PAID_PLANS=true` are set (`docs/OPENING.md`, Payments). Browser test against a stand-in for
   Stripe: `scripts/e2e-payments.cjs` with `scripts/fake-stripe.cjs`.
3. **Upload** (`/app`): drag a clip in. It goes straight to storage in parts; if the connection
   drops, choosing the same file again continues where it stopped. Checked in the browser before
   uploading and again on the server from the file's own header (MP4/MOV, 720p+, 25 fps+, 5–90 s,
   up to 1 GB) before it is queued.
4. **Queue and worker**: a job per clip in Postgres; a GPU worker claims it over HTTP, reports
   progress, and posts the engine's result. The player's page updates by itself and they get an
   email.
5. **Results** (`/app/clips/<id>`): the clip with its own controls and the fight timeline as the one
   to scrub with (drag anywhere, arrow keys); in a Fights tab, per fight, the gap graph kept in step
   with the video (click to jump), the engine's sentences, the three phases in numbers, every move
   and where it landed; "what to work on" for the clip in the second tab.
6. **Across clips**: "what to work on" ranked over all clips (`/app`) and each issue's share of
   fights over time (`/app/progress`).
7. **Privacy** (`/app/settings`, `/privacy`): delete a clip or the account, training use opt-in
   (off by default), videos deleted automatically after 30 days.

## Run it on your computer

Needs Node.js 22+ and, for the stub worker, Python 3.9+.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. To sign in, create `.env.local` with your address (copy
`.env.example`; nothing else is needed locally):

```
ALLOWED_EMAILS=you@example.com
```

Restart `npm run dev`, ask for a sign-in link, and open it from http://localhost:3000/dev/outbox
(emails are not sent in development). In a second terminal, start the stub worker so uploaded
clips get "analysed":

```bash
python worker/stub_worker.py
```

(`py worker/stub_worker.py` on Windows if `python` isn't found.) Local data (database, uploaded
clips, outbox) lives in `.data/`; delete the folder to start fresh.

## Commands

| | |
|---|---|
| `npm run dev` | the app with hot reload |
| `npm run check` | typecheck, lint, tests, licence check (run before committing) |
| `npm test` | unit and integration tests (the MP4 tests need `ffmpeg` on the PATH, else they are skipped) |
| `npm run licences` | fails on any AGPL/GPL/SSPL package |
| `npm run build` | production build |
| `npm run db:generate -- --name <what>` | a migration after changing `src/lib/db/schema.ts` |
| `npm run db:migrate` | apply migrations to `DATABASE_URL` (production) |

Next.js collects anonymous usage data by default; `npx next telemetry disable` turns it off on
your machine.

## Layout

```
src/app/                 pages and API routes
  page.tsx               landing page
  app/                   the signed-in app: clips, clip results, progress, settings
  api/uploads/           start, sign parts, resume, complete, cancel an upload
  api/clips/[id]         status (polled) and delete
  api/worker/            the worker contract: claim, heartbeat, complete, fail
  api/cron/cleanup       daily: old videos and abandoned uploads
  api/storage/           clip storage on the server's own disk (and in development)
src/lib/
  engine/                the ONLY code that reads the engine's output (raw.ts, parse.ts),
                         the app's model of it (model.ts) and its player wording (words.ts)
  clips.ts, jobs.ts      uploads, checks, queue, results, deletion
  upload/                the MP4 header reader and the clip rules (shared with the browser)
  storage/               S3/R2 and local storage behind one interface
  auth.ts, access.ts     sign-in and who may get in
  config.ts              every setting, with development defaults
src/components/results/  timeline, gap graph, fight detail, what to work on, trends
worker/stub_worker.py    the stub GPU worker (standard library only)
fixtures/                the engine's sample fight and the stub result
drizzle/                 database migrations
```
