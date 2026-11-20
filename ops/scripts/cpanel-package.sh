#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────
# cpanel-package.sh — Package Web CMS for cPanel upload
#
# Usage:
#   bash ops/scripts/cpanel-package.sh [VERSION] [--layout split-domain|public-html]
#
# VERSION defaults to latest git tag or short sha.
#
# Layouts:
#   split-domain  Default. Backend outside public_html, frontend Node.js App.
#                 Requires Terminal/SSH OR subdomain docroot support in cPanel.
#   public-html   Everything under public_html. .htaccess protects src/.
#                 Ships public-html-index.php as index.php.
#                 No Terminal/SSH needed — for hosts that force all files
#                 under public_html/ and offer no subdomain docroots.
#
# Output (at repo root):
#   web-cms-${VERSION}.tar.gz
#   web-cms-${VERSION}.tar.gz.sha256
#   web-cms-${VERSION}.zip
#   web-cms-${VERSION}.zip.sha256
#
# The tarball extracts to backend/, frontend/, ops/, manifest.json
# at the current directory — compatible with both cPanel File Manager
# manual upload and the in-app updater.
# ──────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
BUILD_DIR="$PROJECT_DIR/.cpanel-package-build"
VERSION=${1:-$(git -C "$PROJECT_DIR" describe --tags --always 2>/dev/null || echo "dev")}
LAYOUT="split-domain"

# Parse optional --layout flag
for arg in "$@"; do
  case "$arg" in
    --layout) ;; # handled below
    --layout=*) LAYOUT="${arg#*=}" ;;
    split-domain) LAYOUT="split-domain" ;;
    public-html) LAYOUT="public-html" ;;
  esac
