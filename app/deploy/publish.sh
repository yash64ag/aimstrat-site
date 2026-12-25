#!/usr/bin/env bash
# Builds the app and copies the ready-to-run result into a clone of the public deploy repository
# (yash64ag/aimstrat-site), ready to commit and push. The server publishes it within 2 minutes.
#   deploy/publish.sh ../aimstrat-site
# Only the built app goes there (no source, no secrets, nothing from the engine).
set -euo pipefail
OUT=${1:?usage: deploy/publish.sh <path to the aimstrat-site clone>}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first, so the published version has a source commit."; exit 1; }
rm -rf .next
NEXT_TELEMETRY_DISABLED=1 npx next build
rm -rf "$OUT/app" "$OUT/server"
cp -r .next/standalone "$OUT/app"
mkdir -p "$OUT/app/.next" && cp -r .next/static "$OUT/app/.next/static"
[ -d public ] && cp -r public "$OUT/app/public"
# Next.js copies the build machine's environment files and local data into standalone output: never publish those.
rm -rf "$OUT/app/.env"* "$OUT/app/.data"
cp -r deploy/server "$OUT/server"
mv "$OUT/server/README.md" "$OUT/README.md"
printf '%s\n' "$(git rev-parse HEAD)" > "$OUT/SOURCE_COMMIT"
printf '%s\n' "$(git rev-parse HEAD)" > "$OUT/app/BUILD_COMMIT"   # read by /api/health
# The uptime check runs on GitHub from the public repository (free there); its source lives here.
mkdir -p "$OUT/.github/workflows" && cp deploy/site/.github/workflows/*.yml "$OUT/.github/workflows/"
echo "Built from $(git rev-parse --short HEAD). Now commit and push $OUT."
