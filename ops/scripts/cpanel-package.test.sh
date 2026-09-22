#!/usr/bin/env bash
# Regression test for cPanel package closure and secret-file exclusions.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PACKAGE="${1:-$PROJECT_DIR/web-cms-1.16.4.tar.gz}"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/web-cms-package-test.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

if [ ! -f "$PACKAGE" ]; then
  echo "Package not found: $PACKAGE" >&2
  exit 2
fi

tar -xzf "$PACKAGE" -C "$TMP_DIR"
node "$PROJECT_DIR/frontend/scripts/check-browser-artifact.mjs" "$TMP_DIR/frontend"

if find "$TMP_DIR" -type f \( -name '.env' -o -name '.env.*' \) -print -quit | grep -q .; then
  echo "FAIL: package contains a dotenv file" >&2
  exit 1
fi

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
