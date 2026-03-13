#!/usr/bin/env bash

set -euo pipefail

RELEASE_DIR="${1:-/var/www/web-cms/frontend/current}"
NPM_BIN="${NPM_BIN:-/usr/bin/npm}"
SYSTEMCTL_BIN="${SYSTEMCTL_BIN:-/bin/systemctl}"
SERVICE_NAME="${SERVICE_NAME:-web-cms-frontend}"

cd "$RELEASE_DIR"

"$NPM_BIN" ci
"$NPM_BIN" run build

rm -rf .next/standalone/public .next/standalone/.next/static
mkdir -p .next/standalone/.next
cp -R public .next/standalone/public
cp -R .next/static .next/standalone/.next/static

"$SYSTEMCTL_BIN" restart "$SERVICE_NAME"
