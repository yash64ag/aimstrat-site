# Decisions

## Made with the owner

- **2026-11-27 · Separate repository.** The web app lives in `yash64ag/aimstrat-web-app`
  (private), apart from the engine repository (`yash64ag/aimerai`, private). The app calls the
  engine as a worker over HTTP and never contains its code.
- **2026-11-27 · Closed until the engine is ready.** No access for anyone but the owner for now:
  no sign-ups, no waitlist. The owner opens an open beta when they are comfortable with the
  engine's accuracy. In the code: `ACCESS_MODE=closed`, `ALLOWED_EMAILS`.
- **2026-12-02 · Domain and hosting.** Domain `aimstrat.app` (Namecheap). Hosted the same way as
  ClimaClue: Cloudflare in front, the owner's own server with its shared Caddy, a public deploy
  repository (`aimstrat-site`) pulled every 2 minutes (`SERVER.md`). Nothing paid. Placeholder brand
  kept. Discord sign-in on.
- **2026-12-26 · The report comes first; the clip tool is secondary.** What matters most to a player
  is the overall report: which aim skills they have problems with, which they are good at, and what
  to practise to improve the most. Going through a clip on the timeline is a secondary tool for
  players who want it. Design and order pages with that weight.
- **2026-12-26 · "Moving" is hidden from players.** Strokes the engine calls "moving" (not aim:
  stepping, setting up, turning elsewhere) are not shown on the timeline, the gap graph, the moves
  table or in the fight's sentences. The engine still sends them; `parse.ts` drops them.
- **2026-12-27 · Many clips, one report.** A player can drop a folder, several clips at once, or
  one clip after another in quick succession; every clip added on the upload page goes into one
  report. Once they're all done, the report page shows one combined list of the player's top
  problems across the clips, then each clip with its own analysis below. In the code: table
  `clip_batch` (a "report"), `/reports/[id]`, one "report ready" email per report.
- **2026-12-27 · Spectated clips are read.** A clip that is spectating from start to end (after the
  player died) is analysed instead of refused. It is labelled "Spectated view", and kept out of the
  player's own numbers (the report's top problems and My aim) unless a report holds nothing else.
  Clips that switch between the player's view and spectating are read as before: only the player's
  own part. In the engine: `analyse_for_player` reads a second time with the spectator check off.
- **2026-12-27 · Players report misreads; the owner approves what trains the engine.** On each
  fight, a player can report what the engine got wrong (the same issue types as the owner's
  training pages) and say what really happened, or report a fight the engine missed at a moment of
  the video. Reports go into a bank (`/admin/feedback`). Only reports the owner approves, from
  players who allow training use, go to training (`FEEDBACK_BANK.md`).
- **2026-12-27 · Colour on the analysis screens.** The owner found the analysis screen bland, so the
  three aim phases each have a colour: Placement blue, Acquisition orange, Holding aqua. Green stays
  the brand colour and means "good" ("what held up", "on the head"). The colours were checked for
  colour blindness on the dark background, and always come with the phase's name.

## Carried over from the engine work (the product brief)

- No sensitivity advice, ever. Shots are not part of the diagnosis. "Moving" is never judged.
  Advice only from what the clip shows. (`src/lib/engine/words.ts` holds the wording.)
- Licences: Apache-2.0, MIT and other permissive licences only; nothing AGPL.
  `npm run licences` checks every installed package and fails on AGPL/GPL/SSPL.
- Clips are personal data: stored privately, deleted on request, retention stated, use for
  training only with opt-in (off by default).
- Accuracy is still being tuned: the product says "beta" and does not overclaim ("about 3 in 4
  of the aim moves a person marks").

## Technical choices (Claude's, open to change)

| Choice | Why | Alternatives |
|---|---|---|
| Web app first, Next.js 16 + TypeScript + Tailwind | one codebase for site and app; works on phones; a desktop app can come later | a desktop app from the start (the brief leaves it to the owner) |
| Postgres via Drizzle; PGlite (embedded Postgres) in development | the queue needs `FOR UPDATE SKIP LOCKED`; development needs no installs | Supabase (also Postgres) |
| Queue in Postgres, worker over HTTP | no extra service; the GPU machine holds no database credentials; works for Modal, RunPod, a rented machine or the owner's PC | Redis/BullMQ, Modal's own queue |
| Better Auth, email sign-in links (+ optional Discord) | MIT, keeps users in our database, no passwords to leak | Auth.js, Clerk (hosted) |
| Uploads in parts straight to storage, resumable | hundreds of MB never pass through the web server; a dropped connection resumes | tus server, Uppy |
| Video checked from its own MP4 header, by byte ranges | length, resolution, frame rate and codec known before queueing without ffmpeg on the web server or downloading the file | ffprobe on a server |
| MP4/MOV only, MKV explained | the engine reads MP4; OBS users are told how to remux | accept MKV and convert in the worker |
| Default limits: 1 GB, 5–90 s, 720p+, 25 fps+ (warning under 50 fps) | the brief's 10–60 s of fighting, with room to trim | all in environment variables |
| Videos deleted after 30 days, analyses kept | the less video kept, the less to protect | any number of days (`CLIP_RETENTION_DAYS`) |
| Monitoring: a GitHub check every 10 minutes on the public deploy repo, alert emails through Resend (address and key in the repo's secrets), an issue per problem as a record; errors kept on the server, shown on `/admin` | free with no new account (GitHub Actions is free on public repositories); outside the server, so it notices when the server is down | UptimeRobot or Better Stack free plans (new account), Sentry for errors (new account, sends error details off the server) |
| Reports: up to 20 clips each (`MAX_CLIPS_PER_REPORT`), open to new clips for 24 h; clips upload one at a time from the browser | a cap keeps one drop from spending the month's GPU credit; one at a time means the first clips are read while later ones upload | no cap; several uploads in parallel |
| At most 3 GPUs at once (`WORKER_MAX_PARALLEL`): the site wakes a GPU only while fewer than 3 are busy, and the 5-minute safety check is told the same | each GPU is billed for starting (~13 s) and idling (60 s); 3 GPUs read a 20-clip report almost as fast as uploading it | one GPU per clip, up to Modal's 10 |
| "What held up": issues judged in at least 3 fights and found in no more than 1 in 5 | only what the clips show (no generic praise), and not from one or two fights | none shown until the engine's advice layer exists |
| Misread reports keep their clip's video past 30 days while waiting or approved, only with the opt-in on | the training step needs the video; without consent the usual retention applies | keep only a cut of the reported moment (needs video cutting on the server) |
| Training consent is checked when points are exported, not only when approved | turning the opt-in off takes a player's reports out straight away | freeze consent at approval |
| A new account needs a verified email (email links prove it; Discord says whether it's verified) | otherwise anyone could put an invited player's address on a Discord account and sign in as them | trust Discord's email as given |
| Gap graph: speed in its own panel under the gap | one scale per chart reads more clearly than two lines on two scales | the owner's phase page puts both in one |

## Open questions for the owner

1. **Domain:** which one?
2. **Hosting accounts:** Vercel, Neon, Cloudflare R2, Resend and Modal as in `DEPLOY.md`, or
   something else?
3. **Brand:** the name AimStrat is used throughout; logo and colours are placeholders
   (`src/components/brand.tsx`, `src/app/globals.css`).
4. **Sign-in:** email links only, or Discord too (most Valorant players have Discord)?
5. **Pricing and free tier:** for later; the code has a monthly clip limit ready for an open beta.
6. **Desktop app:** later, e.g. to pick up clips straight from recording software.
