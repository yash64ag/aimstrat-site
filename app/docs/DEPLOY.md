# Putting AimStrat online: the managed-services alternative

**Not the chosen setup.** Since 2026-12-02 AimStrat is hosted on the owner's own server like ClimaClue
(`SERVER.md`). This page stays for when the app outgrows one server.

Nothing here has been set up yet: each step needs an account in the owner's name. The site stays
**closed** throughout (`ACCESS_MODE=closed`): only the addresses in `ALLOWED_EMAILS` can sign in.

## The recommended setup and what it costs

| Part | Service | Why | Cost at the start |
|---|---|---|---|
| Domain | Cloudflare Registrar (or any registrar) | sold at cost; DNS in the same place as storage | about $10–15 a year for a `.com` |
| Web app | Vercel | built for Next.js; HTTPS, previews per branch, daily cron | Hobby is free but **non-commercial only**; Pro is $20 a month once AimStrat charges or runs as a business |
| Database | Neon (Postgres) | serverless Postgres with a free tier | free tier is enough for a closed beta |
| Clip storage | Cloudflare R2 | S3-compatible, **no fee for downloads** (videos are watched back on the results page) | 10 GB free, then $0.015 per GB-month |
| Email | Resend | sign-in links and "your diagnosis is ready" | free up to about 3,000 emails a month |
| GPU worker | Modal | per-second GPU billing, nothing runs while idle | Starter plan includes $30 a month of credits; L4 about $0.80 an hour, T4 about $0.59 |

**Rough cost per clip on the GPU:** the engine takes 0.5–0.7 s per analysed frame on the owner's
GTX 1650 Super; an L4 should be several times faster. If it reaches about 0.15 s a frame, a 30 s
clip at 60 fps (1,800 frames) takes about 4–5 minutes, roughly **$0.06–0.15 per clip** with start-up
time and CPU. That is an estimate until the engine is timed on Modal: measure it on the first real
jobs. At that rate Modal's free $30 covers a few hundred clips a month.

Everything else can be swapped: any Postgres (Supabase, a managed or self-hosted one) works with
`DATABASE_URL`; any S3-compatible bucket works with the `S3_*` settings; the worker contract is
plain HTTP, so a rented GPU machine or RunPod works too.

Prices checked on 2026-11-27 ([Vercel](https://vercel.com/pricing),
[Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), [Modal](https://modal.com/pricing));
check again before signing up.

## Steps

### 1. Domain

Buy the domain and keep its DNS at Cloudflare. Nothing else is needed yet.

### 2. Database (Neon)

Create a project. Copy the **pooled** connection string; it becomes `DATABASE_URL` in Vercel.
The tables are created and updated automatically on every Vercel deploy (the `vercel-build`
script runs the migrations in `drizzle/` before building), so there is nothing to run by hand.

### 3. Clip storage (Cloudflare R2)

1. Create a bucket (e.g. `aimstrat-clips`). Leave public access **off**.
2. Create an R2 API token with "Object Read & Write" on that bucket only. Note the access key id,
   secret and the account's S3 endpoint (`https://<account id>.r2.cloudflarestorage.com`).
3. Add a CORS policy on the bucket so browsers can upload parts and play videos:

```json
[
  {
    "AllowedOrigins": ["https://your-domain.example"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```

4. Add a lifecycle rule to abort incomplete multipart uploads after 1 day (the app also cleans
   these up, this catches anything it misses).

### 4. Email (Resend)

Add the domain in Resend and create the DNS records it lists (SPF, DKIM) at Cloudflare. Create an
API key. Sign-in links will come from e.g. `AimStrat <noreply@your-domain.example>`.

### 5. Web app (Vercel)

1. Import `yash64ag/aimstrat-web-app` into Vercel (it asks for access to this repository only).
2. Set the environment variables below for Production.
3. Deploy, then add the domain in the project's settings; Vercel shows the DNS records to add at
   Cloudflare and issues the HTTPS certificate itself.
4. `vercel.json` schedules the daily clean-up (`/api/cron/cleanup`); Vercel sends `CRON_SECRET` with it.

The app refuses to start in production while any development setting is left (it lists them in
the deployment log).

### 6. GPU worker

Until the engine is packaged, run the stub against the live site from any computer to check the
whole flow:

```bash
python worker/stub_worker.py --url https://your-domain.example --token <WORKER_TOKEN>
```

Then the engine's Modal worker (`docs/WORKER_CONTRACT.md`).

## Environment variables

Generate each secret with `openssl rand -base64 32` (or any password manager's 32+ character
generator). `.env.example` lists them all with their defaults.

| Variable | Production value |
|---|---|
| `APP_URL` | `https://your-domain.example` |
| `DATABASE_URL` | Neon's pooled connection string |
| `BETTER_AUTH_SECRET` | a new secret (32+ characters) |
| `ACCESS_MODE` | `closed` until the open beta |
| `ALLOWED_EMAILS` | the owner's address (comma-separated list) |
| `ADMIN_EMAILS` | the owner's address |
| `STORAGE_DRIVER` | `s3` |
| `S3_ENDPOINT` | `https://<account id>.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | the bucket name |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | the R2 token |
| `EMAIL_DRIVER` | `resend` |
| `RESEND_API_KEY` | the Resend key |
| `EMAIL_FROM` | `AimStrat <noreply@your-domain.example>` |
| `WORKER_TOKEN` | a new secret; the worker gets the same one |
| `WORKER_WAKE_URL`, `WORKER_WAKE_TOKEN` | the Modal endpoint, once there is one |
| `CRON_SECRET` | a new secret |

Optional: `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` add "Sign in with Discord";
`MAX_UPLOAD_MB`, `MAX_CLIP_SECONDS`, `MIN_CLIP_SECONDS`, `MIN_VIDEO_HEIGHT`, `MIN_FPS`,
`CLIP_RETENTION_DAYS`, `MONTHLY_CLIP_LIMIT`, `JOB_LEASE_SECONDS`, `JOB_MAX_ATTEMPTS` change the
limits.

`ACCESS_MODE` is read when the site is built: after changing it, redeploy.

## Opening the beta later

Set `ACCESS_MODE=open` (anyone can sign up, `MONTHLY_CLIP_LIMIT` clips a month each, admins
unlimited) and redeploy. Before that: the full privacy policy and terms (the `/privacy` page is a
plain summary, not a legal policy), and a look at GPU costs from the closed beta.
