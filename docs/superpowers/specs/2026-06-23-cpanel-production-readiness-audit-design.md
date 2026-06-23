# Design — cPanel Production-Readiness Audit (no SSH / no terminal)

**Date:** 2026-06-23
**Author:** ZCode (brainstorming session)
**Status:** Design — pending user review
**Target release:** `1.2.0`

## Goal

Re-audit the web-cms codebase and remediate every finding that blocks or risks a
successful deploy to **cPanel shared hosting where the only way to push code and
migrations is the in-app updater** (`/cms/dashboard/system-updates`). No SSH, no
cPanel Terminal, no File Manager — the updater is the sole deploy path.

## Locked decisions

| Decision | Choice | Source |
|----------|--------|--------|
| Deliverable | Audit **+ fix** | Q1 |
| Deploy path | **In-app updater only** (no SSH/terminal/File Manager) | Q2 |
| Scope | Backend + Frontend + Release/updater pipeline + Ops/deploy docs | Q3 |
| Pass bar | **Zero unresolved findings** — full static scan suite clean | Q4 |
| Timezone | Should be **Asia/Makassar** (WITA — Tanah Grogot is in East Kalimantan) | Q5 |

## The lens

Every finding is judged against a single question:

> *Does this block or risk a successful deploy to cPanel shared hosting via the
> in-app updater, with no SSH/terminal?*

Findings unrelated to that lens are logged but do not block the ship decision.

## Background — what's already in place

Two prior audit rounds have already shipped:

