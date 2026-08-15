# Architecture Remediation — Round 6 Implementation Plan

> EXECUTED 2026-08-15. All 6 tasks complete, pushed to master (HEAD fb916c1).
> Task 6 detail: Updater extracted to packages/updater (web-cms/updater path pkg, symlink:false); LegacyInterop restored under new namespace (test suite live; round-7 deletion candidate with its test); cpanel-split-packages.py stages packages/ for path-repo install.
> Deviations: Task 1 landed as 6 commits (ops docs + gitignore split out); PhasesLockIsolationTest path depth fixed; ops digest script namespace fixed (original rewrite scope missed ops/).
> Task 6 detail: Updater extracted to packages/updater (web-cms/updater path pkg, symlink:false); LegacyInterop restored under new namespace (test suite live; round-7 deletion candidate with its test); cpanel-split-packages.py stages packages/ for path-repo install.
> Deviations: Task 1 landed as 6 commits (ops docs + gitignore split out); PhasesLockIsolationTest path depth fixed; ops digest script namespace fixed (original rewrite scope missed ops/).

**Tech Stack:** Laravel 12, Next.js 16, Composer, git.

---

## Task 1: Commit round-5 remediation

**Files:** 51 modified + 9 legit untracked (see `git status --porcelain`). `ops/scripts/__pycache__/` is junk — exclude.

- [ ] **Step 1: Exclude junk and local settings**

```bash
# add pycache to gitignore (check it isn't already covered)
grep -q '__pycache__' .gitignore || echo '__pycache__/' >> .gitignore
rm -rf ops/scripts/__pycache__
# local settings file is not repo content — drop the local modification
git checkout .claude/settings.local.json
```

- [ ] **Step 2: Review the full diff**

```bash
git status --porcelain
git diff --stat
git diff backend/app/Jobs/RunSystemUpdate.php backend/routes/web.php
```

Expected: the diff matches round-5 scope — signature gate (A1), cutover route admin_it gate (A2), audit widget gate (A3), CSRF recovery (B1), purifier rel attrs (B2), login cache thrash (B3), trash lifecycle (B4/B5), updater config/hardening (C1-C7), frontend hardening (D1-D8), vite bump + audit gates (E1-E3).

- [ ] **Step 3: Run full gates**

```bash
cd backend && composer test                # expect 949 passed / 1 skip
./vendor/bin/pint --test && ./vendor/bin/phpstan analyse   # clean
cd ../frontend && bun run test && bun run typecheck && bun run lint && bun run check:client-boundary
```

- [ ] **Step 4: Commit in logical groups**

```bash
git add backend/app/ backend/database/migrations/2026_08_15_000001_add_created_at_index_to_audit_logs_table.php
git commit -m "fix(backend): round-5 remediation — updater signature gate, cutover authz, trash lifecycle, retention"

git add backend/tests/
git commit -m "test(backend): round-5 coverage — signature gate, widget visibility, purge, retention"

git add frontend/src/
git commit -m "fix(frontend): round-5 hardening — CSRF recovery, dialog a11y, cross-tab auth, dynamic editor"

git add .github/workflows/frontend.yml
git commit -m "ci: bun audit high-severity gate in frontend workflow"
```

- [ ] **Step 5: Push**

```bash
git push
```

---

## Task 2: Remove InsForge vestige + rotate the leaked key

**Files:** `.insforge/project.json` (in git index, key `ik_bcb3b66a528f87d8507163a9b996791b`), `migrations/20260603003613_create-tasks.sql` (root InsForge CLI dir, zero Laravel references — verified), `AGENTS.md` InsForge block.

- [ ] **Step 1 (BLOCKING, human action): Revoke the key first**

Treat `ik_bcb3b66a528f87d8507163a9b996791b` as compromised — it sat in the git index. Operator revokes/rotates it in the InsForge dashboard **before** any code deletion. Do not proceed until confirmed.

