#!/usr/bin/env bash

set -euo pipefail

RELEASE_DIR="${1:-/var/www/web-cms/backend/current}"
PHP_BIN="${PHP_BIN:-/usr/bin/php}"
COMPOSER_BIN="${COMPOSER_BIN:-composer}"

cd "$RELEASE_DIR"

"$COMPOSER_BIN" install --no-dev --prefer-dist --optimize-autoloader --no-interaction

"$PHP_BIN" artisan down --retry=60
trap '"$PHP_BIN" artisan up || true' EXIT

"$PHP_BIN" artisan migrate --force

if [ ! -L public/storage ]; then
  "$PHP_BIN" artisan storage:link
fi

"$PHP_BIN" artisan optimize:clear
"$PHP_BIN" artisan optimize
"$PHP_BIN" artisan queue:restart
"$PHP_BIN" artisan up

trap - EXIT
