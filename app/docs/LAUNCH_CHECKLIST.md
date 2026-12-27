# What's left before AimStrat is ready

The latest catch-up (what works, what to do next) is in `WHERE_WE_ARE.md`.

Everything needed to go from today's site (live at aimstrat.app, closed, stub analysis) to a working
product. Each item says what it costs and how much of the owner's time it needs. Items marked
**owner** need the owner's accounts or decisions; the rest Claude can do.

## Already working

- The site on the Netcup server behind Cloudflare, updated from GitHub every 2 minutes.
- Closed access: only emails on `ALLOWED_EMAILS` can sign in.
- Accounts, sessions, clips, jobs and results saved in the database on the server
  (`/srv/aimstrat/data`), clip videos on the server's disk with signed links.
- Large uploads that resume after a dropped connection, with checks (720p+, 25 fps+, 5–90 s).
- The job queue, the worker API (claim, heartbeat, complete, fail, retries) and a stub worker.
- The results page (graph in step with the video, fight details, what to work on), My aim, deleting a
  clip (removes the video), the training opt-in, daily clean-up of videos after 30 days.
- The waiting screen with the analysis steps, ready for the real worker's progress.
- Monitoring (free): GitHub checks the site from outside every 10 minutes (home page, database, free
  disk, the daily clean-up, that the server runs the latest version). A problem sends an email to the
  address in the deploy repo's `ALERT_EMAIL_TO` secret (once the sending key is added, see item 2) and
  opens an issue on `yash64ag/aimstrat-site` as a record, closed again when all is well. Server errors
  are kept on the server and listed on `/admin` with the checks.

## At a glance

