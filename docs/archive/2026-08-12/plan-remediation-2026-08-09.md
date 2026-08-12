# Plan: Remediate 2026-08-09 Audit Findings

**Drafted:** 2026-08-09
**Based on:** `docs/audit-2026-08-09/findings.md` (AUD-01…12)
**Branch/HEAD:** `master` @ `2bd35e6`
**Status:** PLAN ONLY — awaiting approval. No code changes until confirmed.

## Objective
Resolve all 12 audit findings, ordered by risk × dependency. Outcome: every finding marked **verified-fixed** in a follow-up audit, full backend+frontend suites green, dependency audits clean, live headers re-captured showing CSP tightened and `x-powered-by` gone.

## Affected Areas
**Backend (`backend/`)**
- `app/Support/Integrations/RssSyncService.php` — SSRF validation (AUD-02/04)
- `app/Support/Integrations/SippSyncService.php` — redirect re-validation (AUD-04)
- `app/Http/Controllers/Api/V1/Admin/WordPressImportController.php` — extract shared validator (AUD-04)
- `app/Http/Controllers/Api/V1/Admin/MenuController.php` — reject self-parent (AUD-06)
- **NEW** `app/Support/Net/SafeOutboundUrl.php` — shared SSRF guard (extracted from WP-import)
- `config/cors.php`, `config/session.php` — no code change; verify deploy values
- `phpunit.xml` — memory ini (AUD-05)
- `phpstan.neon` — baseline/level (AUD-10)
- `composer.json` / `composer.lock` — `league/commonmark` bump (AUD-09)

**Frontend (`frontend/`)**
- `next.config.ts` — CSP tightening (AUD-07)
- `src/app/` — favicon route (AUD-11)
- `package.json` / `bun.lock` — Next.js ≥16.2.11 (AUD-03)

**Operator / not code (this plan documents, user executes)**
- AUD-01: secret rotation + env restructure (cPanel UI / password manager)
- AUD-08: `expose_php = Off` (cPanel PHP config / LiteSpeed)
- AUD-12: dev-tooling note (no fix)

## Phases (ordered by risk × dependency)

### Phase 1 — Code security fixes (AUD-02, AUD-04, AUD-06)  [code + tests]
Highest-risk *code* fixes. Self-contained, testable in isolation.

**1.1 Extract `App\Support\Net\SafeOutboundUrl` (shared SSRF guard).**
Promote `WordPressImportController::validateImportBaseUrl()` into a reusable, pure validator. Keep the existing policy (scheme `http|https`, reject `localhost`/`.local`, `gethostbynamel`, `FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE`) and add:
- configurable HTTPS requirement (RSS/SIPP may keep http, WP-import keeps both),
- return resolved addresses so callers can compare redirect targets without re-resolving.

**1.2 Harden `RssSyncService::sync()` (AUD-02/04).**
- Validate every `$url` via `SafeOutboundUrl` before `Http::get`.
- `->withOptions(['allow_redirects' => false])` on the request; treat 3xx as a sync error (RSS sources are trusted, non-redirecting feeds).
- Add `validateUrl()` at `SiteSettings` save time too (defense in depth — `Filament/Pages/SiteSettings.php:199` `rss_sources` KeyValue).

**1.3 Harden `SippSyncService` (AUD-04).**
- Keep the existing host-equality check (`SippSyncService.php:41-42`).
- Add `->withOptions(['allow_redirects' => false])` to both `Http::get` calls (`:67`, `:296`) and the `->asForm()->post()` at `:865`; 3xx → throw, since the SIPP host is a fixed configured domain.

**1.4 Refactor `WordPressImportController` to use `SafeOutboundUrl` (AUD-04).**
- Replace the private `validateImportBaseUrl` with the shared guard.
- Add `->withOptions(['allow_redirects' => false])` to the importer's outbound fetches, or re-validate each redirect hop via the same guard.

