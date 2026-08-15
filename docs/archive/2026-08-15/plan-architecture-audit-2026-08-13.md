# Plan: Architecture Audit Remediation — 2026-08-13

## Objective

Address the 6 findings from the architecture audit. Each finding has concrete
solutions with effort estimates, affected files, risks, and verification steps.

**Key correction from audit**: Three of the five "persistent security findings"
(AUD-02 RSS SSRF, AUD-04 redirect SSRF, AUD-03 Next.js version) are **already
fixed in the current codebase**. `SafeOutboundUrl` guards all four outbound-fetch
integrations; `next@16.3.0` exceeds the advisory threshold; CSP localhost origins
are now gated behind `IS_PRODUCTION`. The audit findings document is stale —
finding #5 is reclassified from "fix security issues" to "update stale audit
documentation + close the remaining two items."

---

## Affected Areas

| Area | Finding |
|------|---------|
| `backend/app/Services/Updater/` | F1 — Updater over-engineering |
| `backend/app/Services/Scan/`, `app/Support/Scan/`, `app/Exceptions/ScanException.php`, `app/Console/Commands/ProjectScanCommand.php` | F2 — Embedded scan subsystem |
| `AGENTS.md`, `docs/` | F3 — Stale architecture documentation |
| `backend/phpstan.neon`, `phpstan-baseline.neon`, `.github/workflows/backend.yml` | F4 — Static analysis debt |
| `docs/audit-2026-08-09/findings.md`, `backend/config/app.php` or server PHP config, `frontend/next.config.ts` | F5 — Stale audit tracking + 2 remaining security items |
| Repo root `plan-*.md` files, `CLAUDE.md`, `CLAUDE.original.md`, tool config dirs | F6 — Documentation sprawl |

---

## Steps

### F1 — Updater subsystem: scope reduction decision

**Problem**: 55 files / ~7,500 LOC (~25% of backend app code) for a single-tenant
cPanel self-deployment system. Files over 500 LOC: BootstrapService (1,042),
NonceAuthority (991), FrontendOperationService (938), StagePhase (760),
ReconcilePhase (720).

**This plan does NOT propose deleting the updater.** The subsystem is wired into
Filament, routes, scheduler, and production operations. A wrong move bricks
the deploy pipeline. Instead:

#### F1a — Document the updater boundary (quick win, 1 hour)

1. Add a section to `AGENTS.md` listing the updater as a **sealed subsystem**:
   no new features without explicit justification, no file-splitting refactors
   without full deploy-pipeline testing.
2. Add a `backend/app/Services/Updater/README.md` with: dependency map (which
   V2 classes call which), the V1/V2 coexistence contract, and the test
   coverage map (which test files exercise which phase).
3. Add size-gate comment headers to the 5 largest files marking them as
   "load-bearing — do not split without integration test coverage."

#### F1b — Evaluate simpler deploy alternative (decision, not code)

1. Write a short ADR (`docs/adr-001-updater-scope.md`) comparing:
   - **Option A**: Keep V2 as-is (status quo).
   - **Option B**: Replace V2 with git-pull deploy (git fetch + checkout tag +
     artisan migrate + cache clear + queue restart). Viable if cPanel shell
     access allows git.
   - **Option C**: Extract V2 into a separate `web-cms/updater` package, slimming
     the CMS core by 7,500 LOC.
2. **Decision gate**: if Option B is viable, it eliminates the entire V2
   subsystem. If not, Option C isolates the complexity. Default to Option A
   only if B and C are both blocked.
3. No code changes in this step — decision only.

**Risk**: None from F1a. F1b is analysis-only.
**Verification**: F1a — review by operator who has run a cutover. F1b —
ADR reviewed and decision recorded.

---

### F2 — Remove embedded Scan subsystem (quick win)

**Problem**: 4 services (~1,800 LOC) + 2 support classes + 1 exception + 1
console command implementing a custom security/dependency/config scanner inside
the production app. Duplicates `composer audit`, PHPStan, gitleaks, Dependabot.
Only reachable via `php artisan project:scan`. No other code references it.

**Verified safe to remove**: `grep` confirms zero external references outside
the scan subsystem itself. `ProjectScanCommand.php` is the only consumer.

#### Steps

1. **Backend** — delete:
   - `backend/app/Services/Scan/` (4 files)
   - `backend/app/Support/Scan/` (2 files: `EnvFileParser.php`, `FindingsLedger.php`)
   - `backend/app/Exceptions/ScanException.php`
   - `backend/app/Console/Commands/ProjectScanCommand.php`