- `fix/audit-2026-06-17-critical-high` → 4 critical + 5 high findings fixed (PR #2)
- `fix/audit-2026-06-21-medium` → 3 medium findings fixed (PR #3)
- Older `PROJECT-SCAN-PLAN` full scan (March 2026, 42 findings) → `docs/scan/REPORT.md`

**Confirmed-strong baseline (won't re-litigate):**
- CORS locked to `FRONTEND_URL` (`config/cors.php`)
- Auth + admin routes use `throttle:api` / `throttle:login` (`routes/api.php`)
- CSRF fixes landed in `cms-admin-client.ts`, post/application/gallery editors
- Role middleware `admin.role` (+ `admin.role:admin_it`) on sensitive routes
- Standalone Next.js output with CSP + security headers (`next.config.ts`)
- No-symlink storage design via `PUBLIC_DISK_ROOT`
- Signed preview URLs, explicit `$fillable` everywhere, no hardcoded secrets

**Existing tooling — the audit reuses these, does not rebuild them:**
- `ops/scripts/run-full-scan.sh`
- `ops/scripts/config-audit.sh`
- `ops/scripts/env-validator.sh`
- `ops/scripts/secrets-scanner.sh`
- `ops/scripts/preflight.sh`
- `ops/scripts/cpanel-package.sh`
- `vendor/bin/phpstan`, `vendor/bin/pint`, `bun audit`

## Methodology

For each area:

1. **Run scan suite** (`run-full-scan.sh` + `phpstan` + `bun audit` + `pint`)
2. **Extract findings** through the cPanel-no-SSH lens; delta against the March report
   and the two fix-branch commit lists so already-fixed items aren't re-reported
3. **Fix each finding** with the smallest viable change; add regression test where possible
4. **Re-run scan suite** for that area — second run is the proof of zero, not a courtesy
5. **Run CI-equivalent locally** (`composer test`, `bun test`, lint, typecheck)
6. **Open PR** with finding-by-finding before/after evidence in the body
7. **Merge → next area**

### Finding record format

Every finding has, at minimum:

- **ID** (`CP-001`, `CP-002`, …)
- **Severity** (Critical / High / Medium / Low / Info)
- **Area** (Backend / Pipeline / Frontend / Ops)
- **File:line** + short reproduction
- **Why it breaks cPanel deploy** (explicit)
- **Fix** (concrete diff or command)
- **Verification** (test, command, or manual step that proves it's gone)

## Per-area audit checklist

### Area 1 — Backend (Laravel 12 + Filament)  ← `fix/audit-2026-06-23-backend`

| # | Check | Status |
|---|-------|--------|
| 1.1 | Browser bootstrap exists & runs `key:generate` + `migrate` without terminal (`ops/bootstrap/`) | verify |
| 1.2 | Updater triggers `migrate`, `config:cache`, `route:cache`, `view:cache`, `optimize` post-install (no terminal) | verify |
| 1.3 | **Public** API routes have `throttle` (auth/admin do; public was original HIGH-001) | likely open |
| 1.4 | `PUBLIC_DISK_ROOT` wired into `public` disk config + respected by **Filament** uploads (Filament wants `storage:link`) | verify |
| 1.5 | Session/cache/queue drivers = `database` (no Redis on shared hosting) + migrations for those tables exist | verify |
| 1.6 | Scheduled tasks register correctly for cPanel cron `schedule:run` (no Supervisor) | verify |
| 1.7 | Queued jobs (wp-import media import) degrade gracefully under cron `queue:work --stop-when-empty` | verify |
| 1.8 | **Timezone is UTC** → should be `Asia/Makassar` (WITA). Affects scheduled publish, jadwal sidang, visitor stats | **finding** |
| 1.9 | `LOG_CHANNEL=single` with no rotation/size-cap → disk-fill risk on shared hosting | verify |
| 1.10 | Filament assets re-published on Filament version bumps (real incident per changelog) | verify |
| 1.11 | `APP_DEBUG=false`, Sanctum expiry, role middleware still in place (re-verify post-merge) | verify |
| 1.12 | No SQLite-only pragmas leak into production MySQL migrations | verify |

### Area 2 — Release/updater pipeline  ← `fix/audit-2026-06-23-pipeline`
*(the only deploy path — highest scrutiny; ordered second so backend fixes ride through a trustworthy pipeline)*

| # | Check | Status |
|---|-------|--------|
| 2.1 | `release.yml` test-gate actually blocks packaging when backend/frontend tests fail | verify |
| 2.2 | Package excludes `.env`, `storage/`, `public/storage`, `.git`, `node_modules`, test dirs — forbidden-file scan catches all | verify |
| 2.3 | **Committed release artifacts in repo root** (`web-cms-1.1.0.tar.gz` 556MB, `.zip` 576MB, older v1.0.0 tar/zip) — accidental, bloat repo + risk re-packaging | **finding** |
| 2.4 | `manifest.json` structure/version/file-list validated by updater before install | verify |
| 2.5 | cPanel updater driver: staging → backup → atomic copy → smoke-check → rollback path is sound | verify |
| 2.6 | Updater copy rules preserve `.env`, `storage/`, `public/storage` (verify in actual driver code) | verify |
| 2.7 | Shell-injection allowlist on `UPDATER_BACKUP_COMMAND` / `UPDATER_NODE_RESTART_COMMAND` complete | verify |
| 2.8 | Version normalization: `VERSION` file ↔ manifest ↔ updater compare logic consistent | verify |
| 2.9 | Empty `UPDATER_NODE_RESTART_COMMAND` → UI clearly tells admin to restart Node app manually | verify |
| 2.10 | Private-repo token flow works (recent test added) | verify |
| 2.11 | Dry-run install of built package into clean staging dir actually boots | verify |

### Area 3 — Frontend (Next.js 16 standalone)  ← `fix/audit-2026-06-23-frontend`

| # | Check | Status |
|---|-------|--------|
| 3.1 | Standalone build emits `.next/standalone/server.js`; cPanel Node app `server.js` path matches deploy doc | verify |
| 3.2 | Env split correct: `NEXT_PUBLIC_*` (build-time public URL) vs server-side secret (`BACKEND_API_SHARED_SECRET` not prefixed) | verify |
| 3.3 | CSP `connect-src` correctly appends backend origin from env | verified OK |
| 3.4 | `images.unoptimized: true` appropriate for cPanel; `remotePatterns` includes prod storage host | verified OK |
| 3.5 | Stray runtimes: `@honcho-ai/sdk` / InsForge SDK in deps — verify nothing calls out to unprovisioned services at boot | verify |
| 3.6 | Lockfile committed; CI uses frozen lockfile; `bun.lock`/`package-lock.json` not both shipped confusingly | verify |
| 3.7 | `bun run build` + `lint` + `typecheck` + `test` all green | verify |
| 3.8 | Standalone server boots locally and serves `/` + `/berita` | verify |

### Area 4 — Ops & deploy docs  ← `fix/audit-2026-06-23-ops-docs`

| # | Check | Status |
|---|-------|--------|
| 4.1 | `DEPLOYMENT.md` vs `CPANEL_DEPLOYMENT.md` — no contradictions (they overlap) | verify |
| 4.2 | `ops/cpanel.env.template` documents **every** env var the code reads (missing var = silent breakage) | verify |
| 4.3 | `/api/v1/health` smoke-check endpoint actually exists | verify |
| 4.4 | Cron entries use correct PHP path; both `schedule:run` and `queue:work --stop-when-empty` documented | verify |
| 4.5 | Rollback procedure achievable via File Manager only (no SSH) | verify |
| 4.6 | `testsprite_tests/`, `.playwright-mcp/` (153 entries), build caches not packaged into releases | verify |

## Branching & PR strategy

Matches the existing convention (`fix/audit-YYYY-MM-DD-<scope>`). One branch per area,
in execution order:

```
fix/audit-2026-06-23-backend      ← Area 1
fix/audit-2026-06-23-pipeline     ← Area 2 (only deploy path)
fix/audit-2026-06-23-frontend     ← Area 3
fix/audit-2026-06-23-ops-docs     ← Area 4
```

Each branch merges to `master` via PR after passing its gate. `release.yml` then builds
the versioned package that the updater ships. `master` is never touched directly.

## Verification gates

| Gate | What proves it passes | Blocks ship? |
|------|----------------------|--------------|
| G1 — Scan suite clean | `run-full-scan.sh` exits 0; `phpstan` 0 errors; `bun audit` 0 high/critical | yes |
| G2 — Test suites green | Backend `php artisan test` + frontend `bun run test` both pass | yes |
| G3 — Build green | `bun run build` standalone + `bun run lint` + `bun run typecheck` | yes |
| G4 — Package builds | `release.yml` (or local `cpanel-package.sh`) produces tar.gz + sha256 + manifest | yes |
| G5 — **Dry-run install boots** | Extract package into clean staging dir, `php artisan serve`, hit `/api/v1/health` → 200; run frontend standalone, hit `/` → 200 | yes |
| G6 — Smoke checklist | `DEPLOYMENT.md` post-deploy smoke checks all green | advisory |

G5 is the kill-switch that catches "works in dev but the release package is broken" —
the failure mode that bites on cPanel with no SSH to debug.

## Definition of done

When all four areas merge and G1–G5 are green:

- `VERSION` bumped → triggers `release.yml` → release package published
- CHANGELOG entry added (`## [1.2.0] - 2026-06-23 — Production-readiness audit`)
- In-app updater on the cPanel host can install `1.2.0` with zero manual terminal steps
- Scan suite re-run from clean clone = zero findings

## Out of scope

To keep this focused on the cPanel-no-SSH lens:

- **Performance tuning** beyond "doesn't crash shared hosting" (load testing, query micro-opt)
- **Accessibility / WCAG audit** (separate concern, prior scan covered it)
- **InsForge backend migration** — the `@insforge/sdk` in deps is checked for *not breaking boot*, not for *actually using* InsForge
- **VPS deployment** (`ops/apache`, `ops/systemd`, `ops/supervisor`) — explicitly outside cPanel scope per `DEPLOYMENT.md`
- **Re-architecture** — refactor proposals get logged as follow-ups, not executed in this audit

## Risks & mitigations

| Risk | Mitigation |
|------|------------|
| "Zero findings" takes a week+ as scope expands | Lens is strict: must relate to cPanel-no-SSH deploy. Anything else → logged, not fixed. |
| A fix in Area 1 needs a corresponding release-package change (Area 2) | Pipeline is ordered 2nd; if Area 1 surfaces a packaging need, carry it forward explicitly. |
| Dry-run install (G5) can't perfectly mimic cPanel's Apache+suPHP | Replicate the *constraints* (no symlink, `PUBLIC_DISK_ROOT`, database drivers), not the exact runtime. Documented as a known gap. |
| Removing the 556MB committed artifacts (2.3) rewrites git history | **No history rewrite.** `.gitignore` + `git rm --cached` only. Repo stays shallow-clone-friendly; size shrinks on next clone. |

## Execution order rationale

1. **Backend first** — confirm the codebase itself is sound before trusting anything to ride through the pipeline.
2. **Pipeline second** — it's the only deploy path, so it must be trustworthy before frontend/ops fixes depend on it.
3. **Frontend third** — depends on the pipeline being able to ship a Node-app release.
4. **Ops/docs last** — documents the final state; benefits from everything upstream being locked.

## Next step

Invoke the `writing-plans` skill to convert this design into a detailed, sequenced
implementation plan with per-task verification steps.