**1.5 Reject menu self-parenting (AUD-06).**
- In `MenuController::reorder()` validation: add `'items.*.parent_id' => ['nullable', 'integer', 'exists:menus,id', ...]` plus a `Rule::notIn` closure / explicit check `parent_id !== id` per item before the transaction.
- Add a regression test: self-parent → 422, nested reorder still → 200.

**Tests:** extend existing suites (`RssSyncService`, `SippSyncService`, `WordPressImportController`, `MenuController`); add self-parent rejection + redirect-reject cases. Target: no new risky tests.

### Phase 2 — Dependency upgrades (AUD-03, AUD-09)  [deps + verify]
**2.1 Next.js ≥16.2.11 (AUD-03).**
- `cd frontend && bunx npm-check-updates -u next` (or edit `package.json` to `^16.2.11`), `bun install`.
- `bun run build` — verify the webpack/cPanel path compiles.
- Confirm `bun.lock` resolves `next@16.2.11`+; check optional `@next/swc-linux-*` native packages present for the Linux cPanel target.

**2.2 `league/commonmark` (AUD-09).**
- `cd backend && composer update league/commonmark --with-dependencies` — requires a released `>=2.9.0` (check packagist first; if none, this is **deferred**, document the wait).
- `composer audit --locked` must be clean.

### Phase 3 — Config / headers hardening (AUD-07, AUD-08)  [source + operator]
**3.1 CSP tightening (AUD-07) — source.**
- `frontend/next.config.ts:24,33-34`: gate `http://localhost:8000` / `127.0.0.1:8000` behind `!IS_PRODUCTION`; keep `'self'` + backend origin always.
- For `'unsafe-inline'`: attempt nonce/hash policy for the Next.js build first; if the build emits inline scripts that can't be nonced without ejecting, leave a tracked TODO and downgrade the finding rather than ship a broken CSP. Assess per-route inline scripts.

**3.2 `x-powered-by` removal (AUD-08) — operator.**
- Document the cPanel step: set `expose_php = Off` in the MultiPHP INI, or strip via LiteSpeed headers. Not a code change; verified by live header recapture.

### Phase 4 — Developer-experience / test hygiene (AUD-05, AUD-10)  [config]
**4.1 Fix local test suite (AUD-05).**
- `phpunit.xml`: add `<ini name="memory_limit" value="1G"/>` (matches CI `backend.yml:99`).
- Update `Agents.md` dev commands to note the local `PUBLIC_DISK_ROOT` requirement, OR add a `.env.testing` / `phpunit.xml` env override that sets `PUBLIC_DISK_ROOT=<storage/framework/testing/disks/public>` so Filament FileUpload resolves locally out of the box.

**4.2 PHPStan baseline (AUD-10).**
- Generate a baseline: `vendor/bin/phpstan analyse --memory-limit=1G --generate-baseline phpstan-baseline.neon`, reference it in `phpstan.neon`.
- Optionally add to CI (`backend.yml`) at the current level so new errors fail the build. No manual error fixing in this phase — containment only.

### Phase 5 — Polish (AUD-11, AUD-12)  [trivial]
**5.1 Favicon (AUD-11).** Add `frontend/src/app/icon.{ico,png}` (Next.js app-router metadata route) or a static `favicon.ico`.
**5.2 Dev stability (AUD-12).** Document: for long QA sessions prefer `next start` after `bun run build`, or `bun run dev --webpack`. No code change.

### Phase 6 — AUD-01 operator checklist (documented; user executes)
Not a code phase — a rotation + env-restructure runbook. This plan produces the runbook; execution is operator work.

- Rotate: `UPDATER_GITHUB_TOKEN`, `API_SHARED_SECRET`, `API_BUILD_SHARED_SECRET`, `HONCHO_API_KEY`, MySQL `pntanahf_web-cms` password. Treat all current values as compromised-by-proximity.
- Build a real local dev env: `APP_ENV=local`, `APP_URL=http://localhost:8000`, `DB_CONNECTION=sqlite`, `UPDATER_ENABLED=false`, `FRONTEND_URL=http://localhost:3000`, `SESSION_DOMAIN=localhost`, `SESSION_SECURE_COOKIE=false`, local `PUBLIC_DISK_ROOT`.
- Move prod secrets to the cPanel env-var UI / a password manager; remove plaintext from repo dirs.
- Add a CI secret-scan step (gitleaks) guarding `github_pat_`, `HONCHO_API_KEY`, `SHARED_SECRET`.

