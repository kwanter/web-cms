# AUD-01 Operator Runbook — Rotate Secrets & Rebuild a Real Local Dev Env

**Status:** Operator work — not code. Execute on the cPanel server / credential manager, then verify locally. The current values (below) are **treated as compromised-by-proximity** because they lived in plaintext on a dev machine.

---

## 1. Rotate (do FIRST, in this order)

| Secret | Where to change | Verify after |
|---|---|---|
| `UPDATER_GITHUB_TOKEN` | GitHub → Settings → Developer settings → PATs: revoke `github_pat_<redacted>` (kwanter/web-cms), create a new one scoped to the repo, store in cPanel env UI | Old PAT fails; new one works |
| `API_SHARED_SECRET` | Backend `.env` **on the server** + regenerate via `php artisan tinker --execute="echo Illuminate\\Support\\Str::random(64);"` | Frontend `BACKEND_API_SHARED_SECRET` updated to match; public API signed reads still 200 |
| `API_BUILD_SHARED_SECRET` | Same (must differ from `API_SHARED_SECRET`) | Build-time signed reads still 200 |
| `HONCHO_API_KEY` | Honcho dashboard → regenerate key | Honcho integration still works |
| MySQL `pntanahf_web-cms` password | cPanel → MySQL databases → change password; update server `.env` only | App still connects |

**After rotation:** delete the old values from every local file: `backend/.env`, `frontend/.env`, `frontend/.env.production`.

## 2. Build a real local dev env (this workstation)

Create `backend/.env` (local) — never copy from prod again:

```env
APP_ENV=local
APP_URL=http://localhost:8000
DB_CONNECTION=sqlite
DB_DATABASE=/absolute/path/to/backend/database/database.sqlite
FRONTEND_URL=http://localhost:3000
SESSION_DRIVER=file
SESSION_DOMAIN=localhost
SESSION_SECURE_COOKIE=false
SANCTUM_STATEFUL_DOMAINS=localhost
UPDATER_ENABLED=false
PUBLIC_DISK_ROOT=storage/app/public
PUBLIC_DISK_URL=http://localhost:8000/storage
APP_KEY=<fresh: php artisan key:generate>
```

Create `frontend/.env.local`:

```env
BACKEND_API_BASE_URL=http://localhost:8000/api/v1/public
NEXT_PUBLIC_BACKEND_API_BASE_URL=http://localhost:8000/api/v1
BACKEND_API_SHARED_SECRET=<local-only value, must match backend .env>
```

Keep prod values **only** on the cPanel server (cPanel env-var UI, never in the repo).

## 3. Verify

- `cd backend && php artisan migrate && php artisan test` — green without any overrides.
- `cd frontend && bun run dev` — browser DevTools shows requests to `localhost:8000`, never `api.pn-tanahgrogot.go.id`.
- `git status` — no `.env` files listed (all ignored).
- CI: the new Gitleaks step passes on the next push.

## 4. Guards (done in this remediation)

- CI Gitleaks secret scan added (`backend.yml`, `release.yml`) — flags `github_pat_`, `HONCHO_API_KEY`, `SHARED_SECRET` patterns on future pushes.

## Done when

- Old PAT/secrets return 401/403 anywhere they were used.
- `grep -rl "github_pat_11AK" backend frontend .github` → empty.
- Local dev touches nothing on `api.pn-tanahgrogot.go.id` or the prod DB.
