#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# deploy.sh Run cPanel Terminal after uploading files
# Usage: bash deploy.sh
# ──────────────────────────────────────────────────────────────
set -euo pipefail

BACKEND="/home/CPANEL_USER/web-cms/backend"
FRONTEND="/home/CPANEL_USER/web-cms/frontend"
PHP="${CPANEL_PHP_BIN:-php}"

echo "==> Web CMS Deploy"
echo "==> Backend: $BACKEND"
echo "==> PHP: $PHP"
echo ""

# 1. App key ────────────────────────────────────────────────
echo "[1/9] Generate app key..."
$PHP "$BACKEND/artisan" key:generate --force

# 2. Down ─────────────────────────────────────────────────
echo "[2/9] Put app maintenance..."
$PHP "$BACKEND/artisan" down

# 3. Migrate ────────────────────────────────────────────────
echo "[3/9] Run migrations..."
$PHP "$BACKEND/artisan" migrate --force

# 4. Seed ──────────────────────────────────────────────────
echo "[4/9] Seed database..."
$PHP "$BACKEND/artisan" db:seed --force

# 5. Config ────────────────────────────────────────────────
echo "[5/9] Cache config..."
$PHP "$BACKEND/artisan" config:cache

# 6. Routes ────────────────────────────────────────────────
echo "[6/9] Cache routes..."
$PHP "$BACKEND/artisan" route:cache

# 7. Views ─────────────────────────────────────────────────
echo "[7/9] Cache views..."
$PHP "$BACKEND/artisan" view:cache

# 8. Storage ──────────────────────────────────────────────
# NOTE: storage:link is intentionally NOT run. The cPanel design uses
# PUBLIC_DISK_ROOT to serve media from a real directory inside the
# document root. Symlinks are unsupported on the target host and would
# point at the wrong place on hosts that allow them.
echo "[8/9] Storage (PUBLIC_DISK_ROOT — no symlink needed)"

# 9. Bring app online ────────────────────────────────────
echo "[9/9] Bring app online..."
$PHP "$BACKEND/artisan" up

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