## Verification (per phase)
- **Phase 1:** new unit/feature tests pass; `composer audit` unaffected; manually replay the audit's curl reorder/SSRF probes → now 422/blocked.
- **Phase 2:** `composer audit --locked` clean; `bun run build` + `bun run test` green; `bun.lock` shows patched versions.
- **Phase 3:** `bun run build` green; **live header recapture** on `test.pn-tanahgrogot.go.id` shows no localhost origins (and nonce CSP if shipped); `api.pn-tanahgrogot.go.id` shows no `x-powered-by`.
- **Phase 4:** plain `php artisan test` (no env overrides) → all green; PHPStan reports 0 new errors over baseline.
- **Phase 5:** homepage console shows no favicon 404.
- **Phase 6:** local `git ls-files | xargs grep -l "<old-secret>"` empty; dev `bun run dev` no longer hits prod; secret-scan CI step green.
- **All:** final full backend (`php -d memory_limit=1G vendor/bin/phpunit`) + frontend (`bun run test`) runs captured in a remediation completion note.

## Notes / Constraints
- **Order matters:** Phase 1 before 2 (security > deps); Phase 3.2 (AUD-08) and Phase 6 (AUD-01) need operator access to cPanel — can run in parallel with code phases but verified separately.
- **No prod destructive actions.** All live checks are read-only (`curl -I`). Secret rotation happens on the server by the operator, not from this workstation.
- **AUD-01 is the only Critical** but it's operator work; the code phases (1–5) are what this plan implements directly.
- **AUD-09 may be deferred** if no patched `commonmark` release exists yet — verify packagist before scheduling.
- **AUD-07 `'unsafe-inline'`** is hard to remove safely on Next.js without nonces; may remain a documented accepted-risk rather than a forced change.
- Each finding gets an **atomic commit** with the test proving the fix, mapped to its AUD id.

## Out of Scope
- Network/OS hardening below cPanel (host-provider).
- Full `vendor/` / `node_modules/` source review.
- Volume/DoS load testing.
- Re-architecting the signed-read HMAC protocol.
- Any change to production data.

## Progress
- ✅ Phase 1 — code security (AUD-02/04/06): `SafeOutboundUrl` guard + RSS/SIPP/WP-import hardening + menu self-parent rejection. Committed `39852ba`…`(fix(security): SSRF hardening…)`. 82 tests/389 assertions green.
- ✅ Phase 2 — deps (AUD-03/09): next `^16.2.12` (resolved 16.3.0), commonmark 2.9.0; `composer audit --locked` clean; frontend build + 214 tests green. Commit `(build(deps): upgrade next…)`.
- ✅ Phase 3 — headers (AUD-07): CSP localhost origins gated behind `!IS_PRODUCTION`; `'unsafe-inline'` documented accepted-risk. Commit `(fix(security): drop localhost origins…)`. AUD-08 → runbook pointer in AUD-01 doc (cPanel `expose_php=Off`), operator step.
- ✅ Phase 4 — DX/tests (AUD-05/10): `phpunit.xml` memory 1G + `PUBLIC_DISK_ROOT` overrides → plain `php artisan test` = 782 passed/0 failures; phpstan baseline regenerated → 0 errors. Commit `(test: fix local suite…)`.
- ✅ Phase 5 — polish (AUD-11): favicon via metadata icon. AUD-12 → documented (use `next start`/webpack for long dev sessions).
- ✅ Phase 6 — AUD-01: runbook written (`docs/audit-2026-08-09/remediation/aud-01-secrets-runbook.md`) + Gitleaks CI step added to both workflows. **Operator must execute the rotation** — not code.
- 🔄 Final regression in progress.
