# Where we are (updated 2026-12-30)

A short catch-up for the start of the next session. The full list of what's left, with costs and
times, is in `LAUNCH_CHECKLIST.md`. The owner's decisions are in `DECISIONS.md`.

## What works today

- **aimstrat.app is live and closed:** only the email on `ALLOWED_EMAILS` can sign in. Email sign-in
  works through Resend (`noreply@aimstrat.app`).
- **Real analysis, end to end:** upload a clip, the site wakes the engine on Modal, a cloud GPU
  analyses it, and the result page shows it. The first live clip was fast and came through.
  - `try_clip` timing: 3 fights in 20 s of analysis on an A10, 33 s including the GPU's start
    (about 13 s). No L4 was free, so the app now takes L4, else A10G, else T4.
  - Cost: about 1 cent a clip. Modal gives $1 a month of credit without a card.
- **Monitoring:** GitHub checks the site every 10 minutes. Problems show on `/admin` and in an issue
  on `yash64ag/aimstrat-site`. No emails yet: that's leftover 2 below.
- **"Moving" is hidden from players.** The overall report comes first and the clip tool second (both
  in `DECISIONS.md`).
- **Many clips, one report (2026-12-27).** On Upload clips a player can drop a folder, several clips,
  or one after another while earlier ones upload. They all go into one report (`/reports/[id]`):
  - The report shows the player's top problems across every clip, then what held up, then each clip
    with its own analysis (opened in place).
  - Each problem lists which clips it showed up in.
  - One "report ready" email goes out once everything is finished.
  - Limits: up to 20 clips a report, and at most 3 GPUs at once. Both are server settings
    (`MAX_CLIPS_PER_REPORT`, `WORKER_MAX_PARALLEL`), with no Modal redeploy needed.
- **Spectated clips are read (2026-12-27).** A clip that is spectating from start to end is
  analysed, labelled "Spectated view", and kept out of the player's own numbers. Needs the engine
  redeployed on Modal (below). How accurate the engine is on spectated views hasn't been checked.
- **Report a misread (2026-12-27).** Under each fight: "⚑ Report a misread", with the issue types
  from the training pages and "what actually happened". Under the timeline: report a problem at
  the current moment (a fight read wrong, a missing fight, or something else).
  Reports land in the feedback bank at `/admin/feedback`, where the owner approves or rejects them.
  Approved reports from players who allow training use can be downloaded as training points. Turning
  them into engine training is the next piece (`FEEDBACK_BANK.md`).
- **A more colourful analysis screen (2026-12-27).** Each aim phase has its own colour (Placement
  blue, Acquisition orange, Holding aqua). The report opens with three phase tiles, and the top
  problems are cards with a meter showing in how many fights each showed up.
- **Discord sign-in is on (2026-12-27)** and works. A refused Discord sign-in says why on the
  sign-in page; a new account needs a verified email on Discord; Settings shows "Discord (linked)".
- **A reworked clip player (2026-12-29), approved by the owner the same day (both rounds).** The fight timeline is
  now the only timeline:
  - press anywhere on it (or grab the playhead) and drag; a click inside a fight lands on that moment;
  - the browser's own video controls are replaced by our bar (play, time, volume, full screen, and a
    ⋮ menu with speed, picture in picture and download), and full screen keeps the timeline;
  - keys: ← → 1 s, Shift 5 s, , . one frame, Space or K play, F full screen, M mute (at once on the
    clip's page, elsewhere after clicking into the player);
  - the video stays pinned below the header; Fights and What to work on are tabs beside it;
  - "Did your analysis misread something? Report a problem here" offers the fight under the playhead,
    a missing fight, or something else at that moment (new kind `moment_other`);
  - the clip guide says to trim out walking, buying and waiting, keeping about 2 s before each fight.
  - **Second round (same day):** dragging the timeline is smooth (60 frames a second instead of about
    2): the page decodes every frame of the clip once in the background (`scrub.worker.ts`, WebCodecs
    and `mp4box`, BSD-3) and shows those while dragging; the video seeks to the exact frame on release.
    Browsers that can't (no WebCodecs, or a codec they can't decode) seek as before. The clip page fills
    the screen: wider, less space on top, no footer on big screens, the video side and What to work on
    don't scroll, the Fights tab scrolls by itself. "Report a problem" opens in a dialog.
  - **Third round (2026-12-30, approved by the owner):** the clip page has Previous / Next buttons (with "Clip 2 of 6") that
    step through the report's analysed clips (`clipNeighbours` in `src/lib/reports.ts`). A report page
    is wider (88rem) and an open clip there is laid out like the clip page, fitting the screen below the
    header (only its Fights tab scrolls; the page scrolls from anywhere else); opening a clip brings it
    into view. Each clip's row has an "Open clip page" button.