2. **Frontend** — delete:
   - `frontend/src/lib/scan/` (4 files: `api-health-checker.ts`,
     `bundle-analyzer.ts`, `security-scanner.ts`, `types.ts`)
   - `frontend/scripts/run-scan.ts`
3. Run `composer dump-autoload` + `php artisan test` (verify nothing breaks).
4. Run `bun run build` (verify frontend still builds).
5. Scan CI workflows for any `project:scan` references — remove if found.

**Risk**: Low — verified zero external dependencies. Test suite will confirm.
**Verification**: `php artisan test` passes, `bun run build` succeeds, no
references to `Scan\` in `app/` after deletion.

---

### F3 — Fix stale AGENTS.md and audit documentation

**Problem**: AGENTS.md claims Post taxonomy uses JSON columns with no
Category/Tag models. Reality: relational pivot tables exist, JSON columns
dropped, `BelongsToMany` relations in `Post.php`, `Category` and `Tag` models
exist. Every agent reading AGENTS.md gets wrong architectural constraints.

#### Steps

1. **AGENTS.md taxonomy section** — replace the "Post taxonomy is JSON columns"
   block with:
   ```
   ## Post taxonomy is relational (pivot tables)

   `Post` has `belongsToMany` relations to `Category` and `Tag` via `post_category`
   and `post_tag` pivot tables (migrations `2026_08_12_000001` through `000003`).
   The legacy `categories_json` / `tags_json` columns have been DROPPED.
   Taxonomy is synced via `Post::syncTaxonomy(array $categoryNames, array $tagNames)`.
   ```
2. **AGENTS.md "Three frontend API clients"** — still accurate, no change.
3. **AGENTS.md gotchas** — update the `league/commonmark` advisory mention if
   the version has been bumped; verify against current lockfile.
4. **`docs/audit-2026-08-09/findings.md`** — add a status-update section at top:
   ```
   ## Status Update — 2026-08-13
   - AUD-02 (RSS SSRF): CLOSED — SafeOutboundUrl guards all outbound fetches.
   - AUD-03 (Next.js): CLOSED — upgraded to 16.3.0.
   - AUD-04 (Redirect SSRF): CLOSED — allow_redirects: false via SafeOutboundUrl.
   - AUD-07 (CSP): PARTIALLY CLOSED — localhost origins gated behind IS_PRODUCTION.
     'unsafe-inline' for scripts remains (accepted-risk, documented TODO).
   - AUD-08 (PHP header): OPEN — requires server-level expose_php = Off.
   - AUD-09 (commonmark): verify version in lockfile, update or close.
   ```

**Risk**: None — documentation only.
**Verification**: Read the updated sections; verify no other stale claims in
AGENTS.md by spot-checking 3-4 claims against codebase.

---

### F4 — Ratchet PHPStan baseline into CI

**Problem**: 321 errors in 2,479-line baseline. PHPStan not run in CI. New
errors invisible.

#### Steps

1. Add PHPStan to CI in `.github/workflows/backend.yml`:
   ```yaml
   - name: PHPStan
     run: ./vendor/bin/phpstan analyse --memory-limit=1G
   ```
   This runs against the existing baseline — no new failures, just visibility.
2. Add a pre-push or pre-commit option in `ops/scripts/preflight.sh`:
   ```bash
   # Optional: run phpstan if installed
   [ -f vendor/bin/phpstan ] && ./vendor/bin/phpstan analyse --memory-limit=1G --no-progress || true
   ```
3. **Phase 2 (separate PR)**: Pick the top error cluster (Eloquent magic
   properties) and add `@property` annotations or typed accessors to models.
   Remove those lines from the baseline. Ratchet: baseline can only shrink.

**Risk**: Low for step 1 (baseline means zero new CI failures). Phase 2 is
incremental.
**Verification**: CI run passes with PHPStan step. Baseline line count
decreases over time.

---

### F5 — Close remaining 2 security items

**Problem**: AUD-08 (PHP version header) and the `'unsafe-inline'` script-src
CSP allowance remain open. AUD-02/03/04/07 are already fixed in code.

#### F5a — PHP version header (AUD-08)

**Problem**: `x-powered-by: PHP/8.3.31` exposed on API responses.
**Fix**: This is a server config, not application code. Options:
- cPanel MultiPHP INI Editor → set `expose_php = Off`
- LiteSpeed server config → strip header
- Application-level (fallback): add middleware to remove the header:
  ```php
  // bootstrap/app.php middleware
  $middleware->removeRequestMiddleware(\Illuminate\Http\Middleware\TrustProxies::class);
  ```
  Actually simpler: a 3-line middleware that unsets `X-Powered-By`.

**Steps**:
1. Create `backend/app/Http/Middleware/StripServerHeaders.php`:
   ```php
   public function handle(Request $request, Closure $next): Response
   {
       $response = $next($request);
       $response->headers->remove('X-Powered-By');
       return $response;
   }
   ```
2. Register globally in `bootstrap/app.php`.
3. Test: `curl -sI` no longer shows `x-powered-by`.

#### F5b — CSP `unsafe-inline` for scripts (AUD-07 remainder)

**Problem**: `script-src 'self' 'unsafe-inline'` in production CSP. Next.js
injects inline bootstrap scripts.

**Note**: `next.config.ts` already has a documented TODO for this with
accepted-risk reasoning. The fix requires either:
- Next.js nonce-based CSP (complex, needs custom server.js changes)
- Or accepting the current state (documented, low risk without a separate
  injection primitive)

**Decision**: Leave as accepted-risk with the existing TODO. Revisit if/when
Next.js 16 adds built-in nonce support. No code change needed — the rationale
is already documented in `next.config.ts:37-39`.

**Risk**: F5a — none. F5b — no change, documented accepted-risk.
**Verification**: F5a — `curl -sI` against local dev server confirms header
removed. F5b — no action, already documented.

---

### F6 — Clean up documentation and plan-file sprawl

**Problem**: 7 root-level plan files, 6 audit directories, ~50 plan/spec files
under docs/, `CLAUDE.md` + `CLAUDE.original.md`, competing tool config dirs.

#### Steps

1. **Archive completed plan files** to `docs/archive/2026-08-13/`:
   - `plan.md` (597 lines — appears to be the mobile menu plan, likely done)
   - `plan-r4-*.md` (3 files — R4 round complete)
   - `plan-r5-2026-08-12.md` (R5 round complete)
   - `plan-remediation-2026-08-12*.md` (2 files — remediation complete)
   - Keep this plan (`plan-architecture-audit-2026-08-13.md`) at root until done.
2. **Remove `CLAUDE.original.md`** — it's a backup of a file that was
   superseded by `CLAUDE.md`. Verify no references to it first.
3. **Consolidate instruction files**: AGENTS.md is the canonical instruction
   file (referenced by the tool ecosystem). Add a note at top of `CLAUDE.md`
   pointing to `AGENTS.md` as the source of truth, or merge their unique
   content into AGENTS.md and delete CLAUDE.md.
4. **Do NOT touch tool-managed dirs** (`.claude/`, `.kilocode/`, etc.) —
   per AGENTS.md these are tool-managed.

**Risk**: Low — moving files to archive is reversible. Removing
`CLAUDE.original.md` is safe (it's a backup). Consolidating CLAUDE.md needs
careful content diff.
**Verification**: `ls *.md` at repo root shows only active files.
`docs/INDEX.md` updated to reflect new archive location.

---

## Notes / Constraints

- **F1 is intentionally conservative.** The updater is load-bearing in
  production. No code changes proposed — only documentation and a decision ADR.
- **F2 is the highest-value quick win**: ~2,000 LOC deleted, zero external
  dependencies, immediate simplification.
- **F3 is the highest-risk-to-ignore**: wrong AGENTS.md actively misleads every
  agent that works on this repo.
- **F5a (PHP header) is the only remaining actionable security fix** — the
  other audit findings are already resolved in code.
- Release artifacts at repo root (`web-cms-v*.tar.gz`, `.zip`, `.sha256`) are
  not touched — they are pipeline output, not source.

## Out of Scope

- Splitting or rewriting Updater V2 classes (requires full deploy-pipeline
  testing — deferred to F1b ADR decision)
- Adding nonce-based CSP for inline scripts (requires Next.js server.js
  changes — documented as accepted-risk)
- Migrating away from SQLite/MySQL dual-database setup
- Changes to the WordPress importer
- cPanel-specific server configuration (PHP `expose_php`, LiteSpeed headers) —
  documented but must be applied on the server, not in repo

## Verification Checklist

- [ ] F1a: Updater README.md created, AGENTS.md boundary section added
- [ ] F1b: ADR written and decision recorded
- [ ] F2: `app/Services/Scan/` and related files deleted, tests pass, build passes
- [ ] F3: AGENTS.md taxonomy section corrected, audit findings updated
- [ ] F4: PHPStan added to CI, passes against baseline
- [ ] F5a: StripServerHeaders middleware deployed, header removed
- [ ] F6: Plan files archived, CLAUDE.original.md removed, INDEX.md updated
