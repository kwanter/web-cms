# ADR-001: Updater Subsystem Scope

**Date:** 2026-08-13
**Status:** Accepted — Option C selected (2026-08-13). Operator confirmed no cPanel SSH access.
Re-confirmed Option C 2026-08-15 (round-6); extraction executed — code now at packages/updater as web-cms/updater, backend suite gates it.
Size ratchet: backend/tests/Unit/Updater/UpdaterLocRatchetTest.php (2026-08-21, baseline 12,955 LOC).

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

**Selected: Option C — Extract V2 into a separate Composer package.**

Operator confirmed (2026-08-13) that the cPanel hosting plan does not include
SSH/terminal access, which blocks Option B (git-pull deploy). Option C
isolates the updater complexity in its own package while keeping the CMS core
navigable (~16K LOC instead of ~29K).

### Next steps for Option C

1. Scope which `Updater/` classes touch `App\Models\{Post,MediaFile,User}`
   and Filament pages — these are the coupling points that must be severed
   or abstracted via interfaces.
2. Create `web-cms/updater` Composer package with its own service provider,
   config publishing, and test suite.
3. Register the package in the CMS `composer.json` as a dependency.
4. Gate behind `UPDATER_ENABLED` env var as before — the package is inert
   unless explicitly enabled.

### Effort estimate
~1-2 days for the extraction. Not blocking — the updater works correctly
today. Schedule as a dedicated effort when there's capacity for full
deploy-pipeline testing.

## Next steps

1. **Done (2026-08-13):** Operator confirmed no SSH access → Option C selected.
2. **Done (2026-08-15):** Scope the extraction: identify which classes touch which `App\Models` and Filament pages.
3. **Done (2026-08-15):** Create `web-cms/updater` package structure.
4. Full deploy-pipeline testing before cutover.
5. **Done (2026-09-19):** Updater seam extraction — updater internals depend only on `Contracts` ports; App implements them; package ships fail-fast defaults.

---

## Re-evaluation trigger (added 2026-08-21)

Re-evaluate Option B (git-pull deploy, deletes the whole subsystem) when either:
- the cPanel plan is renewed or changed — ask the host whether SSH/git access is
  available on any tier before renewing; or
- a second deployment target appears that has shell access.

Until then the package stays sealed: no features, no file-splitting refactors
(see `packages/updater/src/README.md` dependency map).

---

**2026-09-19 — next-step #5 (updater seam extraction) complete** (updater
internals depend only on `Contracts` ports; App implements them; package ships
fail-fast defaults).
