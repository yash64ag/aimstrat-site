# Opening AimStrat to the public

How to open aimstrat.app to anyone, what protects it once it's open, and how to close it again. The
owner decides when. `/admin` shows an **Opening to the public** checklist with the live numbers.
What still has to be built or decided before that day is in `LAUNCH_CHECKLIST.md`.

Today aimstrat.app is closed (`ACCESS_MODE=closed`): only invited addresses can sign in or make an account.

## What a player can do once it's open (built 2026-12-27)

- **Make an account:** at `/sign-up` with a name, email and password, or with Discord. A password account must confirm its email (a link valid 24 hours) before the password works. The form asks the player to confirm they're at least `MIN_AGE` and agree to the Terms.
- **Sign in:** email and password, an emailed link (secondary), or Discord.
- **Forget a password:** `/forgot-password` emails a reset link (1 hour, used once). Resetting signs the player out everywhere else. The same page lets a Discord or email-link player add a password.
- **Settings:** see how they can sign in, change or add a password, link Discord.
- **Profile** (`/profile`): name, Riot ID, region, current and peak rank, role, mains, goal. Only the player sees it. It doesn't change how a clip is read. A new player lands on it, welcomed, after confirming their email.
- **Plans:** Free, Pro and Elite (`/pricing`). Each plan has its own clips a month. Until prices are set and checkout is connected, paid plans show "Price coming soon" or "coming soon" and can't be bought. The owner can give a player a plan from `/admin` (testers, friends).
- **Billing** (`/billing`): their plan and this month's clips.

Safety built into accounts:

- The sign-up form never says whether an address already has an account. An existing address gets the same "check your inbox" answer, and its owner gets an email saying someone tried to sign up with it.
- Someone can't claim another person's email with a password: the account doesn't work until the email is confirmed, and if the real owner signs in with an emailed link first, the stranger's password is removed.
- Discord won't attach to an account whose email isn't confirmed.
- Passwords are 8 to 128 characters and stored hashed (scrypt), never as typed.

## The limits once open

