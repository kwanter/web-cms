# Regression Report — 2026-08-09

**Target:** `web-cms` @ `2bd35e6` — "prove the app actually runs after the latest commits."

## Backend

| Check | Command | Result |
|---|---|---|
| Full suite | `php -d memory_limit=1G vendor/bin/phpunit` | **771 tests, 3154 assertions — 1 error + 2 failures** (all env-caused: prod-clone `PUBLIC_DISK_ROOT`; see AUD-05) |
| Env-fix re-run | `PUBLIC_DISK_ROOT=/tmp/qa-storage … --filter "AdminAccessTest\|AdminWorkflowTest"` | **5/5 PASS** — failures are not code regressions |
| Plain `php artisan test` | documented command | Crashes: `Allowed memory size of 134217728 bytes exhausted` (Blade/Serializer compile) — CI avoids this via `-d memory_limit=1G` (`backend.yml:99`, `release.yml:95`) |
| Code style | `./vendor/bin/pint --test` | **PASS — 443 files, 0 issues** |
| Static analysis | `./vendor/bin/phpstan analyse --memory-limit=1G` | **321 errors** (baseline noise — Eloquent magic properties; not CI-gated; see AUD-10) |
| Deps | `composer audit --locked` | **2 advisories** — `league/commonmark` HIGH (CVE-2026-71488) + MEDIUM (CVE-2026-71478), fresh 2026-08-06 (see AUD-09) |

## Frontend

| Check | Command | Result |
|---|---|---|
| Lint | `bun run lint` | **PASS — 0 errors**, 25 warnings (a11y `alt`/`img`, hooks deps — non-blocking) |
| Tests | `bun run test` | **PASS — 24 files, 214 tests** |
| Build | `bun run build` | **PASS** — full route manifest + Proxy middleware; webpack/cPanel path (`59a971c`) compiles clean |

## Smoke (local QA stack)

| Check | Result |
|---|---|
| `GET /api/v1/health` | 200 — `server_time: "2026-08-09T16:42:27+08:00"` — ISO + Asia/Makassar contract from `cc87260` **verified** |
| Login → dashboard → create draft post → save | ✅ (see workflow-qa) |
| Logout → `auth/user` | 401 — session invalidated ✅ |
| CI preflight strip logic (`cc2dc32`) | Verified statically in `release.yml:225-228`: `%/` then `%/public` then `/health` — handles the `/public` suffix correctly |

## Verdict

**The latest changes do not introduce regressions.** The only reds are environmental (prod-clone `.env` on the dev machine) and dependency (fresh `league/commonmark` advisories + known `next@16.2.6`). Application code passes 771 backend + 214 frontend tests, lint, style, and production build when given a sane local environment.
