#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# deploy.sh — Run on cPanel Terminal after uploading files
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

# ── 1. App key ────────────────────────────────────────────────
echo "[1/9] Generate app key..."
$PHP "$BACKEND/artisan" key:generate --force

# ── 2. Down ─────────────────────────────────────────────────
echo "[2/9] Put app in maintenance..."
$PHP "$BACKEND/artisan" down

# ── 3. Migrate ────────────────────────────────────────────────
echo "[3/9] Run migrations..."
$PHP "$BACKEND/artisan" migrate --force

# ── 4. Seed ──────────────────────────────────────────────────
echo "[4/9] Seed database..."
$PHP "$BACKEND/artisan" db:seed --force

# ── 5. Config ────────────────────────────────────────────────
echo "[5/9] Cache config..."
$PHP "$BACKEND/artisan" config:cache

# ── 6. Routes ────────────────────────────────────────────────
echo "[6/9] Cache routes..."
$PHP "$BACKEND/artisan" route:cache

# ── 7. Views ─────────────────────────────────────────────────
echo "[7/9] Cache views..."
$PHP "$BACKEND/artisan" view:cache

# ── 8. Storage ──────────────────────────────────────────────
echo "[8/9] Link storage..."
$PHP "$BACKEND/artisan" storage:link || true

# ── 9. Up ────────────────────────────────────────────────────
echo "[9/9] Bring app online..."
$PHP "$BACKEND/artisan" up

echo ""
echo "==> Deploy complete. Restart Node.js App from cPanel UI."
