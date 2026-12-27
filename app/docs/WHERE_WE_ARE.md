# Where we are (updated 2026-12-27)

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
  from the training pages and "what actually happened". Under the timeline: report a missed fight.
  Reports land in the feedback bank at `/admin/feedback`, where the owner approves or rejects them.
  Approved reports from players who allow training use can be downloaded as training points. Turning
  them into engine training is the next piece (`FEEDBACK_BANK.md`).
- **A more colourful analysis screen (2026-12-27).** Each aim phase has its own colour (Placement
  blue, Acquisition orange, Holding aqua). The report opens with three phase tiles, and the top
  problems are cards with a meter showing in how many fights each showed up.
- **Email and password sign-in is not built.** Sign-in is by emailed link (no password), with
  Discord ready but not switched on. Adding passwords is possible (Better Auth supports it, about
  half a day with reset emails); the owner decides.

## Start here: redeploy the engine (about 3 minutes, free)

The engine change that reads spectated clips is pushed but not live on Modal yet. On the Mac, in
`~/aimerai` with `(modal-env)` active: `git pull`, then `modal deploy worker/modal_app.py`. Then
upload the spectated clip again (C_2 from the test); it should be read and labelled "Spectated view".

## Then: two leftovers (about 10 minutes, free)

Do both together, since both need a Resend key.

1. **Replace the Resend key.** The key went into a chat screenshot on 2026-12-26.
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

## What we could do next (pick one)

1. **Training on approved reports.** Approved points become a queue in the training pages, filled in
   with the player's choices, for the owner to correct; then a retraining run on Modal.
   **Cost flag:** GPU time for each run. Worth it once there are enough approved reports.
2. **Nightly backups (checklist item 3).** Today a dead server disk would lose every account and
   result. Claude: about 2 hours. Owner: about 10 minutes to make a storage bucket.
   - Cloudflare R2 is free up to 10 GB, but it may ask for a card on file. **Cost flag:** check that
     before choosing it; there are other free places to keep backups.
   - Decision: back up only accounts and results, or the clip videos too?
3. **Discord sign-in (item 1).** The Discord button only says "opens soon" today. Owner: about
   10 minutes; exact steps in `LAUNCH_CHECKLIST.md` item 1. Claude: done (2026-12-27: clear messages
   when a Discord sign-in is refused, a verified Discord email required for new accounts, and Settings
   shows when Discord is linked). Use a Discord account whose email is the one on `ALLOWED_EMAILS`.
4. **Engine checks.**
   - Time a few more clips to choose the preferred GPU.
   - Compare fp16 against fp32: fp16 is faster but hasn't been compared yet.
   - Compare one clip on the cloud against the owner's PC run (P_021).
5. **Invite a few testers while staying closed.** Add their emails to `ALLOWED_EMAILS` on the server.
   This isn't opening the beta. The owner decides who, and when.
6. **Later:** prices and Stripe, final Terms and Privacy, then opening the beta (items 9–11 and 18).
   The owner's decisions are needed first.

## Housekeeping (when convenient)

- **The server says "System restart required"** (system updates). Reboot it at a quiet time with
  `sudo reboot`. Afterwards, check that aimstrat.app comes back and `/admin` is healthy.
- **The work is on branch `claude/eloquent-franklin-yjgybr`** in the engine and web app repos, not
  merged into `main`. The site is published from that branch, and Modal is deployed from it on the
  owner's Mac. Merging into `main` needs the owner's go-ahead.
- **Releasing a new engine version:** on the Mac, in `~/aimerai` with `(modal-env)` active, run
  `git pull`, then `modal deploy worker/modal_app.py`. `/admin` shows the engine version in use.