- [ ] **Step 2: Unstage and delete**

```bash
git rm --cached .insforge/project.json
rm -rf .insforge/
git rm migrations/20260603003613_create-tasks.sql
```

`.gitignore` already covers `.insforge` (line 32) and `cms-export.sql`/release artifacts — no gitignore edit needed.

- [ ] **Step 3: Delete the AGENTS.md InsForge block**

Delete everything from `<!-- INSFORGE:START -->` through `<!-- INSFORGE:END -->` in `AGENTS.md`. No replacement — the app uses SQLite/MySQL, not InsForge.

- [ ] **Step 4: Commit**

```bash
git add -A AGENTS.md migrations .insforge
git commit -m "chore: remove unused InsForge integration and revoke-flagged key"
```

---

## Task 3: Delete dead LegacyInterop + fix stale V1 claim

**Files:** `backend/app/Services/Updater/V2/LegacyInterop.php`, `AGENTS.md`.

Verified: `LegacyInterop` has zero inbound references (only its own class declaration matches). `backend/app/Services/Updater/V1/` is already gone (0 files).

- [ ] **Step 1: Delete the dead file**

```bash
git rm backend/app/Services/Updater/V2/LegacyInterop.php
```

- [ ] **Step 2: Fix AGENTS.md**

Replace the line "V1 still coexists with V2 via `Updater/LegacyInterop.php`" with "V1 was removed; only V2 remains." Also update "~13k LOC, ~45%" → "~11.8k LOC V2 + ~1.3k top-level helpers, ~47% of backend app code."

- [ ] **Step 3: Gate**

```bash
cd backend && composer test   # updater suite 411 passed / 1 skip must hold
```

- [ ] **Step 4: Commit**

```bash
git add backend/app/Services/Updater/V2/LegacyInterop.php AGENTS.md
git commit -m "chore: remove dead LegacyInterop; update Updater LOC/V1 docs"
```

---

## Task 4: Fix contradictory instruction files

**Files:** `CLAUDE.md`, `docs/INDEX.md`.

`CLAUDE.md` (Last Updated 2026-04-25) contradicts `AGENTS.md` in three ways: PHP 8.2 vs 8.3+, `php artisan serve` vs "never use it separately", `php artisan optimize:clear` vs "never when DB may be down". `AGENTS.md` is canonical and current.

**Recommendation: replace `CLAUDE.md` with a stub.** The MCP-first workflow (mem0, code-review-graph, context7) is Claude-Code-specific and obsolete for this repo's current tooling. Delete the contradictions instead of patching three lines that will rot again.

- [ ] **Step 1: Replace CLAUDE.md**

```markdown
# CLAUDE.md

Canonical repo guidance lives in `AGENTS.md`. Read it first.

Stack: Laravel 12 (PHP 8.3+) + Next.js 16. SQLite local / MySQL prod.

Quick start:
- `cd backend && composer dev` — full local dev (app :8000, admin /admin, frontend :3000)
- `cd backend && composer test` — preflight + full suite
- `cd frontend && bun run dev` — Next.js only

Do not run `php artisan serve` or `php artisan optimize:clear` (see AGENTS.md "Gotchas").

Last Updated: 2026-08-15
```

- [ ] **Step 2: Refresh docs/INDEX.md**

