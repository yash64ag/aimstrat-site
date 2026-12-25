# AimStrat on the owner's server

Same scheme as ClimaClue: **Cloudflare** (DNS, public HTTPS) → the server's shared **Caddy** → the AimStrat
web app on `127.0.0.1:3200`. The ready-made app comes from the public deploy repository
`yash64ag/aimstrat-site` (branch `main`); nothing is built on the server. Its source is the private
`yash64ag/aimstrat-web-app`; the engine is not part of either.

- `setup.sh`: one-time setup (run as root; safe to run again). Asks for your email and Discord sign-in keys.
- `update.sh`: every 2 minutes, publishes a new version when `main` changes (installed as `/usr/local/bin/aimstrat-update`).
- `aimstrat-web.service`: the app (user `aimstrat`, low CPU priority so the other sites go first).
- `aimstrat.caddy`: `aimstrat.app` (and `www`, redirected) to the app.
- `aimstrat-cleanup.*`: daily clean-up of videos past their retention period.
- `.github/workflows/uptime.yml` (in the deploy repository): every 10 minutes GitHub checks the site and
  `/api/health`; a problem emails the address in the `ALERT_EMAIL_TO` secret (sent with the Resend key in
  `ALERT_SMTP_PASSWORD`) and opens an issue there as a record, closed when the site is well.

On the server:

    /srv/aimstrat/site     clone of aimstrat-site (the app)
    /srv/aimstrat/data     the database and uploaded clips (back this up)
    /etc/aimstrat/app.env  secrets and the allowed email (root-only)

Useful commands:

    journalctl -u aimstrat-web -n 50       the app's log
    sudo systemctl restart aimstrat-web     after editing /etc/aimstrat/app.env
    sudo aimstrat-update --force            publish now instead of waiting 2 minutes
    curl -s localhost:3200/api/health       the checks the uptime alert reads (numbers on /admin)
