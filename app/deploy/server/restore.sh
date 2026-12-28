#!/usr/bin/env bash
# Puts a nightly backup back in place of AimStrat's database. Run as root on the server:
#   sudo bash /srv/aimstrat/site/server/restore.sh                 (lists the backups)
#   sudo bash /srv/aimstrat/site/server/restore.sh aimstrat-2027-01-14.tar.gz
# The app is stopped while it runs (a minute at most). The database it replaces is kept next to it
# (pglite.before-restore-<time>), so a restore can itself be undone; delete that folder once happy.
set -euo pipefail
DATA=${AIMSTRAT_DATA:-/srv/aimstrat/data}
BK="$DATA/backups"
if [ -z "${1:-}" ]; then echo "Backups in $BK (newest first):"; ls -1t "$BK" 2>/dev/null | grep '\.tar\.gz$' || echo "  none yet"; exit 0; fi
FILE="$1"; [ -f "$FILE" ] || FILE="$BK/$1"
[ -f "$FILE" ] || { echo "No backup called $1 (run this script with no argument to list them)."; exit 1; }
LIST=$(tar -tzf "$FILE" 2>/dev/null) || LIST=""
grep -q 'PG_VERSION$' <<<"$LIST" || { echo "$FILE doesn't look like an AimStrat database backup."; exit 1; }

NEW="$DATA/pglite.restoring"; OLD="$DATA/pglite.before-restore-$(date +%Y%m%d-%H%M%S)"
rm -rf "$NEW"; mkdir -p "$NEW"; tar -xzf "$FILE" -C "$NEW" 2>/dev/null
SERVICE=${AIMSTRAT_SERVICE:-aimstrat-web}
if command -v systemctl >/dev/null && systemctl list-unit-files "$SERVICE.service" >/dev/null 2>&1; then
  systemctl stop "$SERVICE"; trap 'systemctl start "$SERVICE"' EXIT
fi
[ -d "$DATA/pglite" ] && mv "$DATA/pglite" "$OLD"
mv "$NEW" "$DATA/pglite"
id aimstrat >/dev/null 2>&1 && chown -R aimstrat:aimstrat "$DATA/pglite"
echo "Restored $(basename "$FILE")."
[ -d "$OLD" ] && echo "The database it replaced is in $OLD: delete it once the site looks right."
