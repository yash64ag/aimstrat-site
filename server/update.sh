#!/usr/bin/env bash
# Every 2 minutes (aimstrat-update.timer), as root: publish AimStrat when its deploy repository changes.
# Nothing is built here: the ready-made app arrives from https://github.com/yash64ag/aimstrat-site (branch main).
# Keeps AimStrat's one import line in the shared Caddyfile, its Caddy site file and its systemd units current
# (Caddy changes are validated first and rolled back if rejected). Other sites on this server are not touched.
set -euo pipefail
SITE=/srv/aimstrat/site
CF=/etc/caddy/Caddyfile
LINE='import /etc/caddy/sites/*.caddy'
exec 9>/srv/aimstrat/.update.lock; flock -n 9 || exit 0

ensure_import() {
  grep -qxF "$LINE" "$CF" && return 0
  cp -p "$CF" /tmp/Caddyfile.aimstrat-prev
  printf '\n# Loads /etc/caddy/sites/*.caddy (keep this line)\n%s\n' "$LINE" >> "$CF"
  if caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1; then systemctl reload caddy
  else cp -p /tmp/Caddyfile.aimstrat-prev "$CF"; echo "could not add the import line; $CF left unchanged"; fi
}

caddy_site() {
  cmp -s "$SITE/server/aimstrat.caddy" /etc/caddy/sites/aimstrat.caddy && return 0
  [ -f /etc/caddy/sites/aimstrat.caddy ] && cp -p /etc/caddy/sites/aimstrat.caddy /tmp/aimstrat.caddy.prev
  install -m 644 "$SITE/server/aimstrat.caddy" /etc/caddy/sites/aimstrat.caddy
  if caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1; then systemctl reload caddy
  else
    if [ -f /tmp/aimstrat.caddy.prev ]; then install -m 644 /tmp/aimstrat.caddy.prev /etc/caddy/sites/aimstrat.caddy; else rm -f /etc/caddy/sites/aimstrat.caddy; fi
    echo "new AimStrat Caddy settings rejected; kept the old ones"
  fi
}

units() {
  local changed=no u
  for u in aimstrat-web.service aimstrat-update.service aimstrat-update.timer aimstrat-cleanup.service aimstrat-cleanup.timer aimstrat-backup.service aimstrat-backup.timer; do
    cmp -s "$SITE/server/$u" "/etc/systemd/system/$u" || { install -m 644 "$SITE/server/$u" "/etc/systemd/system/$u"; changed=yes; }
  done
  [ "$changed" = yes ] && systemctl daemon-reload
  systemctl enable --now aimstrat-cleanup.timer aimstrat-backup.timer >/dev/null 2>&1 || true
  echo "$changed"
}

main() {
  ensure_import
  git -C "$SITE" fetch -q --depth 1 origin main
  if [ "$(git -C "$SITE" rev-parse HEAD)" = "$(git -C "$SITE" rev-parse origin/main)" ] && [ "${1:-}" != --force ]; then
    # Nothing new to publish; still install units a newer updater added (e.g. the backup timer).
    [ "$(units)" = yes ] && echo "$(date -Is) installed new AimStrat units"
    exit 0
  fi
  git -C "$SITE" reset -q --hard origin/main
  chmod -R a+rX "$SITE"
  caddy_site
  units >/dev/null
  systemctl enable --now aimstrat-web.service >/dev/null 2>&1 || true
  systemctl restart aimstrat-web.service
  # Keep this updater itself current (takes effect on the next run).
  cmp -s "$SITE/server/update.sh" /usr/local/bin/aimstrat-update || install -m 755 "$SITE/server/update.sh" /usr/local/bin/aimstrat-update
  [ $((RANDOM % 50)) -eq 0 ] && git -C "$SITE" gc -q --prune=now || true
  echo "$(date -Is) published $(git -C "$SITE" log -1 --format=%s)"
}
main "$@"
