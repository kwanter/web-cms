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
PHP="${CPANEL_PHP_BIN:-php}"
RUN_SEED_ON_DEPLOY="${RUN_SEED_ON_DEPLOY:-false}"
FIRST_INSTALL="${FIRST_INSTALL:-false}"

echo "==> Web CMS Deploy"
echo "==> Backend: $BACKEND"
echo "==> PHP: $PHP"
echo ""

# Sequence mirrors ops/DEPLOYMENT.md "Backend deploy sequence".

# 1. Composer (optional — skip when vendor/ was uploaded prebuilt)
if command -v composer >/dev/null 2>&1; then
    echo "[1/15] composer install --no-dev..."
    (cd "$BACKEND" && composer install --no-dev --prefer-dist --optimize-autoloader)
    echo "[2/15] composer audit..."
    (cd "$BACKEND" && composer audit --no-interaction)
else
    echo "[1-2/15] composer not found; assuming prebuilt vendor/ was uploaded."
fi

# 3. App key ────────────────────────────────────────────────
# AUD-34: preserve the existing key on updates. Generating a new key invalidates
# sessions and encrypted payloads, so it is allowed only for an explicit first
# install after the operator has created the environment file.
if [ ! -f "$BACKEND/.env" ]; then
    echo "ERROR: $BACKEND/.env is missing. Restore the production environment file before deploying." >&2
    exit 1
fi

if ! grep -qE '^APP_KEY=.+$' "$BACKEND/.env" 2>/dev/null; then
    if [[ "$FIRST_INSTALL" == "true" ]]; then
        echo "[3/15] Generate app key for explicit first install..."
        $PHP "$BACKEND/artisan" key:generate --force
    else
        echo "ERROR: APP_KEY is missing. Set the existing production key or rerun with FIRST_INSTALL=true for a new installation." >&2
        exit 1
    fi
else
    echo "[3/15] App key present; keeping existing key."
fi

# 4. Down ─────────────────────────────────────────────────
echo "[4/15] Put app maintenance..."
$PHP "$BACKEND/artisan" down
# Ensure the app comes back online if any subsequent step fails.
trap '$PHP "$BACKEND/artisan" up' EXIT

# 5. Migrate ────────────────────────────────────────────────
echo "[5/15] Run migrations..."
$PHP "$BACKEND/artisan" migrate --force

# 6. Seed (opt-in) ─────────────────────────────────────────
# Off by default for routine deploys. Set RUN_SEED_ON_DEPLOY=true for a
# first install or an intentional reseed. Seeders are NOT idempotent and
# may duplicate bootstrap data or reset configured values.
if [[ "$RUN_SEED_ON_DEPLOY" == "true" ]]; then
  echo "[6/15] Seed database (RUN_SEED_ON_DEPLOY=true)..."
  echo "    WARNING: db:seed will run. This can duplicate or reset data."
  $PHP "$BACKEND/artisan" db:seed --force
else
  echo "[6/15] Seed database: SKIPPED (RUN_SEED_ON_DEPLOY != true)."
  echo "    First install? Run: RUN_SEED_ON_DEPLOY=true bash deploy.sh"
fi

# 7. Clear caches ──────────────────────────────────────────
echo "[7/15] optimize:clear..."
$PHP "$BACKEND/artisan" optimize:clear

# 8-12. Rebuild caches ─────────────────────────────────────
echo "[8/15] Cache config..."
$PHP "$BACKEND/artisan" config:cache

echo "[9/15] Cache routes..."
$PHP "$BACKEND/artisan" route:cache

echo "[10/15] Cache views..."
$PHP "$BACKEND/artisan" view:cache

echo "[11/15] Cache events..."
$PHP "$BACKEND/artisan" event:cache

echo "[12/15] optimize..."
$PHP "$BACKEND/artisan" optimize

# 13. Queue restart ────────────────────────────────────────
echo "[13/15] queue:restart..."
$PHP "$BACKEND/artisan" queue:restart

# 14. Bring app online ────────────────────────────────────
echo "[14/15] Bring app online..."
$PHP "$BACKEND/artisan" up
trap - EXIT  # disarm — app is already up

# 15. Permissions + deploy marker ─────────────────────────
echo "[15/15] Fix permissions..."
chmod -R 775 "$BACKEND/storage" "$BACKEND/bootstrap/cache"
chmod 600 "$BACKEND/.env"

DEPLOY_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date +"%Y-%m-%dT%H:%M:%SZ")
DEPLOY_SHA=$(cd "$BACKEND/../" && git rev-parse --short HEAD 2>/dev/null || echo "unknown")
DEPLOY_VERSION=$(cat "$BACKEND/../VERSION" 2>/dev/null || echo "0.0.0")
cat > "$BACKEND/storage/app/last_deploy.json" <<ENDJSON
{"at":"$DEPLOY_AT","sha":"$DEPLOY_SHA","version":"$DEPLOY_VERSION","by":"cpanel-deploy"}
ENDJSON
echo "    last_deploy.json written."

echo ""
echo "==> Deploy complete. Restart Node.js App cPanel UI."
