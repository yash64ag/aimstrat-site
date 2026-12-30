# The road to release

**Goal:** aimstrat.app open to anyone. A player finds it, makes an account, uses it free, and
upgrades to a paid plan if they want more.

This file is the plan. It lists:

1. the decisions only the owner can make, each with Claude's recommendation;
2. what's left to build;
3. the owner's setup tasks;
4. the launch steps;
5. what comes after launch;
6. the order to do it all in.

Tick things off here as they're done. The latest catch-up is in `WHERE_WE_ARE.md`. How to flip
the switch on the day is in `OPENING.md`.

Today: **live and closed** (`ACCESS_MODE=closed`). Only invited addresses can sign in or make an
account, and nothing can be bought yet.

## Where we stand (2026-12-27)

**Built and tested:**

- **Accounts.**
  - Sign up with email and password, with a confirmation email.
  - Sign in with a password, an emailed link, or Discord.
  - Forgot and reset password; change or add a password in Settings; link Discord.
  - Delete the account (which deletes everything).
- **Player profile** (`/profile`): name, Riot ID, region, rank, peak rank, role, mains, goal. It's
  kept with the account, next to the player's clips, analyses and reports. My aim shows their
  progress across clips.
- **Plans.**
  - Free, Pro and Elite, each with its own clips a month.
  - Paying players aren't held back by the Free budget.
  - Prices come from settings: empty means "Price coming soon".
  - The owner can give anyone a plan from `/admin`.
  - Billing shows the player's plan and clips.
  - **Payments through Stripe** (built 2026-12-27, tested against a stand-in for Stripe; waits on
    your Stripe account, O3): checkout, the webhook, Manage billing, My aim held back on Free.
- **The analysis.** Real engine on a cloud GPU: upload, many clips into one report, results in step
  with the video, report a misread, the feedback bank.
- **Running it.**
  - Limits that protect costs.
  - Nightly backups, monitoring.
  - Terms and Privacy drafts.
  - An opening checklist on `/admin`.
  - The runbook (`OPENING.md`).
- **Wording.** No "free beta" anywhere. What's left saying beta is the header badge and the engine
  label on results (decision D9).

## Part 1: Decisions only you can make

Decide these in roughly this order: the first three block the most work. Each has Claude's
recommendation. Change any of them later in `/etc/aimstrat/app.env` or by asking.

