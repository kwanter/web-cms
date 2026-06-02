#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# cpanel-package.sh — Package Web CMS for cPanel upload
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
BUILD_DIR="$PROJECT_DIR/cpanel-package"
VERSION=${1:-$(git -C "$PROJECT_DIR" describe --tags --always 2>/dev/null || echo "dev")}

echo "==> Packaging web-cms $VERSION for cPanel..."
echo "==> Build dir: $BUILD_DIR"

# Clean
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

# ── Backend ──────────────────────────────────────────────────────
echo "==> Copying backend..."
mkdir -p "$BUILD_DIR/backend"

rsync -a \
  --exclude='.env' \
  --exclude='.env.example' \
  --exclude='.env.*' \
  --exclude='.git/' \
  --exclude='.gitignore' \
  --exclude='.gitattributes' \
  --exclude='.editorconfig' \
  --exclude='phpunit.xml' \
  --exclude='.phpunit.cache/' \
  --exclude='phpstan*' \
  --exclude='storage/logs/*.log' \
  --exclude='storage/framework/cache/data/*' \
  --exclude='storage/framework/testing/' \
  --exclude='storage/app/updates/' \
  --exclude='storage/app/backups/' \
  --exclude='storage/app/testing/' \
  --exclude='storage/app/public/*' \
  --exclude='storage/app/private/*' \
  --exclude='node_modules/' \
  --exclude='tests/' \
  --exclude='testsprite_tests/' \
  --exclude='check_schema.php' \
  --exclude='vite.config.js' \
  --exclude='bun.lock' \
  --exclude='web-cms' \
  --exclude='.DS_Store' \
  --exclude='.phpunit.result.cache' \
  --exclude='1' \
  --exclude='.atlas/' \
  --exclude='.remember/' \
  --exclude='composer.json' \
  --exclude='composer.lock' \
  --exclude='README.md' \
  --exclude='README.md' \
  --exclude='package.json' \
  "$PROJECT_DIR/backend/" "$BUILD_DIR/backend/"

# Keep these dirs even if empty
mkdir -p "$BUILD_DIR/backend/storage/app/public"
mkdir -p "$BUILD_DIR/backend/storage/logs"
mkdir -p "$BUILD_DIR/backend/bootstrap/cache"

# ── Frontend ─────────────────────────────────────────────────────
echo "==> Copying frontend standalone..."
mkdir -p "$BUILD_DIR/frontend"

# Check if build exists
if [ ! -f "$PROJECT_DIR/frontend/.next/standalone/server.js" ]; then
  echo "ERROR: Frontend build not found. Run 'bun run build' in frontend/ first."
  exit 1
fi

# rsync everything except heavy dev-only dirs
rsync -a \
  --exclude='.git/' \
  --exclude='.gitignore' \
  --exclude='.editorconfig' \
  --exclude='.env*' \
  --exclude='node_modules/' \
  --exclude='.next/cache/' \
  --exclude='src/' \
  --exclude='app/' \
  --exclude='components/' \
  --exclude='lib/' \
  --exclude='contexts/' \
  --exclude='hooks/' \
  --exclude='types/' \
  --exclude='tests/' \
  --exclude='*.test.*' \
  --exclude='*.spec.*' \
  --exclude='tsconfig.json' \
  --exclude='next.config.*' \
  --exclude='tailwind.config.*' \
  --exclude='postcss.config.*' \
  --exclude='.eslintrc*' \
  --exclude='vitest.config.*' \
  --exclude='.nvmrc' \
  --exclude='bun.lockb' \
  "$PROJECT_DIR/frontend/" "$BUILD_DIR/frontend/"

# Copy standalone + static assets (flatten: server.js must be at frontend root)
cp -R "$PROJECT_DIR/frontend/.next/standalone/"* "$BUILD_DIR/frontend/"
cp -R "$PROJECT_DIR/frontend/.next/static" "$BUILD_DIR/frontend/.next/"

# Copy public assets (favicon, robots, etc)
mkdir -p "$BUILD_DIR/frontend/public"
cp -R "$PROJECT_DIR/frontend/public/"* "$BUILD_DIR/frontend/public/"

# ── cPanel helper files ─────────────────────────────────────────
mkdir -p "$BUILD_DIR/ops/scripts" "$BUILD_DIR/ops/bootstrap"
cp "$PROJECT_DIR/ops/scripts/cpanel-deploy.sh" "$BUILD_DIR/ops/scripts/cpanel-deploy.sh"
cp "$PROJECT_DIR/ops/bootstrap/migrate.php" "$BUILD_DIR/ops/bootstrap/migrate.php"
cp "$PROJECT_DIR/ops/cpanel.env.template" "$BUILD_DIR/ops/cpanel.env.template"

# ── Manifest ─────────────────────────────────────────────────────
cat > "$BUILD_DIR/manifest.json" <<EOF
{
  "name": "web-cms",
  "version": "$VERSION",
  "released_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "github_repo": "kwanter/web-cms",
  "files": {
    "backend": "backend/",
    "frontend": "frontend/"
  },
  "upload_to": {
    "backend": "/home/CPANEL_USER/web-cms/backend/",
    "frontend": "/home/CPANEL_USER/web-cms/frontend/"
  },
  "helpers": {
    "terminal_deploy": "ops/scripts/cpanel-deploy.sh",
    "browser_bootstrap": "ops/bootstrap/migrate.php",
    "env_template": "ops/cpanel.env.template"
  }
}
EOF

# ── Tarball ──────────────────────────────────────────────────────
PACKAGE_NAME="web-cms-${VERSION}.tar.gz"
echo "==> Creating $PACKAGE_NAME..."
cd "$BUILD_DIR/.."
tar -czf "$PACKAGE_NAME" \
  --exclude='.DS_Store' \
  --exclude='*.log' \
  "cpanel-package/"

# SHA256
sha256sum "$PACKAGE_NAME" > "${PACKAGE_NAME}.sha256"

echo ""
echo "==> Done! Output:"
echo "   Archive: $PROJECT_DIR/$PACKAGE_NAME"
echo "   SHA256:  $PROJECT_DIR/${PACKAGE_NAME}.sha256"
echo ""
echo "==> Extract locally to test:"
echo "   mkdir cpanel-package && tar -xzf $PACKAGE_NAME -C cpanel-package"
echo ""
echo "==> Upload checklist:"
echo "   1. Upload $PACKAGE_NAME to cPanel File Manager"
echo "   2. Extract to /home/CPANEL_USER/web-cms/"
echo "   3. Create /home/CPANEL_USER/web-cms/backend/.env from ops/cpanel.env.template"
echo "   4. Fill in DB credentials + secrets in .env"
echo "   5. Run: php artisan migrate --force && php artisan db:seed --force"
echo "   6. Run: php artisan config:cache && php artisan route:cache && php artisan view:cache"
echo "   7. Upload frontend standalone to Node.js app dir"
echo "   8. Restart Node.js App from cPanel UI"
echo "   9. Test: curl https://api.pn-tanahgrogot.go.id/api/v1/health"
