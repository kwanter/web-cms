# Feature: Public Status Page

## Goal
A `/status` page on the public site showing system health at a glance — uptime, last deploy, DB, cache, queue, disk. Site owner (and any holder of a shared token) can answer "is the site broken?" without asking devs.

## Why
- Court staff currently have no way to self-diagnose.
- Reduces "is it down?" noise.
- All data already exists in `DatabaseHealthService`, `ops/scripts/mysql-health-check.sh`, deploy flow, and Laravel cache.

## Scope

### Backend (Laravel)

1. **New controller** `backend/app/Http/Controllers/Api/V1/Public/StatusController.php`
   - `GET /api/v1/status` — public route (no Sanctum)
   - Auth: `STATUS_PAGE_TOKEN` env var; client sends `?token=xxx` or `X-Status-Token` header. If token not configured, return `503 {status:"disabled"}`.
   - Response shape:
     ```json
     {
       "app": { "version": "0.1.0", "environment": "production", "maintenance": false },
       "deploy": { "at": "2026-06-09T15:23:09Z", "sha": "3148d0c", "by": "cpanel-deploy" },
       "db": { "status": "healthy", "latency_ms": 12.3, "driver": "mysql" },
       "cache": { "status": "healthy", "driver": "redis" },
       "queue": { "pending": 3, "failed": 0 },
       "disk": { "free_gb": 4.2, "total_gb": 10.0, "percent_used": 58 }
     }
     ```
   - Each check wrapped in try/catch; on failure `{status:"unhealthy","error":"..."}` for that section.
   - Heavy checks (DB query, disk stat) cached 60s via `Cache::remember`.

2. **Deploy hook** — patch `ops/scripts/cpanel-deploy.sh` step 9 to write `storage/app/last_deploy.json`:
   ```json
   {"at":"...","sha":"...","version":"..."}
   ```
   Read by `StatusController` (falls back to `VERSION` file + `git log` locally).

3. **Filament settings** — extend `SiteSettings.php` mount/save:
   - `status_page_enabled` (toggle, default false)
   - `status_page_token` (text input, masked; auto-generate button via Action)
   - On save, write to `settings` table group `status`.

4. **Route** — `backend/routes/api.php`:
   ```php
   Route::get('status', StatusController::class);
   ```

### Frontend (Next.js)

5. **New page** `frontend/src/app/(public)/status/page.tsx`
   - Server component, fetches `/api/v1/status` with token from `STATUS_PAGE_TOKEN` env.
   - Renders tile grid (shadcn/ui `Card`):
     - App version + maintenance badge
     - Last deploy (relative time, git SHA)
     - DB (latency, green/amber/red)
     - Cache (driver, green/red)
     - Queue (pending/failed counts)
     - Disk (progress bar, % used)
   - Amber/warn thresholds: disk >80% amber, >90% red; DB latency >200ms amber, >1s red; queue pending >50 amber.
   - Friendly Indonesian copy ("Basis data sehat", "Cache merespons", etc.).
   - Wrap in existing `PublicChrome` layout (header, footer, accessibility controls).
   - Auto-refresh every 30s via `revalidate` or client `setInterval`.

6. **Navigation link** — add "Status" to footer or public nav (small, unobtrusive).

### Out of scope
- Historical uptime tracking / graphs
- SMS/Telegram alerting on failure
- Per-service detailed breakdown (slow queries, index usage — that's admin-only `IntegrationHealthWidget`)
- PGS/ASS subtitle rendering (different feature)

## File paths

| File | Action |
|------|--------|
| `backend/app/Http/Controllers/Api/V1/Public/StatusController.php` | New |
| `backend/routes/api.php` | Add route |
| `backend/app/Filament/Pages/SiteSettings.php` | Extend mount/save |
| `ops/scripts/cpanel-deploy.sh` | Patch step 9 |
| `frontend/src/app/(public)/status/page.tsx` | New |
| `frontend/src/app/(public)/status/layout.tsx` | New (wraps PublicChrome) |
| `frontend/src/components/status-tile.tsx` | New (reusable tile) |
| `backend/tests/Feature/StatusControllerTest.php` | New |

## Tests

- `StatusControllerTest.php`: token missing → 503; token valid → 200 with expected keys; DB down → `db.status:"unhealthy"`; deploy marker missing → `deploy.at:null`.
- Frontend: render tile with mock data, assert amber class on threshold.

## Estimate
~5-6h total. Backend ~3h, frontend ~2h, tests + lint + ship ~1h.

## Risks
- `disk_free()` may fail on shared cPanel without `/` access → wrap in try/catch, return `null`.
- `exec('git rev-parse')` may be disabled on shared hosting → fallback to `VERSION` file only.
- Token leaked in browser devtools → acceptable for read-only health data; rotate via Filament settings.
