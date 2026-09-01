#!/bin/sh
# Backend dev entrypoint. Idempotent: safe on every boot.
# Usage: entrypoint.sh [serve|queue]   (default: serve)
set -e

MODE="${1:-serve}"
cd /app/backend

fail() {
    echo "[entrypoint] FATAL: $1" >&2
    exit 1
}

# ── 1. Fail fast on required credentials ────────────────────────────────
[ -n "$ADMIN_INITIAL_PASSWORD" ] || fail "ADMIN_INITIAL_PASSWORD is empty (set it in .env.docker)"
[ -n "$STAFF_INITIAL_PASSWORD" ] || fail "STAFF_INITIAL_PASSWORD is empty (set it in .env.docker)"
[ -n "$API_SHARED_SECRET" ] || fail "API_SHARED_SECRET is empty (set BACKEND_API_SHARED_SECRET in .env.docker)"

# queue mode waits for the serve container to finish composer install
# (shared named volume); serve mode installs it itself.
if [ "$MODE" = "queue" ]; then
    i=0
    while [ ! -f vendor/composer/installed.json ] && [ "$i" -lt 300 ]; do
        i=$((i + 1))
        [ "$i" = 1 ] && echo "[entrypoint] waiting for backend vendor/ (first boot installs it)..."
        sleep 2
    done
    [ -f vendor/composer/installed.json ] || fail "vendor/composer/installed.json still missing after 600s"
else
    if [ ! -f vendor/composer/installed.json ]; then
        echo "[entrypoint] composer install (first boot)..."
        composer install --no-interaction --prefer-dist
    fi
fi

# ── 2. Generate backend/.env on first boot only (operator edits persist) ─
if [ ! -f .env ]; then
    echo "[entrypoint] generating backend/.env from container environment..."
    cat > .env <<EOF
APP_NAME="PN Tanah Grogot CMS"
APP_ENV=local
APP_DEBUG=true
APP_KEY=
APP_URL=${APP_URL}
FRONTEND_URL=${FRONTEND_URL}

LOG_CHANNEL=daily
LOG_DEPRECATIONS_CHANNEL=null
LOG_LEVEL=debug

DB_CONNECTION=${DB_CONNECTION}
DB_HOST=${DB_HOST}
DB_PORT=${DB_PORT}
DB_DATABASE=${DB_DATABASE}
DB_USERNAME=${DB_USERNAME}
DB_PASSWORD=${DB_PASSWORD}

SESSION_DRIVER=database
SESSION_LIFETIME=120
SESSION_ENCRYPT=true
SESSION_PATH=/
SESSION_DOMAIN=null
SESSION_COOKIE=web-cms-session

BROADCAST_CONNECTION=log
QUEUE_CONNECTION=database
CACHE_STORE=database

FILESYSTEM_DISK=public

SANCTUM_STATEFUL_DOMAINS=localhost:3000

API_SHARED_SECRET=${API_SHARED_SECRET}

UPDATER_ENABLED=false

ADMIN_INITIAL_PASSWORD=${ADMIN_INITIAL_PASSWORD}
STAFF_INITIAL_PASSWORD=${STAFF_INITIAL_PASSWORD}
EOF
    echo "[entrypoint] backend/.env written."
fi

# ── 3. APP_KEY only when missing (regenerating would kill sessions) ──────
if ! grep -q '^APP_KEY=base64' .env; then
    php artisan key:generate --force
fi

# ── 4. Wait for MySQL (belt-and-suspenders on top of compose healthcheck) ─
if [ "$MODE" = "serve" ] || [ "$MODE" = "queue" ]; then
    echo "[entrypoint] waiting for MySQL at ${DB_HOST}:${DB_PORT}..."
    i=0
    until php -r '
        try {
            new PDO(
                sprintf("mysql:host=%s;port=%s;dbname=%s", getenv("DB_HOST"), getenv("DB_PORT"), getenv("DB_DATABASE")),
                getenv("DB_USERNAME"),
                getenv("DB_PASSWORD"),
                [PDO::ATTR_TIMEOUT => 2]
            );
            exit(0);
        } catch (Throwable) {
            exit(1);
        }
    '; do
        i=$((i + 1))
        [ "$i" -gt 60 ] && fail "MySQL not reachable after 120s"
        sleep 2
    done
    echo "[entrypoint] MySQL is up."
fi

# serve mode continues with migrations; queue mode assumes the serve
# container owns schema lifecycle.
if [ "$MODE" = "serve" ]; then
    echo "[entrypoint] migrate --seed..."
    php artisan migrate --force --seed
    php artisan storage:link || echo "[entrypoint] storage:link skipped (already present?)"
    php artisan filament:assets || echo "[entrypoint] filament:assets skipped (ops console assets may need a manual run)"

    echo "[entrypoint] serving on 0.0.0.0:8000"
    exec php -S 0.0.0.0:8000 server.php
fi

if [ "$MODE" = "queue" ]; then
    echo "[entrypoint] starting queue:listen"
    exec php artisan queue:listen --tries=1
fi

fail "unknown mode: $MODE"
