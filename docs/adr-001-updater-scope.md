# ADR-001: Updater Subsystem Scope

**Date:** 2026-08-13
**Status:** Proposal — decision pending operator evaluation

## Context

The Updater subsystem (`backend/app/Services/Updater/`) is ~13,000 LOC across V1 + V2 — roughly 45% of the backend application code. It implements self-deployment cutover from signed GitHub releases to cPanel shared hosting, with atomic tree swaps, journaling, nonce authorities, fault injection, and phase locking.

The five largest files alone total ~4,000 LOC:

| File | Lines |
|------|-------|
| `V2/BootstrapService.php` | 1,042 |
| `V2/NonceAuthority.php` | 991 |
| `V2/FrontendOperationService.php` | 938 |
| `V2/Phases/StagePhase.php` | 760 |
| `V2/Phases/ReconcilePhase.php` | 720 |

This complexity is load-bearing (the system is deployed to production) but disproportionate for a single-tenant cPanel site. The trust surface is large: filesystem operations, `exec()`, GitHub PAT, Symfony `Process`.

## Options

### Option A — Keep V2 as-is (status quo)

**Pros:**
- Zero risk of regression
- Existing test coverage stays intact
- Operator workflow unchanged

**Cons:**
- 13,000 LOC of deployment code in the application
- Every codebase explorer, agent, or developer must context-switch around it
- Maintenance burden: any Laravel/PHP upgrade requires verifying updater compatibility
- Large attack surface in production

### Option B — Replace V2 with git-pull deploy

**Prerequisite:** cPanel shell access allows `git pull` (verify with operator).

**Approach:**
1. Operator SSHes to cPanel, runs `git fetch && git checkout <tag>`
2. `php artisan migrate --force && php artisan config:cache && php artisan route:cache`
3. `queue:restart` to pick up new code
4. Frontend: `bun run build:cpanel` on a CI/build machine, upload the `.next/standalone` artifact via SCP/rsync

**Pros:**
- Eliminates ~13,000 LOC
- Standard GitOps workflow, familiar to any developer
- No `exec()`, no tar verification, no nonce authority
- Rollback is `git checkout <previous-tag>`

**Cons:**
- Requires cPanel shell/SSH access (may not be available on all shared hosting tiers)
- Frontend deploy requires a separate build step (current updater handles frontend tree swap)
- Loses Filament UI integration for one-click deploy (operator runs commands manually)
- No atomic cutover (brief window during `git pull` + `migrate`)

### Option C — Extract V2 into a separate package

**Approach:**
1. Move `Updater/` to a `web-cms/updater` Composer package
2. CMS depends on `web-cms/updater` via Composer
3. Updater has its own test suite, its own release cycle

**Pros:**
- CMS core drops from ~29,000 LOC to ~16,000 LOC
- Updater complexity is isolated and versioned independently
- CMS codebase becomes navigable
- Other projects could reuse the updater

**Cons:**
- Extraction effort: composer.json, namespacing, service provider, config publishing
- Cross-package coupling: updater touches `Post`, `MediaFile`, Filament pages
- Adds a package dependency that must be maintained
- Doesn't reduce the updater's own complexity, just moves it

## Recommendation

**Investigate Option B first.** If cPanel SSH access is available, a git-pull deploy script (50-100 lines of bash) replaces 13,000 lines of PHP. The frontend can be built on a CI runner and rsynced.

If Option B is blocked (no SSH, no git on cPanel), fall back to Option C (extract to package) to at least slim the CMS core.

Default to Option A only if both B and C are blocked.

## Next steps

1. **Operator:** confirm whether cPanel hosting plan includes SSH/terminal access.
2. If SSH available: prototype a git-pull deploy script, test on staging.
3. If SSH unavailable: scope the Option C extraction (which classes touch which App\Models).
4. Record decision here once made.
