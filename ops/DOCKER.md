# DOCKER.md — Local development with Docker Compose

One command brings up MySQL 8 + Laravel backend (:8000) + Next.js frontend (:3000). Host needs only Docker (OrbStack/Docker Desktop) — no PHP, Composer, or Bun required.

## First-time setup

```bash
cd /path/to/web-cms
cp .env.docker.example .env.docker      # gitignored
# edit .env.docker: set ADMIN_INITIAL_PASSWORD, STAFF_INITIAL_PASSWORD,
# and generate the shared secret:
#   openssl rand -hex 32   → paste as BACKEND_API_SHARED_SECRET
docker compose --env-file .env.docker up --build
```

First boot: Composer install (~2-3 min), MySQL initializes, backend entrypoint generates `backend/.env`, runs `migrate`, seeds only when the database is fresh (users table empty), `storage:link`, `filament:assets`, then serves. Frontend runs `bun install` then `next dev`.

## URLs and credentials

| What | Where |
|---|---|
| Public site | http://localhost:3000 |
| CMS login | http://localhost:3000/cms/login |
| Backend API | http://localhost:8000 |
| Filament ops console | http://localhost:8000/admin |
| MySQL (host tooling) | localhost:3306 (db from `.env.docker`) |

Logins (NIP + `ADMIN_INITIAL_PASSWORD` / `STAFF_INITIAL_PASSWORD` from `.env.docker`):
- Admin IT — NIP `199309172020121010`
- Staff Humas — NIP `199002152015021001`

## Daily use

```bash
docker compose --env-file .env.docker up -d        # start (detached)
docker compose logs -f backend frontend            # follow
docker compose down                                # stop (keeps data)
docker compose --profile workers up -d queue       # optional queue worker
docker compose down -v                             # ⚠ also wipes MySQL data + vendor/node_modules volumes
```

- Code edits are live (bind mounts): PHP reloads per request, Next hot-reloads.
- Published ports (3306/8000/3000) are loopback-only (`127.0.0.1:` prefixes in `docker-compose.yml`); edit those prefixes to expose the stack beyond localhost — LAN access is a deliberate act.
- Uploaded files land in host `backend/storage/app/public/`.
- MySQL data lives in the `db_data` named volume — `down -v` deletes it; the next boot re-seeds automatically because the fresh database has no users.
- Tests still run SQLite via phpunit.xml — the dev MySQL has no effect on them.

## Troubleshooting

- **"Cannot find module 'postcss-<hash>'" / "Switched to client rendering"**: Turbopack hash-externalizes sanitize-html's postcss dependency and the SSR loader can't resolve the id inside the container. Fixed for `sanitize-html` via `serverExternalPackages` in `next.config.ts`. If a new package shows the same pattern, add it to that list, then `docker compose --env-file .env.docker restart frontend`.
- **Stale `.next` after a crashed first boot**: wipe the cache volume — `docker compose --env-file .env.docker stop frontend && docker volume rm web-cms_frontend_next && docker compose --env-file .env.docker up -d frontend` (the container must be removed first, or the volume is "in use").
- **Port 3306 busy** (local MySQL installed): set `DB_HOST_PORT=3307` in `.env.docker` — only host tooling uses it; containers talk over the internal network.
- **HMR sluggish on macOS**: `WATCHPACK_POLLING=true` in `.env.docker` is a webpack-era knob that likely has no effect under Turbopack (the Next 16 default); it is kept only as a passthrough. If HMR is sluggish, investigate Turbopack-native options rather than relying on it.
- **Wrong credentials on first seed**: fix `.env.docker`, then `docker compose --env-file .env.docker down -v && docker compose --env-file .env.docker up -d` — the wiped volume comes back as a fresh database, so MySQL itself is recreated with the new credentials and the seeder runs again with them. Laravel's dotenv is immutable and compose-provided env always wins over `backend/.env`, so deleting `backend/.env` is optional cleanup (it only refreshes non-compose values like APP_KEY).
- **`docker/.env` drift**: the entrypoint never overwrites an existing `backend/.env` — delete it to regenerate from the compose environment.
- **`composer.lock` changed on host**: `docker compose build backend` is unnecessary — the entrypoint reinstalls only when `vendor/composer/installed.json` is missing. To force: `docker compose --env-file .env.docker run --rm backend composer install` (runs via the entrypoint's `composer` pass-through mode, so no migrate/serve side effects).
- **APP_KEY**: generated once, reused every boot (guard: only generated when `APP_KEY=base64...` is absent — regeneration would invalidate all sessions).