| # | Feature | What's needed | Work / time / difficulty | Decisions from the owner |
|---|---|---|---|---|
| 1 | Discord sign-in | Discord app with the redirect address; its ID and secret in the server's `app.env`; restart | Owner ~10 min, easy. Claude: none (built) | None |
| 2 | Email sign-in, "clip ready" emails and alert emails | ~~Resend account, domain, DNS, key in `app.env`~~ (done 2026-12-26: email sign-in works). Left: the alert address and a Resend key in the deploy repo's secrets (alert emails) | Owner ~2 min. Claude: none (built) | None |
| 3 | Backups | Nightly database copy off the server (e.g. Cloudflare R2, free to 10 GB), one test restore | Claude ~2 h, easy. Owner ~10 min (make the R2 bucket) | Whether clip videos are backed up too, or only accounts and results |
| 4 | ~~Monitoring~~ **Done** | Uptime, database, disk and clean-up checks every 10 min; alert emails; errors on `/admin` | Done. Owner ~2 min after item 2: two GitHub secrets (alert address, Resend key) | None |
| 5 | ~~Engine result format~~ **Done** (2026-12-26) | `aimerai result clip.mp4`: one complete result per clip in the site's format; tested end to end on CPU | Done. Owner: compare one clip with your PC's run (`try_clip`, item 7) | None |
| 6 | ~~Engine worker~~ **Done** (2026-12-26) | `worker/aimstrat_worker.py` in the engine repo: claims, downloads, reports the 5 steps, sends the result or a plain-words failure, deletes the clip | Done. Optional: run it on your PC against the live site | None |
| 7 | ~~Modal GPU~~ **Done** (2026-12-26) | Deployed; the site wakes it at upload. First live clip analysed end to end. `try_clip`: 3 fights, 20 s of analysis on an A10 (no L4 free; falls back L4 -> A10G -> T4), 33 s with the GPU's start | Done | Which GPU to prefer, after a few more timings. Whether fp16 is close enough to fp32 to use (faster; not yet compared) |
| 8 | Engine quality bar | Today: about 3 in 4 aim moves found; small far enemies missed at 720p; some fights cut early | Ongoing engine work, hard | When it's good enough to open the beta |
| 9 | Plans and prices | Real prices instead of $XX; what Free, Pro and Elite each include | Claude ~1 h to update the pages once decided | **Prices, monthly and yearly. Clips a month per plan. Which features are paid. Free trial or not** |
| 10 | Payments (Stripe) | Stripe account; checkout; webhook that turns plans on and off; billing portal; plan limits on upload; Billing page wired | Owner ~30 min (account, bank, business details). Claude ~2–3 days, medium | Refund policy. Tax: Stripe Tax, or a reseller that handles EU/UK tax for you (higher fee) |
| 11 | Legal pages | Final Terms and Privacy (who runs it, contact, minimum age, retention, opt-in, refunds) | Claude ~2 h to draft. Owner: read; a lawyer's look is wise | Business name or your own name. Minimum age (13 or 16). Contact email |
| 12 | Practice plan | Drills chosen from what the clip shows (no generic tips) | Claude ~2–3 days, medium; needs the engine's advice layer | Free or paid feature |
| 13 | Compare clips | Two clips side by side, per issue | Claude ~1 day, medium | Free or paid feature |
| 14 | Share a result | A public link to one result, video optional | Claude ~1 day, medium | Whether shared links may show the video (it's personal data) |
| 15 | ~~Upload several clips~~ **Done** (2026-12-27) | A folder, several clips, or one after another, into one report: combined top problems first, then each clip (`/reports/[id]`); one email per report; up to 20 clips a report; at most 3 GPUs at once | Done | Per-plan limit, once plans exist |
| 16 | Discord community | Server, invite link on the Contact page | Owner ~30 min. Claude ~5 min (add link) | Whether to have one |
| 17 | Admin page extras | Revenue (from Stripe), add and remove beta testers from the page | Claude ~1 day, easy–medium | None |
| 18 | Open the beta | `ACCESS_MODE=open`, upload and sign-in rate limits, Cloudflare bot rule, phone and 1 GB clip test | Claude ~1 day, easy–medium. Owner: the switch | **When to open.** How many players at first (a cap or a waitlist) |
| 19 | Storage growth | Watch the 256 GB disk; if it fills, keep a smaller copy after analysis or shorten retention | Claude ~half a day when needed, easy | Retention (30 days today). Whether to keep a smaller copy |
| 20 | ~~Report a misread~~ **Done** (2026-12-27) | Players report a misread or missed fight; the owner approves in the feedback bank (`/admin/feedback`); approved points download as JSON (`FEEDBACK_BANK.md`) | Done | None |
| 21 | Train on approved reports | Approved points into the training pages for correction, then a retraining run on Modal | Claude ~1–2 days in the engine repo, medium. **Cost:** GPU time per run | When there are enough approved reports |
| 22 | Email and password sign-in | Better Auth's email and password, with a reset email; today sign-in is by emailed link only | Claude ~half a day, easy | Whether to offer passwords at all |

Suggested order: 1–2 → 3–4 → 5–6 → 7 → 8 (your call) → 9–11 → 18. Items 12–17 and 19–22 any time.

## Details

### 1. Sign-in (first; about 30 min of owner time, free)

1. **Discord sign-in (owner).** Create an application at discord.com/developers (New Application,
   then OAuth2), add the redirect `https://aimstrat.app/api/auth/callback/discord`, copy the Client
   ID and reset and copy the Client Secret. Put `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in
   `/etc/aimstrat/app.env` on the server and restart `aimstrat-web`. No bot, no Discord review, free.
   - The site asks Discord only for the name and email (`identify email`).
   - Signing in with Discord joins the account that has the same email, if Discord has verified that
     email. A Discord account with another email is a new account, so it's refused while closed unless
     that email is on `ALLOWED_EMAILS`. A new account needs a verified email on Discord.
2. **Email sign-in (owner).** A Resend account (free: 3,000 emails a month, 100 a day). Add
   aimstrat.app as a domain there and put the DNS records it gives into Cloudflare (this also makes the
   emails less likely to land in spam). Then set `EMAIL_DRIVER=resend`, `RESEND_API_KEY` and
   `EMAIL_FROM="AimStrat <noreply@aimstrat.app>"`. The same emails tell players when a clip is ready.
   The same key also sends the uptime alerts: on github.com/yash64ag/aimstrat-site, Settings > Secrets
   and variables > Actions, add `ALERT_SMTP_PASSWORD` (the key) and `ALERT_EMAIL_TO` (where alerts go).
3. Sign in once with each method and check the account appears in `/admin`.

### 2. Keeping accounts and clips safe (Claude; free)

1. **Nightly backup** of the database off the server (for example to Cloudflare R2, free up to 10 GB),
   with a restore that has been tried once. Today a dead disk would lose every account.
2. ~~**Monitoring**~~ **Done.** `/api/health` answers for the database, free disk (alert below
   `ALERT_FREE_DISK_GB`, default `MIN_FREE_DISK_GB` + 25) and the daily clean-up (late after 50 h).
   The check runs on GitHub from the public deploy repo (`.github/workflows/uptime.yml`, source in
   `deploy/site/`), every 10 minutes, three tries before an alert. Alert emails (when a problem starts,
   changes and ends) go to the deploy repo's `ALERT_EMAIL_TO` secret, sent through Resend with the
   `ALERT_SMTP_PASSWORD` secret (a Resend API key) from `alerts@aimstrat.app`; another mail service
   works with the optional `ALERT_SMTP_URL`, `ALERT_SMTP_USER` and `ALERT_EMAIL_FROM` secrets. Until
   both secrets are set, the alert issue mentions the owner instead, so GitHub emails them. "Run
   workflow" with "test" ticked sends a test email. Each problem also gets one issue on
   `yash64ag/aimstrat-site` as a record, updated while it lasts and closed when it's over. The issue is
   public, like the repo, so it only says which check failed, never numbers or players' data; the alert
   address is a secret, never in the files. Server errors go to a log on the server (about 1 MB at
   most) shown on `/admin`; the server's own log (journald) keeps its size limit.
3. **Later, past a few hundred players:** move from the embedded database to a normal Postgres on the
   same server (free) so more than one app process can run.

### 3. Connecting the engine (Claude, in the engine repo; owner reviews)

1. **One result per clip in the agreed format** (`docs/WORKER_CONTRACT.md`,
   `aimstrat.clip_result/0`): every fight with its moves (with `landing_x/y`, `landing_off_heads`,
   `travel_deg`), phases, the player text, the graph (`t_s`, `gap_heads`, `crosshair_speed_deg_s`) and
   the issue ranking from `summarise()`. Today these come out in pieces across the engine's pages; the
   site's example had to rebuild landings from the text and could only rank part of the issues.
2. **A worker entry point** in the engine repo: claim a job, download the clip through its signed link,
   run the pipeline, report the five steps as it goes (`stage`), send the result, or fail with a reason.
   The engine's code stays in its own private repo; the site only sees the result.
3. **Test on the owner's PC first** against the live site, with a real clip end to end.

### 4. GPU analysis on Modal (owner: account; Claude: the rest)

Built 2026-12-26 (engine repo, `worker/`); the owner's steps are in its `worker/README.md`.

1. **Modal account (owner)**. It comes with a monthly free credit (check the current amount on
   modal.com/pricing); a card may be needed. **Cost flag:** past the credit, each analysis costs GPU
   time. Measure the real cost per clip before opening the beta.
2. A Modal app: a container with the engine and its models built from the private repo, a GPU function
   that runs the worker, and a small web endpoint the site calls when a clip is queued
   (`WORKER_WAKE_URL`, `WORKER_WAKE_TOKEN`), so nothing runs, and nothing is billed, while the queue is empty.
3. `WORKER_TOKEN` saved as a Modal secret and in the server's `app.env`.
4. Set `MONTHLY_CLIP_LIMIT` per plan from the measured cost, and a hard cap on GPU spend in Modal.

### 5. The engine itself (owner decides)

- The owner's own quality bar before opening: today the engine finds about 3 in 4 aim moves, misses
  small far enemies at 720p, and some fights stop early or run past the kill.
- The results page keeps the beta label and the stub label until the real engine runs.

### 6. Upgrade plan and payments (owner: Stripe account and prices; Claude: the code)

1. **Prices (owner):** replace every `$XX` on the Upgrade plan page, and decide what Free, Pro and Elite
   each get (clips a month, features).
2. **Stripe (owner):** an account with business details and a payout bank account. No monthly fee;
   Stripe takes a cut of each payment (**cost flag**).
3. **Code (Claude):** Stripe Checkout, the webhook that turns a plan on and off, the billing portal
   (payment method, invoices, cancel), plan limits checked on upload, and the Billing page wired up.
4. Tax: Stripe Tax or a merchant of record if selling in the EU/UK (decide with the account).

### 7. Legal (owner; consider a lawyer's review)

- Final Terms and Privacy text (today's are plain drafts): who runs AimStrat, contact address, minimum
  age, the 30-day retention, the training opt-in, deletion, payments and refunds once Stripe is on.
- A real contact email on the Contact page.
- Keep "Not affiliated with Riot Games" in the footer; use only the owner's own gameplay in public media.

### 8. Things on the site marked "Soon" or XX

- Practice plan, Compare clips and Share a result (My aim and the clip page).
- Billing: payment method, invoices (comes with Stripe).
- Admin: revenue and access management.
- Discord community server invite (owner: create the server, send the link).
- Prices (`$XX`).

### 9. Opening the beta (owner decides when)

1. `ACCESS_MODE=open`, after sections 1–6 are done.
2. Abuse limits: uploads per hour per account, Cloudflare rate-limiting rules on the upload and sign-in
   routes, and a Cloudflare rule that blocks obvious bots.
3. Storage: watch the server's disk (256 GB). If it fills, store a smaller copy of each clip after
   analysis, or shorten retention.
4. A last end-to-end test on a phone and on a 1 GB clip.

## Suggested order

Sign-in (1) → backups (2) → engine result format and worker (3) → Modal (4) → the owner's quality call
(5) → payments and legal (6, 7) → open the beta (9). Section 8's items can come any time.
