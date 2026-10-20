#!/bin/sh
# Backend dev entrypoint. Idempotent: safe on every boot.
# Usage: entrypoint.sh [serve|queue|composer]   (default: serve)
set -e

MODE="${1:-serve}"
cd /app/backend

if [ "$MODE" = "composer" ]; then
    shift
    exec composer "$@"
fi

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
    {
        printf '%s\n' 'APP_NAME="PN Tanah Grogot CMS"'
        printf '%s\n' 'APP_ENV=local'
        printf '%s\n' 'APP_DEBUG=true'
        printf '%s\n' 'APP_KEY='
        printf '%s\n' "APP_URL=${APP_URL}"
        printf '%s\n' "FRONTEND_URL=${FRONTEND_URL}"
        printf '%s\n' "CMS_FRONTEND_URL=${CMS_FRONTEND_URL}"
        printf '%s\n' "CMS_API_URL=${CMS_API_URL:-http://localhost:8000}"
        printf '%s\n' 'LOG_CHANNEL=daily'
        printf '%s\n' 'LOG_DEPRECATIONS_CHANNEL=null'
        printf '%s\n' 'LOG_LEVEL=debug'
        printf '%s\n' "DB_CONNECTION=${DB_CONNECTION}"
        printf '%s\n' "DB_HOST=${DB_HOST}"
        printf '%s\n' "DB_PORT=${DB_PORT}"
        printf '%s\n' "DB_DATABASE=${DB_DATABASE}"
        printf '%s\n' "DB_USERNAME=${DB_USERNAME}"
        printf '%s\n' "DB_PASSWORD=${DB_PASSWORD}"
        printf '%s\n' 'SESSION_DRIVER=file'
        printf '%s\n' 'SESSION_LIFETIME=120'
        printf '%s\n' 'SESSION_ENCRYPT=true'
        printf '%s\n' 'SESSION_PATH=/'
        printf '%s\n' 'SESSION_DOMAIN=null'
        printf '%s\n' 'SESSION_COOKIE=web-cms-admin-session'
        printf '%s\n' 'BROADCAST_CONNECTION=log'
        printf '%s\n' 'QUEUE_CONNECTION=database'
        printf '%s\n' 'CACHE_STORE=database'
        printf '%s\n' 'FILESYSTEM_DISK=public'
        printf '%s\n' 'SANCTUM_STATEFUL_DOMAINS=localhost:3000'
        printf '%s\n' "API_SHARED_SECRET=${API_SHARED_SECRET}"
        printf '%s\n' 'UPDATER_ENABLED=false'
        printf '%s\n' "ADMIN_INITIAL_PASSWORD=${ADMIN_INITIAL_PASSWORD}"
        printf '%s\n' "STAFF_INITIAL_PASSWORD=${STAFF_INITIAL_PASSWORD}"
    } > .env
    echo "[entrypoint] backend/.env written."
    chmod 600 .env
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
    echo "[entrypoint] migrate..."
    php artisan migrate --force
    SEEDED=$(php -r 'try { $p = new PDO(sprintf("mysql:host=%s;port=%s;dbname=%s", getenv("DB_HOST"), getenv("DB_PORT"), getenv("DB_DATABASE")), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); echo $p->query("SELECT COUNT(*) FROM users")->fetchColumn(); } catch (Throwable) { exit(1); }') || fail "seed-gate probe failed (users table unreadable — refusing to auto-seed a possibly-populated database)"
    if [ "$SEEDED" = "0" ]; then
        echo "[entrypoint] fresh database, seeding..."
        php artisan db:seed --force
    else
        echo "[entrypoint] database already seeded, skipping seed"
    fi
    php artisan storage:link || echo "[entrypoint] storage:link skipped (already present?)"
    if [ -L public/storage ]; then ln -sfn ../storage/app/public public/storage; fi
    php artisan filament:assets || echo "[entrypoint] filament:assets skipped (ops console assets may need a manual run)"

    echo "[entrypoint] serving on 0.0.0.0:8000"
    exec php -S 0.0.0.0:8000 server.php
fi

if [ "$MODE" = "queue" ]; then
    echo "[entrypoint] starting queue:listen"
    exec php artisan queue:listen --tries=1
fi

fail "unknown mode: $MODE"
