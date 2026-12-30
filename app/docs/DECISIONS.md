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
| Email and password accounts as the main way in (2026-12-27), email links second, Discord beside them | the owner wants a real public release; a password is what most players expect. Passwords are hashed (scrypt), 8–128 characters; the email must be confirmed before the password works | links only (one email per sign-in, and Resend's 100 a day) |
| Sign-up never says whether an address has an account: an existing one gets "check your inbox" and its owner gets an email | otherwise the form tells anyone who plays on AimStrat | "That email is taken" |
| Refusals that reveal no account (not invited while closed, new accounts paused) are said plainly on password sign-up | Better Auth would answer them with a fake "check your inbox", and the player would wait for an email that never comes | the library's default |
| Plans as rows in a `subscription` table (plan, status, until when, source: granted or the payment provider) read by one function (`planFor`) | the same check serves a plan the owner gives, a paid one and a cancelled one that runs to its end; the payment provider only has to write rows | a plan column on the user; asking the provider on every page |
| Prices (owner, 2026-12-27): Free 3 clips; Pro $9.99 a month or $89.99 a year, 100 clips; Elite $19.99 a month or $159 a year, 200 clips (to be tweaked). Paid plans add My aim and progress | the owner's call, from three options with costs; a clip costs about 1¢ of GPU | Claude's options A and B |
| Free plan 10 clips a month, no ads (owner, 2026-12-30) | 3 was too few to see what AimStrat finds; 10 clips cost about 10–30¢ of GPU per active player, small next to what Pro brings in. Running out opens a pop-up pointing to Plans | rewarded ads to unlock 13 (ad money is about what the GPU costs: kept as a later optional top-up) |
| Stripe for payments (owner, 2026-12-27) | the owner's choice. Registering and filing sales tax and VAT is the owner's job; Stripe Tax can work it out at 0.5% a payment (`STRIPE_AUTOMATIC_TAX`) | a merchant of record (Paddle, Lemon Squeezy), which Claude had recommended for taxes |
| Stripe prices made from the app's settings, found by a lookup key with the amount in it | the price lives in one place (`app.env`); a change makes a new Stripe price and current subscribers keep theirs; nothing to set up by hand in Stripe | price ids typed into the settings |
| Stripe's webhook only says "look again": the app fetches the subscription and writes it | late or out-of-order events can't leave a wrong plan; a failed payment keeps the plan while Stripe retries; cancelling keeps it to the end of the period | trusting each event's contents in order |
| My aim's top issues and progress held back on Free only once checkout is open | nobody should meet a lock they can't open; each clip's analysis stays free | lock them now; lock per-clip results |
| Minimum age 13 (owner, 2026-12-27) | the owner's call | 16, which Claude had recommended for the EU |
| Sell as an individual; no trial; no refunds "except where the law requires"; the legal pages name AimStrat and support@aimstrat.app (owner, 2026-12-27) | the owner's calls. The law caveat keeps the Terms valid where refunds are a right (EU/UK 14-day rules); Stripe's checkout page says the plan starts at once | a 14-day refund on a first payment, the owner's name on the pages (Claude's earlier suggestions) |
| Only Free-plan clips count toward the site's monthly budget | the budget protects the owner's bill from free use; a paying player is never told the site is full | count every clip |
| A player profile (Riot ID, region, rank, peak rank, role, mains, goal) that the engine never reads | the analysis stays about the clip alone; the profile is the player's own record and, later, for comparing with players of the same rank. No sensitivity field, by the product rules | feed rank into the analysis |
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
| ~~Open beta free~~ Replaced 2026-12-27 by a public release with Free, Pro and Elite (`LAUNCH_CHECKLIST.md`). Limits kept in the app: Free clips per player (5) and per site (80) a month, an optional account cap (`MAX_ACCOUNTS`), emails a day (100, 30 kept for account emails), account emails per address (5 an hour) | the owner chose not to rely on Cloudflare rules; 80 Free clips stay inside Modal's free credit | Cloudflare rate-limit and bot rules; a waitlist |
| Only uploaded or analysed clips count toward the monthly limit | clips that fail the checks or that the engine can't read cost the player nothing, as the plans page says | count every upload |
| Nightly database copy on the server (14 days), optional copy to any S3-compatible bucket; clip videos not backed up | accounts and analyses are what can't be remade; videos are deleted after 30 days anyway | back up videos too |
| Gap graph: speed in its own panel under the gap | one scale per chart reads more clearly than two lines on two scales | the owner's phase page puts both in one |

## Open questions for the owner

1. **Domain:** which one?
2. **Hosting accounts:** Vercel, Neon, Cloudflare R2, Resend and Modal as in `DEPLOY.md`, or
   something else?
3. **Brand:** the name AimStrat is used throughout; logo and colours are placeholders
   (`src/components/brand.tsx`, `src/app/globals.css`).
4. **Sign-in:** email links only, or Discord too (most Valorant players have Discord)?
5. **Pricing and free tier:** now decisions D1–D6 in `LAUNCH_CHECKLIST.md`.
6. **Desktop app:** later, e.g. to pick up clips straight from recording software.
