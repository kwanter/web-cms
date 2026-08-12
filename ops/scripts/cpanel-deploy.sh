#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# deploy.sh Run cPanel Terminal after uploading files
# Usage: CPANEL_USER=youruser bash deploy.sh
#        — or —
#        bash deploy.sh youruser
#
# CPANEL_USER may be supplied via env or the first positional arg. The
# script aborts if it is missing or still the literal placeholder, so an
# operator who forgets to substitute gets a clean failure rather than a
# deploy against the wrong home directory.
#
# Seeding is OFF by default. Routine production deploys must not re-run
# seeders — seeders can duplicate bootstrap data, reset configured values,
# or bypass Laravel's production confirmation prompt. To run seeders on a
# first install (or when you intentionally want to reseed), export
# RUN_SEED_ON_DEPLOY=true before invoking this script.
# ──────────────────────────────────────────────────────────────
set -euo pipefail

# Positional arg wins over env; reject placeholder/empty.
CPANEL_USER="${1:-${CPANEL_USER:-}}"
if [[ -z "${CPANEL_USER}" || "${CPANEL_USER}" == "CPANEL_USER" ]]; then
  echo "ERROR: CPANEL_USER is not set." >&2
  echo "       Pass it as an env var (CPANEL_USER=you bash deploy.sh)" >&2
  echo "       or as the first positional arg (bash deploy.sh you)." >&2
  exit 1
fi

BACKEND="/home/${CPANEL_USER}/web-cms/backend"
FRONTEND="/home/${CPANEL_USER}/web-cms/frontend"
PHP="${CPANEL_PHP_BIN:-php}"
RUN_SEED_ON_DEPLOY="${RUN_SEED_ON_DEPLOY:-false}"

echo "==> Web CMS Deploy"
echo "==> Backend: $BACKEND"
echo "==> PHP: $PHP"
echo ""

# 1. App key ────────────────────────────────────────────────
# AUD-34: only generate when APP_KEY is missing — regenerating on every
# deploy invalidates all sessions and encrypted payloads.
if ! grep -qE '^APP_KEY=.+$' "$BACKEND/.env" 2>/dev/null; then
    echo "[1/8] Generate app key (missing)..."
    $PHP "$BACKEND/artisan" key:generate --force
else
    echo "[1/8] App key present; keeping existing key."
fi

# 2. Down ─────────────────────────────────────────────────
echo "[2/8] Put app maintenance..."
$PHP "$BACKEND/artisan" down
# Ensure the app comes back online if any subsequent step fails.
trap '$PHP "$BACKEND/artisan" up' EXIT

# 3. Migrate ────────────────────────────────────────────────
echo "[3/8] Run migrations..."
$PHP "$BACKEND/artisan" migrate --force

# 4. Seed (opt-in) ─────────────────────────────────────────
# Off by default for routine deploys. Set RUN_SEED_ON_DEPLOY=true for a
# first install or an intentional reseed. Seeders are NOT idempotent and
# may duplicate bootstrap data or reset configured values.
if [[ "$RUN_SEED_ON_DEPLOY" == "true" ]]; then
  echo "[4/8] Seed database (RUN_SEED_ON_DEPLOY=true)..."
  echo "    WARNING: db:seed will run. This can duplicate or reset data."
  $PHP "$BACKEND/artisan" db:seed --force
else
  echo "[4/8] Seed database: SKIPPED (RUN_SEED_ON_DEPLOY != true)."
  echo "    First install? Run: RUN_SEED_ON_DEPLOY=true bash deploy.sh"
fi

# 5. Config ────────────────────────────────────────────────
echo "[5/8] Cache config..."
$PHP "$BACKEND/artisan" config:cache

# 6. Routes ────────────────────────────────────────────────
echo "[6/8] Cache routes..."
$PHP "$BACKEND/artisan" route:cache

# 7. Views ─────────────────────────────────────────────────
echo "[7/8] Cache views..."
$PHP "$BACKEND/artisan" view:cache

# 8. Storage ──────────────────────────────────────────────
# NOTE: storage:link is intentionally NOT run. The cPanel design uses
# PUBLIC_DISK_ROOT to serve media from a real directory inside the
# document root. Symlinks are unsupported on the target host and would
# point at the wrong place on hosts that allow them.
echo "[8/8] Storage (PUBLIC_DISK_ROOT — no symlink needed)"

# 9. Bring app online ────────────────────────────────────
echo "[9] Bring app online..."
$PHP "$BACKEND/artisan" up
trap - EXIT  # disarm — app is already up

# 10. Write deploy marker ────────────────────────────────
echo "[10] Writing deploy marker..."
DEPLOY_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
DEPLOY_SHA=$(cd "$BACKEND/../" && git rev-parse --short HEAD 2>/dev/null || echo "unknown")
DEPLOY_VERSION=$(cat "$BACKEND/../VERSION" 2>/dev/null || echo "0.0.0")
cat > "$BACKEND/storage/app/last_deploy.json" <<ENDJSON
{"at":"$DEPLOY_AT","sha":"$DEPLOY_SHA","version":"$DEPLOY_VERSION","by":"cpanel-deploy"}
ENDJSON
echo "    last_deploy.json written."

echo ""
echo "==> Deploy complete. Restart Node.js App cPanel UI."
