# Hosting AimStrat the ClimaClue way

Decided 2026-12-02 (owner: "the same process as ClimaClue"). Replaces the Vercel plan in `DEPLOY.md`,
which stays as an alternative. No paid service is involved.

```
player ── https ──▶ Cloudflare (DNS for aimstrat.app, public HTTPS, free)
                        │ proxied to the server's IP
                        ▼
              the owner's server (the one ClimaClue runs on)
              Caddy (shared front door) ── aimstrat.app ──▶ 127.0.0.1:3200  aimstrat-web (Node)
                                                              /srv/aimstrat/data: database + clips
```

- **Code path:** this repository (private source) → `deploy/publish.sh` builds the app → the result is
  pushed to the public deploy repository `yash64ag/aimstrat-site` → the server's timer pulls it within
  2 minutes and restarts the app. Nothing is built on the server. Only the built web app is public there:
  no source, no secrets, nothing from the engine.
- **Database:** the embedded Postgres (PGlite) inside the app process, in `/srv/aimstrat/data`
  (`EMBEDDED_DATABASE=true`). No database server to run or pay for.
- **Clips:** on the server's disk (`STORAGE_DRIVER=disk`), with the same signed links as S3/R2.
- **Sign-in:** Discord (no email service needed). Email sign-in links appear once an email service is set.
- **Secrets:** generated on the server by `setup.sh` into `/etc/aimstrat/app.env` (root-only).
- **GPU:** not on this server. The engine worker runs elsewhere (Modal or a GPU machine) and talks to
  the app over HTTPS (`WORKER_CONTRACT.md`).

Server files and commands: `deploy/server/README.md`.

## Owner's steps (one time)

1. GitHub: create an **empty public** repository named `aimstrat-site`, and give the Claude GitHub app
   access to it. Claude publishes the built app there.
2. Cloudflare (the account that has climaclue.com): Add a domain → `aimstrat.app` → Free plan. Cloudflare
   shows two nameservers.
3. Namecheap: Domain List → aimstrat.app → Manage → Nameservers → Custom DNS → enter Cloudflare's two.
4. Cloudflare → aimstrat.app → DNS: an `A` record `@` with the server's IPv4 (the same as climaclue.com's
   `A` record) and a `CNAME` `www` → `aimstrat.app`, both **Proxied** (orange cloud). SSL/TLS mode: the
   same as climaclue.com.
5. Discord: discord.com/developers/applications → New Application "AimStrat" → OAuth2 → copy the Client
   ID, reset and copy the Client Secret, add the redirect `https://aimstrat.app/api/auth/callback/discord`.
6. On the server (SSH, as for ClimaClue):
   `curl -fsSL https://raw.githubusercontent.com/yash64ag/aimstrat-site/main/server/setup.sh | sudo bash`
   It asks for your email (the one on your Discord account) and the two Discord values.
7. Open https://aimstrat.app and sign in with Discord.

## Limits to keep in mind

- One server: fine for the closed beta and a good while after. When the userbase outgrows it, the same
  app moves to a managed Postgres (`DATABASE_URL`) and R2 (`STORAGE_DRIVER=s3`) with no code change.
- The database is copied every night to `/srv/aimstrat/data/backups` (14 days kept; restore with
  `server/restore.sh`). A copy off the server is optional (`docs/OPENING.md`). Clip videos aren't
  backed up: they're deleted after 30 days anyway.
- Cloudflare's free plan allows 100 MB per request; uploads go in 8 MB parts, so this is not a limit.