Update "Last Updated" to 2026-08-15 and the active-plan pointer to `plan-architecture-remediation-round6-2026-08-15.md`.

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md docs/INDEX.md
git commit -m "docs: replace stale CLAUDE.md with AGENTS.md pointer; refresh index"
```

---

## Task 5: Archive completed plans

**Files:** all root `plan-*.md` except this round-6 plan; `docs/INDEX.md`.

- [ ] **Step 1: Move completed plans**

```bash
mkdir -p docs/archive/2026-08-15
git mv plan-architecture-audit-2026-08-13.md plan-architecture-improvements-2026-08-13.md       plan-architecture-improvements-2026-08-14.md plan-architecture-remediation-round2-2026-08-13.md       plan-architecture-remediation-round3-2026-08-13.md plan-architecture-remediation-round4-2026-08-15.md       plan-architecture-remediation-round5-2026-08-15.md plan-audit-remediation-2026-08-13.md       plan-post-remediation-fixes-2026-08-14.md plan-remediation-2026-08-13.md       plan-round3-fixes-2026-08-14.md docs/archive/2026-08-15/
```

If `git mv` fails on an untracked file (round-5 plan), use plain `mv` for it.

- [ ] **Step 2: Commit**

```bash
git add docs/archive/
git commit -m "docs: archive completed round 1-5 plans"
```

---

## Task 6: Updater decision gate + Option C extraction

**Re-confirm before starting.** ADR-001 accepted Option C (extract to Composer package) on 2026-08-13. Two facts have changed since:

1. V1 is already deleted (was ~1.5k of the 13k LOC).
2. Round-5 already hardened the security seams (fail-closed signature, admin_it cutover gate).

**Honest tradeoff:** Option C moves ~11.8k LOC into a package. It does **not** reduce attack surface or LOC — it improves navigability and versioning. "Other projects could reuse it" is speculative for a cPanel-specific self-deployer. If the team's actual goal is "stop the bloat from dominating the codebase", Option A (freeze in-tree, keep sealed, delete dead code — done in Task 3) is cheaper and lower-risk. **Recommend Option A; proceed to C only if package ownership separation is a firm requirement.**

- [ ] **Step 0: Decide and record**

Amend `docs/adr-001-updater-scope.md` with the re-confirmed decision and date. If Option A: stop here; Tasks 1-5 already resolve the finding's substance.

- [ ] **Step 1: Package skeleton (only if C)**

Create `web-cms/updater` Composer package: `composer.json` (`"name": "web-cms/updater"`, PSR-4 `WebCms\Updater\` → `src/`), its own `phpunit.xml` + `composer test`.

- [ ] **Step 2: Move the code**

```bash
git mv backend/app/Services/Updater web-cms/updater/src
git mv backend/tests/Feature/Updater web-cms/updater/tests
```

- [ ] **Step 3: Namespace rewrite**

Rewrite `App\Services\Updater` → `WebCms\Updater` across `backend/app`, `backend/routes`, `backend/config`, `backend/tests`, and `backend/database`. Mechanical search-replace, then fix imports by hand where aliased.

```bash
grep -rl 'App\\Services\\Updater' backend/app backend/routes backend/config backend/tests backend/database
```

- [ ] **Step 4: Re-wire bindings**

Update: `config/updater.php` namespaces, service-provider bindings, `Filament/Pages/CutoverControl.php`, `Jobs/RunSystemUpdate.php`, `Console/Commands/UpdaterInstallCommand.php`, `Console/Commands/UpdaterCheckCommand.php`, controllers, and test imports.

- [ ] **Step 5: Depend on the package**

`backend/composer.json`: add `"web-cms/updater": "*"` + a path repository (dev) and VCS repository (prod). Run `composer update web-cms/updater`.

- [ ] **Step 6: Verify (blocking gate)**

```bash
cd backend && composer test        # updater suite 411 passed / 1 skip + full 949
php artisan updater:install --dry-run   # gated on UPDATER_ENABLED
```

Then a full release-pipeline dry-run (signed artifact build + staged cutover) against a staging tree — per sealed-subsystem policy, no new feature enters without complete pipeline testing.

- [ ] **Step 7: Cut over**

Tag the package, pin `composer.lock`, ship in a normal release. Rollback = revert the lock to the prior tag.

---

## Out of scope

- WordPress importer (explicitly excluded)
- Key-id signing scheme rotation (own ADR)
- i18n layer
- `SyncPostGalleryAction` deferral (round-6 note carries to round 7)
