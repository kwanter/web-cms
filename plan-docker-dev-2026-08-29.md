# Plan — Docker Compose Development Server

**Date:** 2026-08-29
**Status:** IMPLEMENTED 2026-08-29 (all files landed, stack booted and smoke-tested; see ops/DOCKER.md)
**Objective:** `docker compose up` brings up the full stack — MySQL 8 + backend API (:8000) + frontend public site and CMS SPA (:3000) — so the operator can view the website and CMS locally without installing PHP/Composer/Bun on the host.

## Assumptions and constraints

- **Database: MySQL 8 container** (operator decision 2026-08-29 — dev parity with prod per AGENTS.md "MySQL 8 (prod)"). SQLite files remain untouched/unused by the compose stack; tests still force SQLite via phpunit.xml. No Redis container — queue uses the `database` driver.
- Dev server convention honored: `php -S 0.0.0.0:8000 server.php` (the repo's custom router with 100M upload limits), NOT `php artisan serve`.
- `packages/updater` is a Composer **path repository** (`../packages/updater`) → the backend container must see the repo-root layout, not just `backend/` in isolation.
- Host `node_modules`/`vendor` are macOS-arm binaries; containers run Linux → named volumes must shadow host `node_modules`, `.next`, and `vendor` to avoid arch mismatches and slow bind I/O.
- `NEXT_PUBLIC_*` vars are consumed when `next dev` starts → set via compose `environment`, not baked into an image.
- Seeder is fail-closed: requires `ADMIN_INITIAL_PASSWORD` + `STAFF_INITIAL_PASSWORD` in `backend/.env` (`DatabaseSeeder.php:34-39`). Admin NIP `199309172020121010`, staff NIP `199002152015021001`.

## Architecture

```
browser ──► localhost:3000 (Next.js: public site + /cms admin SPA)
   │  admin/fetch calls (NEXT_PUBLIC_BACKEND_API_BASE_URL=http://localhost:8000/api/v1)
   ▼
localhost:8000 (php -S server.php → Laravel; Sanctum cookies, CORS from localhost:3000)
   ▲  server-side signed reads (BACKEND_API_BASE_URL=http://backend:8000/api/v1/public)
docker network: frontend container ──► backend container ──► db container (mysql:8.0, internal)
MySQL data in named volume `db_data`; SQLite files stay unused on the host
```

Two different backend URLs (AGENTS.md gotcha): browser → `localhost:8000`, frontend's server-side → `http://backend:8000` (container DNS). This is the same runtime/build split the repo already documents.

## Services

| Service | Image | Command | Ports |
|---|---|---|---|
| `backend` | `php:8.3-cli` (Debian) + pdo_mysql, gd, intl, zip, exif, pcntl + Composer | entrypoint (below) → `php -S 0.0.0.0:8000 server.php` | 8000:8000 |
| `frontend` | `oven/bun:1` | entrypoint → `bun install` → `bun run dev --hostname 0.0.0.0` | 3000:3000 |
| `db` | `mysql:8.0` | official entrypoint; utf8mb4; healthcheck `mysqladmin ping` | `${DB_HOST_PORT:-3306}` → 3306 (host tooling) |
| `queue` (profile `workers`) | same as backend | waits for vendor marker → `php artisan queue:listen` | — |

`backend` has `depends_on: {db: {condition: service_healthy}}`; entrypoint also contains a PDO wait-loop as belt-and-suspenders.

## Files to create

1. **`docker-compose.yml`** (repo root)
   - Bind mounts: `.:/app` style per service — backend service mounts `./backend` → `/app/backend` and `./packages` → `/app/packages` (path repo must resolve); frontend mounts `./frontend` → `/app`.
   - Named volumes shadowing: `backend_vendor` (`/app/backend/vendor`), `frontend_node_modules` (`/app/node_modules`), `frontend_next` (`/app/.next`), `backend_storage` … decision: storage stays in the bind mount so uploads land on host → **only vendor/node_modules/.next get named volumes**; SQLite file persists on host via bind mount (survives `down`, visible to host tooling).
   - `environment:` consumes root `.env.docker` via `${VAR}` interpolation.
2. **`docker/backend/Dockerfile`** — php:8.3-cli-alpine; `apk` deps (icu-dev, libzip-dev, libpng/jpeg/freetype for gd, sqlite already bundled); `docker-php-ext-install intl zip gd exif pcntl pdo_sqlite` (pdo_sqlite/sqlite3 present in official builds — verify at build, add if not); Composer copied from `composer:2` image. Working dir `/app/backend`.
3. **`docker/backend/entrypoint.sh`** (idempotent, runs every boot):
   1. `composer install` when `vendor/` missing or stale (bind-mounted composer.lock).
   2. Create `backend/.env` from `docker/backend/.env.docker.example` **only if missing** (never overwrite operator edits).
   3. PDO wait-loop until `db:3306` accepts connections (fallback to compose healthcheck ordering).
   4. `php artisan key:generate --force` (only when APP_KEY empty) → `php artisan migrate --force --seed` → `php artisan storage:link` → `php artisan filament:assets` (Filament ops console assets; tolerate failure with a warning when UPDATER disabled paths differ).
   5. Exec `php -S 0.0.0.0:8000 server.php` (pid 1 handled via `exec`).
4. **`docker/backend/.env.docker.example`** — backend env tuned for compose: `APP_URL=http://localhost:8000`, `FRONTEND_URL=http://localhost:3000`, `SANCTUM_STATEFUL_DOMAINS=localhost:3000`, `SESSION_DOMAIN=null`, `DB_CONNECTION=mysql`, `DB_HOST=db`, `DB_PORT=3306`, `DB_DATABASE=${MYSQL_DATABASE}`, `QUEUE_CONNECTION=database`, `UPDATER_ENABLED=false`, `API_SHARED_SECRET=<generated>`, `ADMIN_INITIAL_PASSWORD=<placeholder to edit>`, `STAFF_INITIAL_PASSWORD=<placeholder>`.
5. **`docker/frontend/Dockerfile`** — `oven/bun:1`, workdir `/app`.
6. **`docker/frontend/entrypoint.sh`** — `bun install --frozen-lockfile` (bun.lock present), then `exec bun run dev --hostname 0.0.0.0 --port 3000`.
7. **`.env.docker.example`** (repo root, consumed by compose interpolation):
   - Shared secret pair (one value used by both sides — must match): `API_SHARED_SECRET` / `BACKEND_API_SHARED_SECRET`.
   - Frontend: `NEXT_PUBLIC_BACKEND_API_BASE_URL=http://localhost:8000/api/v1`, `BACKEND_API_BASE_URL=http://backend:8000/api/v1/public`, `FRONTEND_URL=http://localhost:3000`.
   - Note in file: regenerate secret with `openssl rand -hex 32` before first boot.
8. **`.gitignore` additions**: `.env.docker`.
9. **`ops/DOCKER.md`** (short runbook): first-run commands, where data lives, admin login (NIP + chosen password), common failures.

## Execution steps (after plan approval)

1. Write the 8 files above; generate an example secret in the example file as placeholder text (never a real secret in git).
2. `cp .env.docker.example .env.docker` locally + fill passwords (operator step, documented in ops/DOCKER.md).
3. `docker compose up --build` → watch entrypoint logs for migrate/seed success.
4. Smoke: open `http://localhost:3000` (public site), `http://localhost:3000/cms/login` (login with admin NIP + password), `http://localhost:8000/api/v1/status` if reachable.

## Risks / likely failure modes

- **MySQL first-boot race** — `migrate` fails if the db entrypoint is still initializing. Mitigated twice: compose `depends_on: condition: service_healthy` on `mysqladmin ping`, plus a 60s PDO retry loop in the backend entrypoint.
- **MySQL data lifecycle**: data lives in named volume `db_data`. `docker compose down` keeps it; `down -v` **wipes it** (re-seed happens automatically on next boot, custom uploaded files in `backend/storage/` survive either way — they are in the bind mount).
- **php:8.3-cli Debian extension builds** (gd needs libpng/libjpeg/freetype; intl needs libicu; zip needs libzip) — standard docker-php-ext-install flow; alpine fallback documented.
- **Composer platform check**: lock was resolved for PHP 8.3.30 (host); image ships 8.3.x → acceptable; `composer install` refuses only on major mismatch.
- **Bind-mount perf on macOS** (virtiofs) — acceptable for dev; vendor/node_modules already moved to named volumes.
- **next dev watching on bind mount** — Next 16 uses polling-tolerant watchers; if HMR is sluggish, add `WATCHPACK_POLLING=true` env (documented in runbook).
- **Seeder re-run**: `firstOrCreate` by NIP — safe; entrypoint runs `migrate --seed` every boot idempotently.
- **Filament assets** path differences under `UPDATER_ENABLED=false` — entrypoint tolerates failure (warning only) since it only affects the /admin ops console, not the CMS SPA or public site.
- **Session cookies + cross-origin**: SANCTUM_STATEFUL_DOMAINS/SESSION_DOMAIN values above are the known-good trio from `backend/.env.example`; do not "fix" them.
- **phpunit/tests stay SQLite** — phpunit.xml forces SQLite in-memory regardless of the dev DB; nothing to change.

## Verification

- `docker compose ps` → both services healthy.
- `curl -s localhost:8000/api/v1/...` returns Laravel response (signed routes 401 without secret is expected).
- Browser: public site renders homepage with CMS-backed content; `/cms/login` accepts seeded admin NIP + password; creating/editing a post in the CMS SPA reflects on the public site (full auth + signed-read round trip).
- File upload in CMS → lands in host `backend/storage/app/public/` (bind mount proof).

## Rollback

All changes are additive new files (+2 gitignore lines). `docker compose down -v` removes containers/volumes; delete the `docker/` directory + compose file to fully revert. No existing behavior touched.
