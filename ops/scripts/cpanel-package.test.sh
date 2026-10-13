#!/usr/bin/env bash
# Regression test for cPanel package closure and secret-file exclusions.
#
# Prerequisites: Node.js on PATH and an archive produced by
# ops/scripts/cpanel-package.sh (the release build must have recorded
# frontend/.next/browser-artifact.json; the browser check derives the expected
# base from that packaged receipt, so no API env vars are needed here).
# Usage: bash ops/scripts/cpanel-package.test.sh [path/to/web-cms-<VERSION>.tar.gz]
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$PROJECT_DIR/VERSION")"
PACKAGE="${1:-$PROJECT_DIR/web-cms-${VERSION}.tar.gz}"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/web-cms-package-test.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

if [ ! -f "$PACKAGE" ]; then
  echo "Package not found: $PACKAGE" >&2
  exit 2
fi

tar -xzf "$PACKAGE" -C "$TMP_DIR"

# The packaged browser receipt is the verification target; a package without it
# was not produced by the release pipeline and must fail here, not later.
RECEIPT="$TMP_DIR/frontend/.next/browser-artifact.json"
if [ ! -f "$RECEIPT" ]; then
  echo "FAIL: package does not contain frontend/.next/browser-artifact.json" >&2
  exit 1
fi
NEXT_PUBLIC_BACKEND_API_BASE_URL="$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).base)" "$RECEIPT")"
export NEXT_PUBLIC_BACKEND_API_BASE_URL
node "$PROJECT_DIR/frontend/scripts/check-browser-artifact.mjs" "$TMP_DIR/frontend"

if find "$TMP_DIR" -type f \( -name '.env' -o -name '.env.*' \) -print -quit | grep -q .; then
  echo "FAIL: package contains a dotenv file" >&2
  exit 1
fi

# Graphify output is a gitignored, developer-local knowledge graph; shipping it
# only bloats the archive (4.9 MB in 1.21.2 before the backend exclude landed).
for artifact in backend/graphify-out frontend/graphify-out; do
  if [ -d "$TMP_DIR/$artifact" ]; then
    echo "FAIL: package contains $artifact (developer-local graphify artifact)" >&2
    exit 1
  fi
done

if ! grep -qE '^APP_KEY=' "$PROJECT_DIR/ops/cpanel.env.template"; then
  echo "FAIL: cPanel environment template does not declare APP_KEY" >&2
  exit 1
fi

if ! grep -q 'FIRST_INSTALL' "$PROJECT_DIR/ops/scripts/cpanel-deploy.sh"; then
  echo "FAIL: deploy script does not guard first-install APP_KEY generation" >&2
  exit 1
fi

AUTOLOAD="$TMP_DIR/backend/vendor/composer/autoload_static.php"
if [ ! -f "$AUTOLOAD" ]; then
  echo "FAIL: Composer autoload metadata is missing" >&2
  exit 1
fi

while IFS= read -r relative; do
  [ -n "$relative" ] || continue
  case "$relative" in
    *.php) ;;
    *) continue ;;
  esac
  if [ ! -e "$TMP_DIR/backend/vendor/$relative" ]; then
    echo "FAIL: Composer autoload references missing vendor file: $relative" >&2
    exit 1
  fi
done < <(
  grep -oE "__DIR__ \. '/\.\.' \. '/[^']+'" "$AUTOLOAD" \
    | sed -E "s#.*'/([^']+)'#\1#" \
    | sort -u
)

echo "cpanel package closure tests OK: $PACKAGE"
