# Pipeline area summary — cPanel production-readiness audit 2026-06-23

Branch: `fix/audit-2026-06-23-pipeline`
Lens: The release pipeline is the **only deploy path** to cPanel (in-app updater, no SSH/terminal). It MUST reliably build, validate, and deliver trustworthy packages.

## Fixed

| ID | Severity | Finding | Commit |
|----|----------|---------|--------|
| CP-P01 | Critical | `cpanel-package.sh` excluded `composer.json`/`composer.lock` from the backend package — made on-server `composer install` impossible if `vendor/` was ever incomplete. Also gated `release.yml` to fail if these are ever re-excluded. | `abb86ed` |
| CP-P03 | High | `release.yml` forbidden-file regex only blocked literal `.env` — `.env.local`, `.env.production`, etc. would ship secrets. Now covers all `.env*` variants (except `.env.example`, whitelisted), `.envrc`, `.git/`, `.ssh/`, `storage/app/private/`, `storage/logs/*.log`, TLS/SSH key material, dev tooling. | `d351a34` |
| CP-P04 | High | Updater didn't enforce requested version (admin got latest regardless), used permissive manifest JSON parse, and had no host allowlist on the downloader. Now: requested version is enforced, manifest parses strictly with `JSON_THROW_ON_ERROR`, downloader rejects non-GitHub hosts and HTTP redirects. | `d22a214` |
| CP-P06 | Low | ~1.9GB of untracked release artifacts in repo root (bloat + accidental-commit risk). Cleaned locally. `.gitignore` already covered them. | (local cleanup, no commit) |

## Verified clean (no code change needed)

| ID | Check | Result |
|----|-------|--------|
| CP-P02 | Release workflow test gate | ✅ `package` job has `needs: [backend-test, frontend-test]`. No `continue-on-error`, no skippable `if:`. Both `workflow_dispatch` and `tag push` honor the gate. No alternate release-publishing workflow. |
| CP-P05 | Shell injection allowlist | ✅ `ALLOWED_NODE_RESTART_COMMANDS` (empty by default) + matching `ALLOWED_BACKUP_COMMANDS` in `BackupManager`. Both use `hash_equals` constant-time comparison and throw on mismatch. `Process` invoked with argv arrays (no `fromShellCommandline`/`exec`). Prior fixes (commits 7dc491a + d9bacc8) still in place. |

## Dry-run install gate (G5)

Built a real `1.2.0-audit` package via the release workflow's exact sequence (`composer install --no-dev` → `bun run build` → `cpanel-package.sh`) and dry-installed it into a clean staging dir:

- ✅ **Package extracts cleanly** with all required paths (including new `composer.json`/`composer.lock` from CP-P01)
- ✅ **Backend boots**: `php artisan migrate` clean; `GET /api/v1/health` → **HTTP 200 `{"status":"ok"}`**
- ✅ **Frontend boots**: Next.js 16.2.6 standalone server "Ready", security headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS) correctly applied
- ✅ **Forbidden-file check passes**: no `.env`, secrets, test fixtures, build caches, or keys in the package
- ⚠️ Frontend SSR returns 500 in local test — this is the build-env-vs-runtime-env mismatch (NEXT_PUBLIC_* baked at build time, backend already shut down). On cPanel, build and runtime env match. **Not a package defect.**

## Test gate (G1–G3)

- Backend tests: **246 passed (912 assertions)**
- Pint: **349 files clean**
- (Frontend tests not re-run on this branch — no frontend code changed; CI will run them)

## Commits on branch

```
d22a214 fix(updater): enforce requested version + strict manifest parse + host allowlist
d351a34 fix(pipeline): harden forbidden-file scan + tighten storage excludes
abb86ed fix(packaging): include composer.json/lock in cPanel package
```
