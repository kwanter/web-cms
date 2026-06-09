#!/usr/bin/env bash
# preflight.sh — nuke stale Laravel cache files before testing/packaging
# Prevents config.php built from local .env leaking into phpunit (SQLite) or package.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "$SCRIPT_DIR/../../backend" && pwd)"
CACHE_DIR="$BACKEND_DIR/bootstrap/cache"

echo "[preflight] Nuking stale Laravel cache files..."

# Remove cached PHP files but preserve .gitignore
find "$CACHE_DIR" -maxdepth 1 -name '*.php' ! -name '.gitignore' -delete 2>/dev/null || true

# Clear file-based caches via artisan. Do NOT use optimize:clear — it runs
# cache:clear which hits the database cache store and fails when DB is down.
# These four only touch the filesystem.
cd "$BACKEND_DIR"
php artisan config:clear 2>/dev/null || true
php artisan route:clear 2>/dev/null || true
php artisan view:clear 2>/dev/null || true
php artisan event:clear 2>/dev/null || true

echo "[preflight] Done. Cache files removed."
ls -la "$CACHE_DIR/"