| Limit | Default (setting) | What it protects |
|---|---|---|
| Free plan clips per month | 10 (`MONTHLY_CLIP_LIMIT`, the owner's call on 2026-12-30) | GPU cost. Clips that fail the checks or that the engine can't read don't count. The month resets on the 1st (UTC). |
| Pro / Elite clips per month | 100 / 200 (`PRO_CLIPS_PER_MONTH`, `ELITE_CLIPS_PER_MONTH`) | Same, for paying players (the owner's numbers, 2026-12-27; Elite to be tweaked). Clips reset on the 1st for everyone, not on the renewal date. |
| Free clips the whole site analyses per month | 80 (`MONTHLY_SITE_CLIP_BUDGET`, 0 = no limit) | **Your GPU bill.** At about 1¢ a clip, 80 stays inside Modal's free $1 a month. Only Free-plan clips count; paying players and admins are never stopped by it. Once reached, Free players see "Free uploads are full for this month". |
| Accounts | no cap (`MAX_ACCOUNTS`, 0 = no cap) | A brake for launch day if needed. Past it, new players see "New accounts are paused for a little while". Invited and admin addresses don't count. |
| Emails per day | 100 (`EMAIL_DAILY_LIMIT`, 0 = no limit) | Resend's free plan (100 a day, 3,000 a month). Sign-ups each need a confirmation email, so a busy launch day can use this up: see the decision on email in `LAUNCH_CHECKLIST.md`. |
| Emails kept for sign-in | 30 (`EMAIL_RESERVED_FOR_SIGN_IN`) | "Report ready" emails stop when only 30 are left, so confirmation, reset and sign-in emails still go out. |
| Account emails per address | 5 an hour (`AUTH_EMAILS_PER_HOUR`) | Someone filling a stranger's inbox. Covers sign-in links, confirmations and resets. Over the limit, confirmation and reset emails are skipped silently (so nobody learns whether an account exists); a sign-in link says "Too many". |
| Sign-in requests per visitor | 3 per 10 seconds (the sign-in library's own limit) | Bots. The app reads the visitor's real address from Cloudflare's `CF-Connecting-IP` header; Caddy replaces that header on any request that didn't come through Cloudflare, so it can't be faked. |
| Clips per report, GPUs at once | 20, 3 (`MAX_CLIPS_PER_REPORT`, `WORKER_MAX_PARALLEL`) | Unchanged. |

## Prices and plans

Decided by the owner on 2026-12-27, and the defaults in the code (`src/lib/config.ts`):

| Plan | Price | Clips a month | Beyond clips |
|---|---|---|---|
| Free | $0 | 3 | Every fight of every clip read in full |
| Pro | $9.99 a month, or $89.99 a year | 100 | My aim (top issues across all clips) and progress over time |
| Elite | $19.99 a month, or $159 a year (to be tweaked) | 200 | Everything in Pro, first access to new features |

To change one, set it in `/etc/aimstrat/app.env` (`PRICE_PRO_MONTHLY=…`, `PRO_CLIPS_PER_MONTH=…`, …) and
restart. Stripe follows by itself: the next checkout makes the new price in Stripe. People already
subscribed keep the price they signed up at.

My aim and progress are held back for Free players **only once checkout is open**. Until then,
everyone gets everything, so nobody meets a lock they can't open. Admins always get everything.

## Payments (Stripe)

Built and tested on 2026-12-27 against a stand-in for Stripe (`scripts/e2e-payments.cjs`). Not yet
tried against a real Stripe account. How it works:

- **Checkout:** "Get Pro" opens Stripe's own checkout page; AimStrat never sees card numbers.
- **Products and prices:** made in Stripe from the settings above, so there's nothing to type into Stripe by hand.
- **The webhook:** tells the app when a plan starts, renews, has a failed payment (the plan stays on while Stripe retries the card), is cancelled (it stays on until the end of the paid period) or ends.
- **Manage billing:** this button on Billing opens Stripe's customer portal: card, invoices, switch between Pro and Elite or monthly and yearly, cancel.
  A bigger plan starts at once and the difference for the rest of the period is charged at once, so
  the next bill is just the new price. A smaller plan, or yearly to monthly, starts when the paid
  period ends (no credit, nothing to refund). The site sets this up in Stripe itself.
- **Already paying:** someone who already pays and picks another plan is sent to the portal, never to a second checkout.

### Managed Payments: who sells, and who handles tax

Stripe switches **Managed Payments** on by default for new accounts. The site says on every checkout
whether to use it (`STRIPE_MANAGED_PAYMENTS`), so the account's default doesn't decide. **On, the
owner's choice (2026-12-28), and the default in the code.** With it on:

- Turn off automatic refund approval at
  [dashboard.stripe.com/settings/managed-payments](https://dashboard.stripe.com/settings/managed-payments),
  so refund requests come to you (Stripe may still refund in some cases).
- Step 11 (tax) mostly falls away: Stripe registers, collects and files in the 80+ countries it
  covers. Keep `STRIPE_AUTOMATIC_TAX` off. An accountant still matters for income tax.

| | Off (AimStrat sells) | On (Stripe sells, through Link) |
|---|---|---|
| Sales tax and VAT | the owner registers, collects (Stripe Tax can calculate it, 0.5%) and files | Stripe calculates, collects, files and pays it in 80+ countries |
| Disputes and payment questions | the owner answers them | Stripe handles them ($15 a dispute either way) |
| Refunds | only those the owner gives | Stripe approves "eligible" refund requests by itself unless that's turned off in [its settings](https://dashboard.stripe.com/settings/managed-payments), and may still refund in some cases |
| What players see | "AimStrat" on the payment page and statement | "Sold through Link"; statement `LINK.COM* AIMSTRAT` |
| Fees on $9.99 (US card) | 2.9% + 30¢ + 0.7% Stripe Billing ≈ 66¢ | the same + 3.5% ≈ $1.01 |
| Our note on Stripe's page | shown | not allowed (Stripe shows its own terms); the note is on the plans page either way |

Products carry Stripe's tax category `txcd_10103000` (software as a service, personal use), which
Managed Payments needs; the site sets it.

### The owner's steps

Links checked against Stripe's own documentation on 2026-12-27. Stripe moves its menus around: if a
link lands somewhere else, use the search box at the top of the Stripe dashboard.

**Cost flag:** Stripe has no monthly fee. Each card payment costs about 2.9% + 30¢ (more for some
cards and countries), plus 0.7% for Stripe Billing on subscriptions; plus 3.5% with Managed Payments,
or 0.5% for Stripe Tax without it (step 11).

**Who can open the account:** Stripe needs the person responsible for the account to be an adult.
Someone under 18 has to add a parent or guardian, who becomes responsible for it
([Stripe's rule](https://support.stripe.com/questions/age-requirement-to-create-a-stripe-account)).

**Part A: before Stripe (about 10 minutes)**

1. **Publish the site's latest version** (Claude does it, with your go-ahead). Stripe's review looks
   at aimstrat.app for the prices, the Terms (cancelling and refunds) and a contact address. Those
   pages are public even while sign-in is closed.
2. **Make `support@aimstrat.app` reach your inbox.** It's free with Cloudflare Email Routing,
   because Cloudflare already runs aimstrat.app's DNS.
   - Open [dash.cloudflare.com](https://dash.cloudflare.com), then aimstrat.app, then **Email**,
     then **Email Routing**, and follow its steps
     ([Cloudflare's guide](https://developers.cloudflare.com/email-routing/get-started/enable-email-routing/)).
   - Add the address `support`, sending to your own inbox. Confirm the email Cloudflare sends you.
   - Let Cloudflare add the records it suggests. It only touches aimstrat.app's mail-receiving
     records: sending with Resend uses `send.aimstrat.app` and keeps working. If Cloudflare says other
     mail records are already there, stop and ask Claude.
   - Test it: send an email to support@aimstrat.app from another address.

**Part B: try it with test money (about 20 minutes)**

3. **Make a Stripe account:** [dashboard.stripe.com/register](https://dashboard.stripe.com/register).
4. **Open a sandbox.** That's Stripe's practice copy: fake cards, no real money
   ([about sandboxes](https://docs.stripe.com/sandboxes)).
   - In the dashboard, open the account picker (top left), then **Sandboxes**.
   - Create one called "AimStrat test" and open it.
5. **The secret key.**
   - Open [dashboard.stripe.com/apikeys](https://dashboard.stripe.com/apikeys) while in the sandbox.
   - Reveal the **Secret key** (`sk_test_…`) and copy it.
6. **The webhook.** This is how Stripe tells the site that someone paid.
   - Open [dashboard.stripe.com/webhooks](https://dashboard.stripe.com/webhooks) while in the
     sandbox, then **Create an event destination** (or **Add endpoint**).
   - Endpoint URL: `https://aimstrat.app/api/stripe/webhook`
   - Events:
     - `checkout.session.completed`
     - `customer.subscription.created`, `customer.subscription.updated` and
       `customer.subscription.deleted`
     - `customer.subscription.paused` and `customer.subscription.resumed`
     - `invoice.paid` and `invoice.payment_failed`
   - Save it, open it, and reveal its **Signing secret** (`whsec_…`).
7. **Put both in the server's settings.** Type them in yourself, and never screenshot that file:

   ```bash
   sudo nano /etc/aimstrat/app.env
   ```

   Add these lines, with your two values:

   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   PAID_PLANS=true
   ```

   Save (Ctrl+O, Enter, Ctrl+X), then restart:

   ```bash
   sudo systemctl restart aimstrat-web
   ```

   While the site is closed, only invited addresses can sign in, so nobody else can reach checkout.
8. **One test purchase.**
   - Sign in, open Plans, then **Get Pro**.
   - Pay with the test card `4242 4242 4242 4242`, any future date, any 3 digits and any postcode.
   - Back on Billing, it should say Pro and "Renews on …".
   - Press **Manage billing**: switch to Elite, then cancel. Billing should say "Cancelled · your plan
     stays on until …".
   - If anything looks wrong, tell Claude what the page said.

**Part C: real money, into your bank (about 20 minutes, then Stripe's review)**

9. **Activate the account:**
   [dashboard.stripe.com/account/onboarding](https://dashboard.stripe.com/account/onboarding).
   - Business type: **Individual** (sole proprietor). That's selling as yourself, the owner's choice (D4).
   - Your legal name, date of birth, address and an ID number. Stripe uses these to check who you
     are, as the law requires of it; players don't see them.
   - Website: `https://aimstrat.app`. Description: "Valorant aim analysis from gameplay clips,
     sold as monthly or yearly subscriptions."
   - **Bank account:** the one the money should go to.
   - The country can't be changed after activating.
10. **What players see, and payouts.**
    - Public details, at [dashboard.stripe.com/settings/public](https://dashboard.stripe.com/settings/public):
      - Business name: `AimStrat`
      - Support email: `support@aimstrat.app`
      - Website: `https://aimstrat.app`
      - Privacy policy: `https://aimstrat.app/privacy`
      - Terms of service, if it asks: `https://aimstrat.app/terms`
    - Card statement name, at
      [dashboard.stripe.com/settings/business-details](https://dashboard.stripe.com/settings/business-details):
      `AIMSTRAT`. This is what shows on players' bank statements.
    - Bank account and payout schedule, at
      [dashboard.stripe.com/settings/payouts](https://dashboard.stripe.com/settings/payouts): check
      the account, and choose daily, weekly or monthly payouts.
    - Receipts, at [dashboard.stripe.com/settings/emails](https://dashboard.stripe.com/settings/emails):
      turn on **Successful payments**, so each player gets a receipt.
    - Optional: your logo and colour at
      [dashboard.stripe.com/settings/branding](https://dashboard.stripe.com/settings/branding).
11. **Managed Payments on the real account** (decided D3b; sandbox settings don't carry over).
    - Open [dashboard.stripe.com/settings/managed-payments](https://dashboard.stripe.com/settings/managed-payments)
      outside the sandbox, review the terms and pricing, and follow its activation steps
      ([Stripe's help](https://support.stripe.com/questions/get-started-with-stripe-managed-payments)).
    - Refund requests: **Email me for approval** (you have 48 hours to answer each one).
    - Preset tax category: **Software as a service (SaaS) - personal use**. The site sets this on its
      own products too, the first time each is used.
    - Include tax in prices: **No** (tax is added at checkout where it's owed).
    - Stripe then registers, collects and files sales tax in the countries it covers. An accountant
      still matters for your income tax.
12. **Switch the site to real keys**, once Stripe has approved the account.
    - Leave the sandbox (account picker, back to your account).
    - At [dashboard.stripe.com/apikeys](https://dashboard.stripe.com/apikeys), create or reveal the
      live **Secret key** (`sk_live_…`). Copy it straight into `app.env`: Stripe shows a live key only
      once.
    - Repeat step 6 outside the sandbox: a live webhook with the same address and events, and a new
      signing secret.
    - Replace both lines in `app.env` and restart (step 7).
    - The test subscriptions don't carry over. The site notices a payment record from the sandbox the
      first time it's used (Get a plan or Manage billing), clears it and starts afresh, so your own
      account goes back to Free (as owner, everything stays open to you anyway).
    - You can delete the sandbox's webhook destination: once `app.env` has the live signing secret,
      the site refuses the sandbox's events anyway.
    - From then on, a real card is charged. The money goes to your Stripe balance, then to your bank on
      the payout schedule. Stripe's first payout can take longer while it gets to know the account.
13. **One real purchase without spending:** at
    [dashboard.stripe.com/coupons](https://dashboard.stripe.com/coupons), create a coupon: 100% off,
    duration **Once**, with a customer-facing code (e.g. `AIMTEST`) limited to 1 redemption. Get Pro,
    enter the code on Stripe's page ($0 today), check Billing says Pro, then cancel from Manage
    billing. If the code is refused, buy Pro with your own card instead ($9.99, not refunded) and
    cancel.

## Before opening: the owner's part

1. **The decisions left** in `LAUNCH_CHECKLIST.md` (pricing, paid extras, Stripe and the minimum age are decided).
2. **The legal settings** in `/etc/aimstrat/app.env` (see "The switch" for how to edit it):
   - `OPERATOR_NAME`: **AimStrat** (decided 2026-12-27; the default, so nothing to set). The pages name AimStrat, not the owner.
   - `CONTACT_EMAIL`: **support@aimstrat.app** (decided; the default). It must reach the owner's inbox: Payments, step 2.
   - `MIN_AGE=`: 13 (decided 2026-12-27; it's the default, so nothing to set).
   - `GOVERNING_LAW=`: for example `England and Wales`. Usually where you live.
   - A lawyer's read of `/terms` and `/privacy` before strangers pay is wise. The drafts describe what the code really does, but they aren't legal advice.
3. **The engine on Modal.** Deploy the latest version (`WHERE_WE_ARE.md`). The "GPU analysis" row on `/admin` turns Ready once a clip has been analysed.
4. **GPU money.** Modal's free $1 a month covers about 100 clips. Paying players need more: add a card on Modal and set a spending limit there. **Cost flag:** about 1¢ a clip, plus the GPU's start each time it wakes.
5. **Replace the exposed keys** (`WHERE_WE_ARE.md`) before strangers have accounts.
6. **Optional: backups off the server** (below).
7. **A last test.** Sign up, confirm, upload from a phone, and upload one large clip (near 1 GB).

## The switch

On the server:

```bash
sudo nano /etc/aimstrat/app.env
```

Add or change these lines:

```
ACCESS_MODE=open
GOVERNING_LAW=...
```

Optional: change any limit from the tables above. Then save (Ctrl+O, Enter, Ctrl+X) and restart:

```bash
sudo systemctl restart aimstrat-web
```

`app.env` wins over the `ACCESS_MODE=closed` line in the service file. `/admin` should now say
"Open: anyone can sign up". Make an account from a private browser window with an address that
isn't invited, to see what a new player sees.

## While it's open: what to watch

- **`/admin`.** Accounts, clips this month (and how many came from Free players against the site budget), emails today, paid plans, server errors, disk space, and the last backup.
- **`/admin/feedback`.** Misread reports to approve or reject.
- **Modal's usage page.** Real GPU spend.
- **Resend's dashboard.** Bounces. Many bounces can get the sending domain paused.

## Closing again

Set `ACCESS_MODE=closed` in `app.env` and restart. Only invited addresses can sign in, and players
who were signed in are let out at their next page. Their accounts, clips, profiles and reports stay;
reopening lets them back in.

## Backups and restoring

- **What a backup holds:** the whole database (accounts, profiles, plans, analyses, reports, misread reports, settings). Not the clip videos, which are deleted after 30 days anyway.
- **Where:** `/srv/aimstrat/data/backups/aimstrat-YYYY-MM-DD.tar.gz` (readable only by the app). Kept 14 days (`BACKUP_KEEP_DAYS`).
- **When:** the `aimstrat-backup.timer` runs every night at 03:41 UTC. The server's updater installs it by itself. `/admin` shows the last one.
- **To run one now:** `sudo systemctl start aimstrat-backup`.
- **To restore:** this stops the site for under a minute.
  - List the backups with `sudo bash /srv/aimstrat/site/server/restore.sh`.
  - Then restore one with `sudo bash /srv/aimstrat/site/server/restore.sh aimstrat-YYYY-MM-DD.tar.gz`.
  - The database it replaces is kept beside it (`pglite.before-restore-…`) until you delete it.
  - Anything that changed after that backup is lost.
- **Off the server (optional).** Today's backups sit on the same server as the database, so they protect against mistakes, not a dead server. Make a bucket at any S3-compatible storage and set `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` (and `BACKUP_S3_REGION` if needed). Backblaze B2 and Cloudflare R2 both have free amounts. **Cost flag:** check whether the provider wants a card on file.
- **Tested 2026-12-27.** A backup made from a running app was restored after deleting the database; accounts and clips came back and the app started normally.

## Tested (2026-12-27)

`scripts/e2e-payments.cjs` runs paying in a real browser against a stand-in for Stripe
(`scripts/fake-stripe.cjs`): My aim held back on Free, buying Pro, the webhook turning it on, My aim
opening up, switching plan and Manage billing going to the portal, cancelling, the period ending,
and a forged webhook refused. `tests/billing.test.ts` covers the same rules.

`scripts/e2e-opening.cjs` runs the whole public flow in a real browser: plans with and without
prices, sign-up, the Terms box, signing in before confirming, confirming, the welcome profile,
saving and reloading the profile, the Free limit, Billing, changing the password, forgetting it and
resetting it, the old password refused, paused sign-ups, the hourly email limit, the owner giving a
plan, the player's new clips, and a backup. `tests/accounts.test.ts` and `tests/opening.test.ts` cover
the same rules in unit tests.
