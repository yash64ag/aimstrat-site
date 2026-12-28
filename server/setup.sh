#!/usr/bin/env bash
# One-time setup of AimStrat on the owner's server (Ubuntu or Debian), as root:
#   curl -fsSL https://raw.githubusercontent.com/yash64ag/aimstrat-site/main/server/setup.sh | sudo bash
# Safe to run again (keeps existing settings and data).
#
# Joins the server's shared Caddy (as ClimaClue does) or, on a server without a web server, installs Caddy.
# Adds: user "aimstrat", /srv/aimstrat (app + data), /etc/aimstrat/app.env (secrets, root-only),
# /etc/caddy/sites/aimstrat.caddy plus one import line in /etc/caddy/Caddyfile (validated; restored if rejected),
# the aimstrat-web service on 127.0.0.1:3200, a 2-minute update timer and a daily clean-up timer.
# Does NOT touch the firewall, Docker, or any other site.
set -euo pipefail
REPO=https://github.com/yash64ag/aimstrat-site
SITE=/srv/aimstrat/site
DATA=/srv/aimstrat/data
ENVF=/etc/aimstrat/app.env
CF=/etc/caddy/Caddyfile
PORT=3200

say() { printf '\n== %s\n' "$*"; }
ask() { local v; read -r -p "$1" v </dev/tty || true; printf '%s' "$v"; }
asksecret() { local v; read -r -s -p "$1" v </dev/tty || true; echo >/dev/tty; printf '%s' "$v"; }
listening() { ss -ltnp 2>/dev/null | awk -v p=":$1\$" '$4 ~ p'; }

main() {
  [ "$(id -u)" = 0 ] || { echo "Run as root (log in as root, or put sudo before bash)."; exit 1; }
  command -v apt-get >/dev/null || { echo "This script is for Ubuntu or Debian."; exit 1; }

  say "checking the server"
  local before_other; before_other=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/ || true)
  if systemctl is-active --quiet caddy; then
    echo "Caddy is running: AimStrat joins it (other sites untouched)."
  elif [ -n "$(listening 80)$(listening 443)" ]; then
    echo "Something other than Caddy serves ports 80/443 here:"; listening 80; listening 443
    echo "Nothing was changed. Add AimStrat to that web server by hand (proxy aimstrat.app to 127.0.0.1:$PORT)."; exit 1
  else
    echo "No web server yet: installing Caddy."
    apt-get update -qq; apt-get install -y -qq caddy >/dev/null
    printf '# Front door for every project on this server; each one adds a file in /etc/caddy/sites/.\nimport /etc/caddy/sites/*.caddy\n' > "$CF"
    mkdir -p /etc/caddy/sites; systemctl enable --now caddy >/dev/null
  fi
  if [ -n "$(listening $PORT)" ] && ! systemctl is-active --quiet aimstrat-web; then
    echo "Port $PORT is already used by something else:"; listening $PORT; echo "Nothing was changed."; exit 1
  fi

  say "tools"
  apt-get update -qq
  apt-get install -y -qq git curl ca-certificates openssl >/dev/null
  local node_major=0
  command -v node >/dev/null && node_major=$(node -p 'process.versions.node.split(".")[0]')
  if [ "$node_major" -lt 20 ]; then
    echo "Installing Node.js 22 (found ${node_major:-none})."
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
    apt-get install -y -qq nodejs >/dev/null
  fi
  echo "node $(node -v), caddy $(caddy version | cut -d' ' -f1)"

  say "user and folders"
  id aimstrat >/dev/null 2>&1 || useradd --system --home /srv/aimstrat --shell /usr/sbin/nologin aimstrat
  mkdir -p "$DATA" /etc/aimstrat /etc/caddy/sites
  chown aimstrat:aimstrat "$DATA"; chmod 700 "$DATA"

  say "downloading AimStrat"
  if [ -d "$SITE/.git" ]; then git -C "$SITE" fetch -q --depth 1 origin main && git -C "$SITE" reset -q --hard origin/main
  else git clone -q --depth 1 "$REPO" "$SITE"; fi
  chmod -R a+rX "$SITE"
  echo "version: $(git -C "$SITE" log -1 --format=%s)"

  say "settings ($ENVF, readable by root only)"
  if [ -f "$ENVF" ]; then
    echo "Kept the existing settings. To change them: sudo nano $ENVF, then sudo systemctl restart aimstrat-web"
  else
    echo "Only the addresses you allow can sign in while AimStrat is closed."
    local email id secret
    email=$(ask "Your email (the one on your Discord account): ")
    echo "Discord sign-in (discord.com/developers/applications > your app > OAuth2)."
    echo "Not ready? Press Enter twice to skip: the site still runs, sign-in is added later."
    id=$(ask "Discord Client ID: ")
    secret=$(asksecret "Discord Client Secret (hidden): ")
    umask 077
    cat > "$ENVF" <<ENV
# AimStrat secrets and settings. Root-only; never put this file in Git.
# After a change: sudo systemctl restart aimstrat-web
BETTER_AUTH_SECRET=$(openssl rand -base64 33 | tr -d '\n')
WORKER_TOKEN=$(openssl rand -hex 32)
CRON_SECRET=$(openssl rand -hex 32)
ALLOWED_EMAILS=${email}
ADMIN_EMAILS=${email}
DISCORD_CLIENT_ID=${id}
DISCORD_CLIENT_SECRET=${secret}
ENV
    chmod 600 "$ENVF"; umask 022
    echo "Saved. Secrets were generated here and are not shown."
  fi

  say "adding AimStrat to Caddy and starting it"
  install -m 755 "$SITE/server/update.sh" /usr/local/bin/aimstrat-update
  for u in aimstrat-web.service aimstrat-update.service aimstrat-update.timer aimstrat-cleanup.service aimstrat-cleanup.timer aimstrat-backup.service aimstrat-backup.timer; do
    install -m 644 "$SITE/server/$u" "/etc/systemd/system/$u"
  done
  systemctl daemon-reload
  [ -f "$CF.before-aimstrat" ] || cp -p "$CF" "$CF.before-aimstrat"
  /usr/local/bin/aimstrat-update --force
  systemctl enable --now aimstrat-update.timer aimstrat-cleanup.timer aimstrat-backup.timer >/dev/null

  say "checks"
  local i
  for i in $(seq 1 30); do curl -fs -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 1; done
  echo "app:        $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/)"
  echo "front door: $(curl -s -H 'Host: aimstrat.app' http://127.0.0.1/ | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//')"
  echo "other site on this server before: $before_other  after: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/ || true)"
  grep -q '^DISCORD_CLIENT_ID=.\+' "$ENVF" || echo "NOTE: sign-in is off until Discord is added: sudo nano $ENVF, then sudo systemctl restart aimstrat-web"
  echo "Server IPv4 (for Cloudflare's A record): $(curl -fsS -4 https://ifconfig.co 2>/dev/null || hostname -I | cut -d' ' -f1)"
  echo "DONE. Logs: journalctl -u aimstrat-web -n 50"
}
main "$@"