done
# Handle --layout <value> (space-separated)
for i in $(seq 1 $#); do
  if [ "${!i}" = "--layout" ] && [ $((i+1)) -le $# ]; then
    next=$((i+1))
    LAYOUT="${!next}"
  fi
done

if [ "$LAYOUT" != "split-domain" ] && [ "$LAYOUT" != "public-html" ]; then
  echo "ERROR: Unsupported layout '$LAYOUT'. Use split-domain or public-html." >&2
  exit 1
fi

# Cross-check explicit CLI version against the committed VERSION file
# (single source of truth for the updater). Mismatch = stale package,
# fail closed. CI passes after writing VERSION itself; local builds with
# a stale file fail here instead of shipping the wrong version.
if [ $# -ge 1 ] && [[ "${1}" != -* ]] && [ -f "$PROJECT_DIR/VERSION" ]; then
  COMMITTED="$(tr -d '[:space:]' < "$PROJECT_DIR/VERSION")"
  if [ -n "$COMMITTED" ] && [ "$COMMITTED" != "$VERSION" ]; then
    echo "ERROR: CLI version '$VERSION' does not match committed VERSION file '$COMMITTED'." >&2
    echo "Update the VERSION file or pass the matching version argument." >&2
    exit 1
  fi
fi

# Verify the compiled browser artifact against the receipt recorded by the
# release build against independently selected target origins. The expected
# values MUST be passed by the caller; deriving them from the receipt would
# certify a wrong-target artifact against its own untrusted metadata.
RECEIPT="$PROJECT_DIR/frontend/.next/browser-artifact.json"
if [ ! -f "$RECEIPT" ]; then
  echo "ERROR: browser artifact receipt missing at frontend/.next/browser-artifact.json." >&2
  echo "The release build must run check-browser-artifact.mjs --record before packaging." >&2
  exit 1
fi
node "$PROJECT_DIR/frontend/scripts/check-browser-artifact.mjs" "$PROJECT_DIR/frontend"

echo "==> Packaging web-cms $VERSION for cPanel..."
echo "==> Layout: $LAYOUT"
echo "==> Build dir: $BUILD_DIR"

# Preflight: nuke stale Laravel cache so we never ship config.php built from a
# local/dev .env (would leak local DB creds into the package).
echo "==> Running preflight (clearing stale Laravel cache)..."
bash "$SCRIPT_DIR/preflight.sh"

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
  --exclude='/phpstan*' \
  --exclude='storage/logs/' \
  --exclude='storage/logs/*.log' \
  --exclude='storage/framework/cache/data/*' \
  --exclude='storage/framework/sessions/' \
  --exclude='storage/framework/views/' \
  --exclude='storage/framework/testing/' \
  --exclude='bootstrap/cache/*.php' \
  --exclude='storage/app/updates/' \
  --exclude='storage/app/backups/' \
  --exclude='storage/app/testing/' \
  --exclude='storage/app/temp/' \
  --exclude='public/storage' \
  --exclude='public/hot*' \
  --exclude='storage/app/public/' \
  --exclude='storage/app/public/*' \
  --exclude='storage/app/private/' \
  --exclude='storage/app/private/*' \
  --exclude='node_modules/' \
  --exclude='tests/' \
  --exclude='check_schema.php' \
  --exclude='database/*.sqlite*' \
  --exclude='vite.config.js' \
  --exclude='bun.lock' \
  --exclude='/web-cms' \
  --exclude='.DS_Store' \
  --exclude='.phpunit.result.cache' \
  --exclude='1' \
  --exclude='.atlas/' \
  --exclude='.remember/' \
  --exclude='graphify-out/' \
  --exclude='README.md' \
  --exclude='package.json' \
  "$PROJECT_DIR/backend/" "$BUILD_DIR/backend/"
# NOTE: composer.json and composer.lock are intentionally NOT excluded —
# shipping them enables on-server `composer install` if vendor/ is ever
# incomplete (e.g. PHP extension mismatch forces a rebuild). Tiny files.
# backend/recovery/ (bootstrap runner source) ships via the wholesale copy
# above and lands in the package inventory scan — keep it unexcluded.

# Keep these dirs even if empty
mkdir -p "$BUILD_DIR/backend/storage/app/public"
mkdir -p "$BUILD_DIR/backend/storage/logs"
mkdir -p "$BUILD_DIR/backend/bootstrap/cache"
mkdir -p "$BUILD_DIR/backend/storage/framework/"{sessions,cache/data,views}

# ── Frontend ─────────────────────────────────────────────────────
echo "==> Copying frontend standalone..."
mkdir -p "$BUILD_DIR/frontend"

# Check if build exists
if [ ! -f "$PROJECT_DIR/frontend/.next/standalone/server.js" ]; then
  echo "ERROR: Frontend build not found. Run 'bun run build' in frontend/ first."
  exit 1
fi

# rsync everything except heavy dev-only dirs. Directory excludes are
# ANCHORED with a leading slash: an unanchored 'app/' also strips nested
# build output such as .next/server/app/ (the App Router server tree), which
# makes every route 500 at runtime, and unanchored components/lib/hooks/...
# strip same-named dirs inside node_modules.
rsync -a \
  --exclude='.git/' \
  --exclude='.gitignore' \
  --exclude='.editorconfig' \
  --exclude='.env*' \
  --exclude='node_modules/' \
  --exclude='/.next/' \
  --exclude='coverage/' \
  --exclude='.atlas/' \
  --exclude='.remember/' \
  --exclude='.DS_Store' \
  --exclude='tsconfig.tsbuildinfo' \
  --exclude='/src/' \
  --exclude='/app/' \
  --exclude='/components/' \
  --exclude='/lib/' \
  --exclude='/contexts/' \
  --exclude='/hooks/' \
  --exclude='/types/' \
  --exclude='/tests/' \
  --exclude='*.test.*' \
  --exclude='*.spec.*' \
  --exclude='tsconfig.json' \
  --exclude='next.config.*' \
  --exclude='tailwind.config.*' \
  --exclude='postcss.config.*' \
  --exclude='.eslintrc*' \
  --exclude='vitest.config.*' \
  --exclude='.nvmrc' \
  "$PROJECT_DIR/frontend/" "$BUILD_DIR/frontend/"
# bun.lock (current text format) is intentionally shipped — it's the
# runtime lockfile. The old bun.lockb binary format is no longer produced.

# Copy standalone (flatten: server.js must be at frontend root). The source
# path ends in /. so the hidden .next/ dir is included — 'standalone/*' did
# not match dotfiles, which shipped a package whose .next/ came from the
# FULL build output instead of the pruned standalone tree, missing
# .next/server/app/ entirely and 500-ing every route on the server.
cp -R "$PROJECT_DIR/frontend/.next/standalone/." "$BUILD_DIR/frontend/"

# Next standalone may copy build-time env files from the workspace. Runtime
# secrets must be supplied by the cPanel environment, never shipped in an
# archive; remove every dotenv variant before creating the artifact.
find "$BUILD_DIR/frontend" -maxdepth 1 -type f -name '.env*' -delete

# Turbopack standalone traces the whole project (src/, scripts/, configs,
# docs). Remove everything the runtime doesn't need — server.js only uses
# .next/static, .next/server chunks, public/, and node_modules/.
rm -rf "$BUILD_DIR/frontend/src" \
       "$BUILD_DIR/frontend/scripts" \
       "$BUILD_DIR/frontend/graphify-out" \
       "$BUILD_DIR/frontend/coverage" \
       "$BUILD_DIR/frontend/.atlas" \
       "$BUILD_DIR/frontend/.remember"
find "$BUILD_DIR/frontend" -maxdepth 1 -name '*.md' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'tsconfig*' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'next.config.*' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'eslint.config.*' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'vitest.config.*' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'tailwind.config.*' -delete
find "$BUILD_DIR/frontend" -maxdepth 1 -name 'postcss.config.*' -delete
mkdir -p "$BUILD_DIR/frontend/.next"
cp -R "$PROJECT_DIR/frontend/.next/static" "$BUILD_DIR/frontend/.next/"
cp "$PROJECT_DIR/frontend/.next/browser-artifact.json" "$BUILD_DIR/frontend/.next/"
node "$PROJECT_DIR/frontend/scripts/check-browser-artifact.mjs" "$BUILD_DIR/frontend"

# Copy public assets (favicon, robots, etc)
mkdir -p "$BUILD_DIR/frontend/public"
cp -R "$PROJECT_DIR/frontend/public/"* "$BUILD_DIR/frontend/public/"

# ── cPanel helper files ─────────────────────────────────────────
mkdir -p "$BUILD_DIR/ops/scripts" "$BUILD_DIR/ops/bootstrap"
cp "$PROJECT_DIR/ops/scripts/cpanel-deploy.sh" "$BUILD_DIR/ops/scripts/cpanel-deploy.sh"
cp "$PROJECT_DIR/ops/bootstrap/migrate.php" "$BUILD_DIR/ops/bootstrap/migrate.php"
cp "$PROJECT_DIR/ops/cpanel.env.template" "$BUILD_DIR/ops/cpanel.env.template"

# ── public_html layout helpers ────────────────────────────────────
if [ "$LAYOUT" = "public-html" ]; then
  echo "==> Adding public_html layout files..."
  # index.php at package root (replaces backend/public/index.php)
  cp "$PROJECT_DIR/ops/bootstrap/public-html-index.php" "$BUILD_DIR/index.php"
  # Root .htaccess blocking src/ and composer files
  cp "$PROJECT_DIR/ops/bootstrap/public-html-htaccess.txt" "$BUILD_DIR/.htaccess"
  # Defense-in-depth .htaccess inside src/
  cp "$PROJECT_DIR/ops/bootstrap/src-htaccess.txt" "$BUILD_DIR/backend/.htaccess"
fi

# Public-disk hardening for both layouts: the media directory must stay
# readable while refusing handlers and directory listing. A blanket deny here
# would 403 every /storage/... image and PDF.
if [ "$LAYOUT" = "public-html" ]; then
  mkdir -p "$BUILD_DIR/storage"
  cp "$PROJECT_DIR/ops/bootstrap/storage-htaccess.txt" "$BUILD_DIR/storage/.htaccess"
  [[ -s "$BUILD_DIR/storage/.htaccess" ]] || {
    echo "ERROR: storage hardening rule missing from package" >&2
    exit 1
  }
else
  mkdir -p "$BUILD_DIR/backend/public/storage"
  cp "$PROJECT_DIR/ops/bootstrap/storage-htaccess.txt" "$BUILD_DIR/backend/public/storage/.htaccess"
  [[ -s "$BUILD_DIR/backend/public/storage/.htaccess" ]] || {
    echo "ERROR: storage hardening rule missing from package" >&2
    exit 1
  }
fi

# ── Manifest ─────────────────────────────────────────────────────
BACKEND_INVENTORY="$BUILD_DIR/backend-inventory.json"
php -r '
$root = rtrim($argv[1], "/");
$entries = [];
$blocked = ["storage", ".updater-v2-identity.json"];
foreach (scandir($root) ?: [] as $name) {
    if ($name === "." || $name === ".." || in_array($name, $blocked, true)) {
        continue;
    }
    $path = $root."/".$name;
    if (is_link($path)) {
        throw new RuntimeException("Backend package inventory may not contain symlinks: ".$path);
    }
    if ($name === "bootstrap" || $name === "public") {
        $blockedChild = $name === "bootstrap" ? "cache" : "storage";
        foreach (scandir($path) ?: [] as $child) {
            if ($child === "." || $child === ".." || $child === $blockedChild) {
                continue;
            }
            $childPath = $path."/".$child;
            if (is_link($childPath)) {
                throw new RuntimeException("Backend package inventory may not contain symlinks: ".$childPath);
            }
            $entries[] = $name."/".$child.(is_dir($childPath) ? "/" : "");
        }
        continue;
    }
    $entries[] = is_dir($path) ? $name."/" : $name;
}
sort($entries, SORT_STRING);
file_put_contents($argv[2], json_encode($entries, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT));
' "$BUILD_DIR/backend" "$BACKEND_INVENTORY"
BACKEND_CHECKSUM="$(php "$SCRIPT_DIR/backend-inventory-digest.php" "$BUILD_DIR/backend" "$BACKEND_INVENTORY")"
BACKEND_INVENTORY_JSON="$(php -r 'echo json_encode(json_decode(file_get_contents($argv[1]), true, flags: JSON_THROW_ON_ERROR), JSON_THROW_ON_ERROR);' "$BACKEND_INVENTORY")"
BACKEND_COMMIT="$(git -C "$PROJECT_DIR" rev-parse HEAD)"

cat > "$BUILD_DIR/manifest.json" <<EOF
{
  "name": "web-cms",
  "version": "$VERSION",
  "layout": "$LAYOUT",
  "released_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "min_php": "8.2",
  "min_node": "20",
  "requires_migration": true,
  "github_repo": "kwanter/web-cms",
  "backend": {
    "commit": "$BACKEND_COMMIT",
    "checksum": "$BACKEND_CHECKSUM",
    "source_version": "$VERSION",
    "inventory": $BACKEND_INVENTORY_JSON
  },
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

# ── VERSION file (single source of truth for the updater) ───────
cp "$PROJECT_DIR/VERSION" "$BUILD_DIR/VERSION"

# ── Tarball ──────────────────────────────────────────────────────
PACKAGE_NAME="web-cms-${VERSION}.tar.gz"
echo "==> Creating $PACKAGE_NAME..."
# Optional public_html files stay a separate argv list, not an interpolated
# string: keeping them in an array preserves the exact previous file list
# (the old unquoted $(...) expanded to zero args for split-domain).
PACKAGE_FILES=(backend/ frontend/ ops/ manifest.json VERSION)
if [ "$LAYOUT" = "public-html" ]; then
  PACKAGE_FILES+=(index.php .htaccess)
fi
cd "$BUILD_DIR"
# rm -f first: tar/zip overwrite in place, and `zip` UPDATES an existing
# archive (it does not remove entries whose source files are gone), so a
# repackage after a deleted/renamed file would silently ship stale entries.
# Always start from a clean target.
rm -f "$PROJECT_DIR/$PACKAGE_NAME"
tar -czf "$PROJECT_DIR/$PACKAGE_NAME" \
  --exclude='.DS_Store' \
  --exclude='*.log' \
  "${PACKAGE_FILES[@]}"

# SHA256 (single-line hash only, compatible with ArtifactVerifier)
shasum -a 256 "$PROJECT_DIR/$PACKAGE_NAME" | awk '{print $1}' > "$PROJECT_DIR/${PACKAGE_NAME}.sha256"

# ── ZIP (alternative for cPanel File Manager) ────────────────────
ZIP_NAME="web-cms-${VERSION}.zip"
echo "==> Creating $ZIP_NAME..."
cd "$BUILD_DIR"
rm -f "$PROJECT_DIR/$ZIP_NAME"
zip -qr "$PROJECT_DIR/$ZIP_NAME" \
  "${PACKAGE_FILES[@]}" \
  -x '*.DS_Store' -x '*.log'

shasum -a 256 "$PROJECT_DIR/$ZIP_NAME" | awk '{print $1}' > "$PROJECT_DIR/${ZIP_NAME}.sha256"

# Cleanup
rm -rf "$BUILD_DIR"

echo ""
echo "==> Done! Output:"
echo "   Archive: $PROJECT_DIR/$PACKAGE_NAME"
echo "   SHA256:  $PROJECT_DIR/${PACKAGE_NAME}.sha256"
echo "   ZIP:     $PROJECT_DIR/$ZIP_NAME"
echo "   SHA256:  $PROJECT_DIR/${ZIP_NAME}.sha256"
echo ""
echo "==> Extract locally to test:"
echo "   mkdir test-extract && tar -xzf $PROJECT_DIR/$PACKAGE_NAME -C test-extract"
echo ""
echo "==> Upload checklist (no SSH, no Terminal):"
if [ "$LAYOUT" = "public-html" ]; then
echo "   Layout: public_html-all-in (everything under public_html/)"
echo "   Use this layout ONLY on hosts that have NO Terminal/SSH AND force"
echo "   everything under public_html/. If you have Terminal access, prefer"
echo "   --layout split-domain instead (backend stays outside public_html/)."
echo "   1. Upload $PACKAGE_NAME to cPanel File Manager"
echo "   2. Extract directly into /home/CPANEL_USER/public_html/"
echo "   3. Create storage/ subdirs in public_html/: storage/posts, storage/pages, storage/gallery,"
echo "      storage/applications, storage/settings"
echo "   4. Create src/.env from ops/cpanel.env.template — fill DB creds, APP_KEY, API_SHARED_SECRET"
echo "   5. storage/.htaccess is packaged: directory listing and script handlers denied"
echo "   6. Edit ops/bootstrap/migrate.php — set a random token"
echo "   7. Upload migrate.php to /home/CPANEL_USER/public_html/migrate.php"
echo "   8. Open https://YOURDOMAIN/migrate.php with header X-Bootstrap-Token: YOUR_TOKEN ONCE"
echo "   9. DELETE migrate.php via File Manager after success"
echo "  10. Setup Node.js App: root=public_html/frontend, startup=server.js, NODE_ENV=production"
echo "  11. Add cron: * * * * * cd /home/CPANEL_USER/public_html/src && php artisan schedule:run"
echo "  12. Add cron (MANDATORY): * * * * * cd /home/CPANEL_USER/public_html/src && php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900"
echo "  13. Test: curl https://YOURDOMAIN/api/v1/health"
else
echo "   Layout: split-domain (backend outside public_html, frontend in subdomain)"
echo "   1. Upload $PACKAGE_NAME to cPanel File Manager"
echo "   2. Extract to /home/CPANEL_USER/web-cms/"
echo "   3. Create /home/CPANEL_USER/web-cms/backend/.env from ops/cpanel.env.template"
echo "   4. Fill in DB credentials + secrets in .env (incl. API_SHARED_SECRET)"
echo "   5. Edit ops/bootstrap/migrate.php — set a random token"
echo "   6. Upload the edited migrate.php to /home/CPANEL_USER/web-cms/backend/public/migrate.php"
echo "   7. Open https://api.pn-tanahgrogot.go.id/migrate.php with header X-Bootstrap-Token: YOUR_TOKEN ONCE"
echo "   8. DELETE migrate.php via File Manager after success"
echo "   9. Setup Node.js App: root=frontend, startup=server.js, NODE_ENV=production"
echo "  10. Add cron: * * * * * cd /home/CPANEL_USER/web-cms/backend && php artisan schedule:run"
echo "  11. Add cron (MANDATORY): * * * * * cd /home/CPANEL_USER/web-cms/backend && php artisan queue:work --queue=default,updates,imports --stop-when-empty --tries=3 --timeout=900"
echo "  12. Test: curl https://api.pn-tanahgrogot.go.id/api/v1/health"
fi