- **Free is 10 clips a month, and a new My reports tab (2026-12-30).**
  - Free went from 3 to 10 clips a month (the default of `MONTHLY_CLIP_LIMIT`; the server's settings
    don't set it, so nothing to change there). No ads or top-ups for now (see "Later" below).
  - A player who runs out sees "You've run out of uploads": in place of the drop box when they open
    Upload, and as a pop-up when they add more clips than they have left (or the server refuses one).
    It shows the full meter, when the clips come back and an "Upgrade plan" button to Plans; on Elite
    there's no upgrade, only the date. While closed nobody hits it (limits are off for invited players
    and admins), so the owner can see it at `/upload?preview=out-of-uploads` and `/upload?preview=popup`
    (admins only; nothing uploads in the pop-up preview).
  - **My reports** (`/reports`), a new tab between Upload clips and My aim, lists every report and
    every clip, with "New report" and the clips left this month. It also lights up on a clip's page.
    Back links on report and clip pages, deleting a clip, and the account menu point there.
  - **My aim** keeps only the player's aim across all clips: phase stats, what to work on, progress,
    and the coming-soon tiles, with a link to My reports at the bottom.
- **Working towards a public release (2026-12-27), still closed.** The owner wants a real release
  that anyone can use and buy, not a beta. **The plan is `LAUNCH_CHECKLIST.md`:** the owner's
  decisions (pricing first) with Claude's recommendations, what's left to build, the owner's tasks,
  and the order. Built so far:
  - **Accounts:** sign up with email and password (`/sign-up`, with a confirmation email), sign in
    with a password, an emailed link (now the second option) or Discord, forgot and reset password,
    change or add a password and link Discord in Settings. While closed, only invited addresses can
    make an account, by any route.
  - **Player profile** (`/profile`): name, Riot ID, region, rank, peak rank, role, mains, goal. A new
    player lands on it after confirming their email.
  - **Plans:** Free, Pro and Elite with their own clips a month; prices from settings ("Price coming
    soon" while empty); the owner can give a player a plan on `/admin`; Billing shows the plan.
    Taking payment isn't built: it waits on the pricing and payment-provider decisions.
  - **No "free beta" wording left.** The header's Beta badge and the engine label stay until the
    owner decides (D9 in the plan).
  - From before: limits that protect costs, nightly backups with a tested restore, Terms and Privacy
    drafts, the opening checklist on `/admin` and the runbook (`OPENING.md`).
  - Renamed settings: `MAX_PLAYERS` → `MAX_ACCOUNTS` (now no cap by default), `SIGN_IN_LINKS_PER_HOUR`
    → `AUTH_EMAILS_PER_HOUR`. The old names were never published, so nothing to change on the server.

## Start here: redeploy the engine (about 3 minutes, free)

The engine change that reads spectated clips is pushed but not live on Modal yet. On the Mac, in
`~/aimerai` with `(modal-env)` active: `git pull`, then `modal deploy worker/modal_app.py`. Then
upload the spectated clip again (C_2 from the test); it should be read and labelled "Spectated view".

## Then: replace the exposed keys, and two leftovers (about 15–25 minutes, free)

On 2026-12-27 a chat screenshot showed the whole of `/etc/aimstrat/app.env`, so every secret in it
counts as exposed. They all still work; replacing them makes the copies useless. The owner chose to
do this later. Most important first:

- **Worker token** (`WORKER_TOKEN`): lets anyone act as the engine and download players' clips.
  Change it on the server and in the Modal secret `aimstrat-worker` (`AIMSTRAT_WORKER_TOKEN`).
- **Resend key**: lets anyone send email from aimstrat.app. Leftover 1 below.
- **Sign-in secret** (`BETTER_AUTH_SECRET`): server only (`openssl rand -base64 32`); signs you out once.
- **Wake token** (`WORKER_WAKE_TOKEN`): lets anyone start GPUs. Server and Modal (`AIMSTRAT_WAKE_TOKEN`);
  do it with the next `modal deploy`.
- Optional: the Discord secret (Reset Secret on the Discord page) and `CRON_SECRET` (server only).

After changing the server file: `sudo systemctl restart aimstrat-web`. Never screenshot that file.

Do leftovers 1 and 2 together, since both need a Resend key.

1. **Replace the Resend key.** The key went into chat screenshots on 2026-12-26 and 2026-12-27.
   - In Resend, under API Keys: delete `aimstrat-site`.
   - Create two new keys, each with Sending access and the aimstrat.app domain only:
     `aimstrat-site` (for the server) and `aimstrat-alerts` (for GitHub). With two keys, replacing one
     never breaks the other.
   - On the server, put the new `aimstrat-site` key in place of the old one, then restart:
     `sudo sed -i 's/^RESEND_API_KEY=.*/RESEND_API_KEY=NEW_KEY_HERE/' /etc/aimstrat/app.env`
     then `sudo systemctl restart aimstrat-web`.
   - Test: sign in again with an emailed link.
2. **Turn on alert emails.** On github.com/yash64ag/aimstrat-site, go to Settings, then Secrets and
   variables, then Actions, then New repository secret. Add two secrets:
   - `ALERT_SMTP_PASSWORD`: the new `aimstrat-alerts` key.
   - `ALERT_EMAIL_TO`: the address alerts should go to (the owner chose their iCloud address). It's
     kept as a secret, never in the repo's files, because that repo is public.
   - Test: go to Actions, then "Uptime check", then Run workflow. Tick "test" and run it. A test email
     should arrive within a minute or two.

## Then: the release plan, step by step

`LAUNCH_CHECKLIST.md` Part 5 has the order. **Decided 2026-12-27:** prices (Free 10 clips, raised from 3 on 2026-12-30; Pro $9.99 or
$89.99 a year, 100 clips; Elite $19.99 or $159 a year, 200 clips), My aim for paid plans, Stripe, and
minimum age 13. **Built the same day, published 2026-12-28:** Stripe checkout, the webhook, Manage
billing, and My aim held back on Free once checkout is open. Next up:

1. **Decided later the same day:** sell as yourself, no trial, no refunds ("except where the law
   requires"), AimStrat and support@aimstrat.app on the legal pages. Only `GOVERNING_LAW` is left.
2. ~~Publish~~ **Published 2026-12-28** (web 22f8106, then 779f0c7): password accounts, profile,
   plans, Stripe. The owner's first sandbox checkout failed because Stripe Managed Payments (on by
   default) refuses a note on its page; fixed, and Managed Payments is now on by the owner's choice
   (Stripe sells through Link and handles sales tax). Terms, Privacy and Contact now render per visit,
   so server settings reach them. Still closed; paid plans show but can't be bought until the Stripe keys and
   `PAID_PLANS=true` are set. The legal pages now show support@aimstrat.app, so its forwarding
   (`OPENING.md`, Payments, step 2) should be set up soon.
3. **The owner's Stripe setup** (`OPENING.md`, Payments, steps 1–12 with links): support@aimstrat.app
   forwarding, a Stripe sandbox and one test purchase on the real site, then activation with the
   owner's bank account and live keys.
4. **Claude builds** change email (B1), download my data (B2), sharing previews and a sitemap (B9),
   a phone pass (B10).
4. Still useful any time:
   - **Engine checks:** time a few more clips to choose the GPU; compare fp16 against fp32; compare
     one clip on the cloud against the owner's PC run (P_021).
   - **Invite testers while staying closed:** add their emails to `ALLOWED_EMAILS`, and give them Pro
     from `/admin` once published.
   - **Training on approved misread reports** (B12, **cost flag:** GPU time per run).

## Later: the owner's ideas, not built yet (noted 2026-12-30)

- **Rewarded ads for extra Free clips.** Only after the owner has their SSN, Stripe is live and
  AimStrat is open to players. The shape discussed: on the Upload page only, a Free player who is
  out of clips can watch 2 short ads to get 1 more clip, a few times a month at most. Ad money comes
  in at about what that clip costs on the GPU (roughly 0.4–0.7¢ per ad against about 1–3¢ per
  clip), so it's a goodwill top-up, not income. Needs: an ad network for web rewarded ads (AppLixir
  was the candidate, with server-side callbacks so the clip is granted by the server, not the page),
  its tax form (W-9, the same SSN step), and Privacy updated (today it says no data is shared for
  advertising).
- **My aim becomes the home of the player's overall aim**: overall stats, problems and what's
  holding up, the planned aim map and guide video, aim stats over time, and features kept for Pro
  and Elite.
- **Which plan gets which feature is still open.** Today Pro and Elite add My aim's top issues and
  progress (held back on Free only once checkout is open). The owner will decide the split; nothing
  changes until then.
- **The "See analysis" tab** (the example analysis) seems redundant to the owner: to be removed or
  rethought later. It's also what signed-out visitors are sent to from My aim and My reports.

## Housekeeping (when convenient)

- **The server says "System restart required"** (system updates). Reboot it at a quiet time with
  `sudo reboot`. Afterwards, check that aimstrat.app comes back and `/admin` is healthy.
- **The work is on branch `claude/eloquent-franklin-yjgybr`** in the engine and web app repos, not
  merged into `main`. The site is published from that branch, and Modal is deployed from it on the
  owner's Mac. Merging into `main` needs the owner's go-ahead.
- **Releasing a new engine version:** on the Mac, in `~/aimerai` with `(modal-env)` active, run
  `git pull`, then `modal deploy worker/modal_app.py`. `/admin` shows the engine version in use.