| # | Decision | Claude's recommendation | Blocks |
|---|---|---|---|
| D1 | ~~Prices and clips per plan~~ **Decided 2026-12-27** | Free 3 clips (**10 from 2026-12-30**). Pro **$9.99/month or $89.99/year**, 100 clips. Elite **$19.99/month or $159/year**, 200 clips (Elite to be tweaked later) | Done |
| D2 | ~~What paid plans get beyond more clips~~ **Decided** | Pro and Elite add My aim (top issues across all clips) and progress over time. **To revisit (owner, 2026-12-30):** which plan gets which feature, as My aim grows (`WHERE_WE_ARE.md`, Later) | Done (B3 built) |
| D3 | ~~Payment provider~~ **Decided: Stripe** | Claude had recommended a merchant of record; the owner chose Stripe, so registering and filing sales tax and VAT is the owner's job (O11) | Done (B4 built) |
| D4 | ~~Sell as yourself or as a business~~ **Decided 2026-12-27: yourself** | Stripe account as an individual; payouts to the owner's own bank account | Done |
| D5 | ~~Free trial of Pro~~ **Decided: no trial** | The Free plan is the trial | Done |
| D6 | ~~Refunds and cancelling~~ **Decided: cancel anytime, keep the plan to the end of the period; no refunds** (written "except where the law requires one") | Claude had recommended a 14-day refund on a first payment | Done (B6) |
| D7 | **The four legal settings**: minimum age 13, `OPERATOR_NAME` **AimStrat** (not the owner's name), `CONTACT_EMAIL` **support@aimstrat.app**, all decided. **Left: `GOVERNING_LAW`** | The law of where you live | Opening |
| D8 | **Keep "email me a sign-in link"?** | Keep it, as the second option under the password | Nothing |
| D9 | **The "Beta" badge** | Keep it, and the engine label, until the quality bar (D10) is met | Nothing |
| D10 | **Engine quality bar to start charging** | A number, e.g. 9 in 10 aim moves found on your labelled clips, and few misread reports | Opening with paid plans |
| D11 | **How to launch** | A soft launch: open with a cap of 200 accounts, watch a week, then lift it | Opening |
| D12 | **Money for launch day** | A card on Modal with a monthly spending limit (e.g. $20). Resend's free plan until sign-ups pass about 50 a day | Opening |
| D13 | **Where to keep backups off the server** | Backblaze B2's free amount | Nothing (optional) |

### D1. Prices and clips per plan

**Decided (2026-12-27):** Free 3 clips (10 from 2026-12-30); Pro $9.99 a month or $89.99 a year, 100 clips; Elite
$19.99 a month or $159 a year, 200 clips, to be tweaked later. These are the defaults in the code.
What follows is the recommendation as it was put.

**Recommendation (not taken as is):**

| Plan | Price | Clips a month |
|---|---|---|
| Free | $0 | 5 |
| Pro | $6.99 a month, or $59 a year (about 30% off) | 40 |
| Elite | $12.99 a month, or $109 a year | 150 |

**Why these numbers:**

- **What a clip costs you.** About 1¢ of GPU time (a bit more when a GPU wakes for a single clip).
  - A Pro player who uses all 40 clips costs about 40¢–$1 a month.
  - An Elite player who uses all 150 costs about $1.50–$3.
  - A Free player costs about 5¢.
- **What the payment provider takes per payment.**
  - Stripe: about 2.9% + 30¢, so about 50¢ on $6.99.
  - A merchant of record: about 5% + 50¢, so about 85¢ on $6.99.
  - Either way, Pro leaves you roughly $5–6 a month per player.
- **What players already pay.**
  - [Mobalytics Plus](https://mobalytics.gg/lol/glp/plus): $7.99 a month, or $4.99 a month billed yearly (the League version).
  - [Human Valorant coaching](https://www.dodge.gg/valorant/news/best-coaching-services-for-valorant-2026): from about $29 a session.
  - $6.99 sits under the best-known stats app, for something that reads your own clips.
- **Why 5 free clips.** It's enough for a real report across several fights, so a player sees what
  they'd pay for. The site-wide budget for Free clips (`MONTHLY_SITE_CLIP_BUDGET`) still caps your
  GPU bill.

**Where it goes:** `PRICE_PRO_MONTHLY`, `PRICE_PRO_YEARLY`, `PRICE_ELITE_MONTHLY`, `PRICE_ELITE_YEARLY`,
`PRO_CLIPS_PER_MONTH`, `ELITE_CLIPS_PER_MONTH`, `MONTHLY_CLIP_LIMIT` in `app.env`. The plans page
updates by itself.

### D2. What paid plans get beyond more clips

**Decided (2026-12-27):** as recommended. Built (B3).

**As built,** every plan reads every fight in full: graph, details and what to work on per clip.
Pro and Elite also list:

- My aim (top issues across all your clips);
- progress over time;
- first access to new features (Elite).

Today nothing is held back yet: every player gets everything.

- **Recommendation:** keep that split, and hold My aim back for paid plans once checkout works (B3).
  With 5 clips a month, a Free player's history is short anyway.
- **The other way:** plans differ only by clips. This is simpler and more generous, but there's
  less reason to upgrade.
- **Later,** the practice plan and compare clips (B13, B14) are natural paid features.

### D3. Payment provider

**Decided (2026-12-27): Stripe.** Built (B4). Registering and filing sales tax and VAT where it's
owed is the owner's job (O11); Stripe Tax can work out and collect it (`OPENING.md`, Payments).

| | Stripe | Merchant of record (Paddle, Lemon Squeezy) |
|---|---|---|
| Fee per payment | about 2.9% + 30¢ (+0.5% for Stripe Tax) | about 5% + 50¢ |
| Sales tax and VAT | **you** register and file wherever you owe it | **they** are the seller and handle it worldwide |
| Invoices, refunds, chargebacks | you, with Stripe's tools | they handle them |
| Approval | quick | they review your site first (Terms, Privacy, refund policy must be live) |

**Recommendation:** a merchant of record. Selling to players in many countries means sales tax and
VAT in many places. As a solo owner that's the biggest hidden time cost, and the extra ~2% is worth
not having it. Claude builds checkout for whichever you pick; the code is about the same.
**Cost flag:** no monthly fee either way; the fee comes out of each payment.

### D3b. Stripe Managed Payments (found 2026-12-28)

Stripe turns on Managed Payments by default: Stripe, through Link, becomes the seller of record and
handles sales tax and VAT in 80+ countries, disputes and payment questions, for 3.5% more a payment.
It's what Claude first recommended (a merchant of record), inside Stripe. The catch: Stripe approves
"eligible" refund requests unless that's turned off, which sits uneasily with "no refunds" (D6).
`STRIPE_MANAGED_PAYMENTS` decides; the comparison is in `OPENING.md`, Payments. **Decided 2026-12-28:
on** (the default in the code). The owner should turn off automatic refund approval in Stripe's
Managed Payments settings; Stripe may still refund in some cases.

### D4. Sell as yourself or as a business

**Decided (2026-12-27): yourself.** The Stripe account is an individual's, and payouts go to a bank
account of the owner's choosing. Players see "AimStrat" on the checkout page and their card statement.

The payment provider and the Terms need a seller.

- **Yourself:** simplest; your name shows on the Terms and Privacy pages.
- **A business:** more paperwork, and sometimes a yearly fee depending on where you live.

**Recommendation:** start as yourself unless an accountant says otherwise. Ask an accountant how
income from AimStrat is taxed where you live. Claude can't advise on that.

### D5. Free trial of Pro

**Decided (2026-12-27): no trial.**

**Recommendation:** no trial at launch. The Free plan already lets anyone try it on their own clips,
and a trial adds card-on-file and reminder emails. Revisit after launch if few players upgrade.

### D6. Refunds and cancelling

**Decided (2026-12-27): cancel anytime and keep the plan to the end of the period; no refunds.** The
Terms say "except where the law where you live requires a refund". In the EU and UK, a buyer can
normally cancel a digital purchase within 14 days unless they agree to it starting at once; Stripe's
checkout page says the plan starts as soon as they pay. A lawyer's read (O6) can confirm that's enough.
The owner can still refund a payment by hand in Stripe's dashboard, for example to head off a dispute.

**Recommendation:**

- Cancel anytime from Billing, and keep the plan until the end of the period paid for.
- A full refund on request within 14 days of a first payment.
- Nothing pro-rata after that.

It's simple to state, and close to what EU consumer rules expect for digital services. With Stripe
(D3), refunds are yours to give: one click in Stripe's dashboard on the payment. Cancelling as above
is already built and in the Terms; the refund rule is written in once decided (B6).

### D7. The four legal settings

**Decided (2026-12-27):** minimum age 13; the pages name **AimStrat** as the operator, not the owner;
the contact address is **support@aimstrat.app**. Left: `GOVERNING_LAW`. Why a name is asked at all:
Terms are an agreement between the player and whoever runs the service, and in the EU and UK the law
expects a seller's identity and contact details to be findable before someone pays. "AimStrat" with
a working support address is a common start for a small seller; a lawyer can say whether more is
needed where the owner lives.

These go in `app.env` and show on Terms and Privacy:

- **`OPERATOR_NAME`:** who runs AimStrat (D4).
- **`CONTACT_EMAIL`:** an inbox you read. `support@aimstrat.app` forwarded to your own inbox keeps
  yours private. **Cost flag:** some forwarding services are free; check before signing up.
- **`MIN_AGE`:** **decided: 13** (2026-12-27). Claude had recommended 16: Under 16, several EU countries need a parent's consent for
  personal data, and minors can't usually agree to a paid plan alone. 13 reaches more Valorant
  players, but adds that risk.
- **`GOVERNING_LAW`:** usually where you live, e.g. "England and Wales".

Then a lawyer's read of Terms and Privacy before strangers pay (O6).

### D8. Keep "email me a sign-in link"?

Passwords are now the main way in, with the emailed link as "Email me a sign-in link instead".

**Recommendation:** keep it. Players who forget passwords use it, and it's already built and
tested. Each link is one email out of the day's allowance (D12). Removing it means deleting a button.

### D9. The "Beta" badge

The header shows a "Beta" badge, and results say "Read by the AimStrat engine (beta)". Every page
already states the accuracy honestly: about 3 in 4 aim moves found today.

**Recommendation:** keep both until the engine meets your quality bar (D10), then remove them. Your
rule is "don't overclaim", and paid products in early access commonly keep the label. The accuracy
line stays either way.

### D10. Engine quality bar to start charging

Today the engine finds about 3 in 4 of the aim moves a person marks, misses small far enemies at
720p, and cuts some fights early.

**Recommendation:** pick numbers you can check, for example:

- 9 in 10 aim moves found on a set of your own labelled clips;
- fewer than 1 in 10 fights reported as misread in the feedback bank over a week of testers.

You can open with Free only before that, and turn on paid plans once it's met.

### D11. How to launch

**Recommendation:**

1. **A soft launch.** Open with `MAX_ACCOUNTS=200`. Share it with a small group first: your Discord,
   friends, one subreddit post.
2. Watch `/admin` and Modal's spend for a week.
3. Then lift the cap and do the bigger announcement.

Past the cap, new players see "New accounts are paused for a little while".

### D12. Money for launch day

- **GPU:** Modal's free $1 a month covers about 100 clips. Paying players need more.
  - **Recommendation:** add a card on Modal, set a monthly spending limit there (e.g. $20), and
    raise `MONTHLY_SITE_CLIP_BUDGET` to match.
  - **Cost flag:** about 1¢ a clip.
- **Email:** each sign-up needs a confirmation email. Resend's free plan sends 100 a day.
  - Past that, sign-ups wait until the next day, with a message saying so.
  - **Recommendation:** stay free for the soft launch. Move to Resend's paid plan once sign-ups
    pass about 50 a day.
  - **Cost flag:** about $20 a month; check the current price.

### D13. Backups off the server

Nightly backups are on the same server as the database. **Recommendation:** Backblaze B2's free
amount (a backup is a few MB). **Cost flag:** check whether it wants a card on file. Steps are in
`OPENING.md`.

## Part 2: What's left to build (Claude)

Times are Claude's work. "Waits on" means a decision above.

### Before taking money

| # | What | Time | Waits on |
|---|---|---|---|
| B1 | **Change email address** in Settings, with a confirmation sent to the new address | ~2 h | — |
| B2 | **Download my data** in Settings: account, profile, clips list and analyses as a file (the right of access in the EU and UK) | ~half a day | — |
| B3 | ~~Plan gating~~ **Built** (2026-12-27): My aim's top issues and progress held back on Free once checkout is open, with "See plans" | Done | — |
| B4 | ~~Checkout and subscriptions~~ **Built** (2026-12-27): Stripe checkout; the webhook turns the plan on, renews it, keeps it through a failed payment and to the end after cancelling, then ends it; Manage billing opens Stripe's portal; prices made in Stripe from the settings. Tested against a stand-in for Stripe. **Left: one run in a Stripe sandbox on the real site (O3)** | Done | O3 |
| B5 | ~~Upgrade and downgrade~~ **Built**: Pro ↔ Elite and monthly ↔ yearly in Stripe's portal; a player who pays is never sent to a second checkout | Done | — |
| B6 | ~~Payments in the Terms and plans page~~ **Done** (2026-12-27): renewal, cancelling, no refunds (with "except where the law requires"), no trial, and a note on Stripe's checkout page | Done | — |
| B7 | **Revenue on `/admin`:** paying players, monthly revenue, cancellations (Stripe's own dashboard has it meanwhile) | ~half a day | — |
| B8 | **Welcome email** after confirming: what to record, how to upload (optional) | ~1 h | — |

### Before opening to everyone

| # | What | Time | Waits on |
|---|---|---|---|
| B9 | **Sharing basics:** a preview image and text when aimstrat.app is posted on Discord, Reddit or X; a sitemap and robots file (none exist yet; only the tab icon does) | ~2–3 h | — |
| B10 | **Phone pass** on sign-up, profile, upload and results, plus fixes | ~half a day | — |
| B11 | **Bot sign-ups:** today's protection is email confirmation plus rate limits. If bots appear after launch, add a free challenge on sign-up (**cost flag:** check the provider's free tier) | ~2 h, only if needed | — |

### After launch

| # | What | Time |
|---|---|---|
| B12 | **Train on approved misread reports** (engine repo). **Cost flag:** GPU time per training run | ~1–2 days |
| B13 | **Practice plan:** drills from what the clip shows, never generic tips | ~2–3 days, needs the engine's advice layer |
| B14 | **Compare clips:** two clips side by side, per issue | ~1 day |
| B15 | **Share a result:** a public link to one result. Decide whether it may show the video, since that's personal data | ~1 day |
| B16 | **Profile, later:** compare with players of the same rank; link a Riot account to check the Riot ID (needs Riot's approval for their sign-in) | later |
| B17 | **Storage:** if the 256 GB disk fills, keep a smaller copy after analysis or shorten retention | ~half a day when needed |
| B18 | **Invites from `/admin`** in place of `ALLOWED_EMAILS` | ~half a day |

## Part 3: Your setup tasks

| # | What | Your time | When |
|---|---|---|---|
| O1 | **Redeploy the engine** on the Mac (`modal deploy`, steps in `WHERE_WE_ARE.md`) | ~3 min | Now |
| O2 | **Replace the exposed keys** (`WHERE_WE_ARE.md`) before strangers have accounts | ~15–25 min | Before opening |
| O3 | **Stripe account** (`OPENING.md`, Payments, steps 1–12 with links): a sandbox first, the secret key and webhook into `app.env`, one test purchase with card 4242 4242 4242 4242; then activate as an individual with your bank account, and switch to live keys | ~1 h + Stripe's review | Now (sandbox); live before opening |
| O4 | **Legal settings** in `app.env` (D7) | ~5 min | Before opening |
| O5 | **Turn on alert emails:** two secrets on the deploy repo (`WHERE_WE_ARE.md`) | ~2 min | Any time |
| O6 | **A lawyer's read** of Terms and Privacy (with payments). **Cost flag.** Also read Riot's rules for fan and community products ("Legal Jibber Jabber"), since a paid product sits beside their game. AimStrat doesn't use Riot's API, but keep their art and logos out of the site and ads | your call | Before charging |
| O7 | **Modal card and spending limit** (D12) | ~10 min | Before opening |
| O8 | **Backup bucket** (D13) | ~10 min | Optional |
| O9 | **Last test:** sign up, confirm, upload from a phone; upload one clip near 1 GB | ~20 min | The day before |
| O10 | **`support@aimstrat.app` reaching your inbox** (Cloudflare Email Routing, free; `OPENING.md`, Payments, step 2) and a Discord channel for help | ~15 min | Before Stripe's review |
| O11 | **Sales tax and VAT** (because of D3): ask an accountant where you must register; turn on Stripe Tax if you want it to work out and collect the tax (`STRIPE_AUTOMATIC_TAX=true`, **cost flag:** 0.5% a payment) | your call | Before charging real money |

## Part 4: Launch day

The full steps are in `OPENING.md`. In short:

1. `/admin` → "Opening to the public": every row ready.
2. In `app.env`: `ACCESS_MODE=open`, the legal settings, prices, `MAX_ACCOUNTS` (D11). Add
   `PAID_PLANS=true` only once B4 is tested.
3. Restart, then make an account from a private window with an address that isn't invited.
4. Post the link (D11). Watch `/admin`, Modal's spend and Resend's dashboard that day.

To close again: `ACCESS_MODE=closed` and restart. Nobody loses anything.

## Part 5: The order, step by step

1. **Now:** O1 (redeploy the engine), O2 (keys), O5 (alerts).
2. ~~Decide D1–D7~~ **Done** (2026-12-27), except `GOVERNING_LAW` (D7), which the owner types into
   `app.env` when ready.
3. **Publish, then O10 and O3 in a sandbox:** support@aimstrat.app forwarding, your Stripe account,
   the two keys in `app.env`, one test purchase (`OPENING.md`, Payments, Parts A and B). That confirms
   checkout on the real site.
4. **Claude builds B1, B2, B9, B10** (about 1–2 days in all). Meanwhile you activate Stripe
   (business details, bank) and see an accountant about tax (O11).
5. **D10:** is the engine good enough to charge? Until then, you can open with Free only
   (`PAID_PLANS=false`: paid plans show, nothing is held back).
6. **O6, O7, O9, O10**, live Stripe keys, then **launch** (Part 4), soft first (D11).
7. **After launch:** B7, B8, then B12–B18 as players ask.

## Decided so far

- 2026-12-27: a real public release with paid plans, not a beta. Accounts by email and password
  (plus email link and Discord). A player profile kept with the account.
- 2026-12-27: prices and clips (D1), My aim for paid plans (D2), Stripe (D3), minimum age 13.
- 2026-12-27: sell as yourself (D4), no trial (D5), no refunds (D6), AimStrat and
  support@aimstrat.app on the legal pages (D7).
- 2026-12-28: Stripe Managed Payments on (D3b): Stripe sells through Link and handles sales tax.
- Earlier: Discord sign-in (done), backups on the server (done), no Cloudflare rate-limit or bot
  rules (in-app limits instead), nothing paid until the owner says so.
