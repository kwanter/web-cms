# Plan: Architecture Round 7 — remaining improvements (2026-08-15)

> EXECUTING 2026-08-15 — Option A chosen for Task 4. Status: T1 done, T2 done,
> T3 done (testsprite_tests deleted, dist/ populated), T4A done (gate: middleware
> + 3 CLI aborts + config + phpunit env + regression test + AGENTS.md + .env.example),
> T5 deferred (next sprint), T6 already satisfied (api-config.ts), T7 no-op.

Source: post-round-6 architecture review findings 1-7. Note: finding #1
(WordPress importer) was excluded in round-6; this plan re-includes it per
the review, with a decision gate first (see Task 4).

## Tasks

### Task 1 — Fix broken composer scripts (10 min)
- `backend/composer.json`: `"test"` currently runs `bash ops/scripts/preflight.sh`
  which resolves to nonexistent `backend/ops/...` — script lives at repo root.
  Fix: `"test": "bash ../ops/scripts/preflight.sh && php artisan test"`.
- Add `"analyse": "php -d memory_limit=1G vendor/bin/phpstan analyse"` (local
  default memory_limit 128M crashes; CI already uses the override).
- Gate: `cd backend && composer test` passes (proves the wrapper, not just
  `php artisan test`).

### Task 2 — Untrack .claude/settings.local.json (5 min)
- `git rm --cached .claude/settings.local.json`; add to `.gitignore`.
- Gate: `git status` clean except untracked settings.

### Task 3 — Root clutter containment (20 min)
- mkdir `dist/`, move `cms-export.sql` + release archives (`web-cms-*.tar.gz|zip|sha256`)
  there; `.gitignore` already covers the archives, add `dist/` + `/cms-export.sql`.
- Investigate `testsprite_tests/` (root/backend/frontend): if vestigial → delete;
  if a real suite → document. Report finding, no unilateral delete of real code.
- Gate: `git status --porcelain` shows only intended moves.

### Task 4 — WordPress importer (decision gate first)
Step 0 (BLOCKING, human): choose A or B.
- **Option A (recommended now, ~1 hr):** freeze in place — add
  `WORDPRESS_IMPORT_ENABLED` env flag (default false in prod config),
  guard routes (`routes/api.php` wordpress-import group) + CLI commands
  (`wordpress:*` registration) behind it, add AGENTS.md "fossilized" note
  upgrade: gated + marked legacy. No code moves.
- **Option B (multi-day):** extract WordPress/ subtree to a separate repo,
  like the Updater did. Requires import-runtime re-wiring (it touches
  Post/MediaFile/User directly, has its own REST routes + 4 CLI commands +
  ~10 tests), full pipeline test.
Default: A. B only if the import is still being actively used (migration
not yet finished — check with operator).

### Task 5 — Generate cms-types from OpenAPI (next sprint, ~half day)
- `backend/storage/api-specs/openapi.json` (Scramble export, drift-gated in CI)
  already exists. Add a codegen script (openapi-typescript or a small local
  generator) emitting `frontend/src/lib/cms-types.ts` + `cms-admin-types.ts`.
- Wire into `.github/workflows/frontend.yml` (or backend drift step): generate →
  `git diff --exit-code` gate, replacing manual twin maintenance.
- Contract tests in `backend/tests/Feature/Api/V1/Contract/` stay as the
  runtime pin; codegen removes the hand-edit step, not the test.
- Risk: admin wire shapes differ from public spec — verify coverage before
  deleting hand edits.

### Task 6 — Base-URL drift guard (30 min)
- Keep three clients (correct trust separation). Extract the two suffixes
  into one constants file in `frontend/src/lib/`; add a module-load assertion
  that `NEXT_PUBLIC_BACKEND_API_BASE_URL` does not end with `/public` and
  `BACKEND_API_BASE_URL` does. Failure = loud error at boot, not silent
  signed-read breakage.
- Gate: frontend `bun run typecheck` + unit test for the assertion.

### Task 7 — Updater god-classes: no task (freeze)
- Accepted debt; sealed + independently versioned post-extraction.
- Action: one AGENTS.md line already present ("don't edit casually"). No change.

## Order & dependencies
1 → 2 → 3 → 4 (Step 0 gate) → 6 → 5 (5 is the only multi-hour task; can defer
to a follow-up round if sprint-bound). 7 is a no-op.

## Gates
- After each task: targeted gate above. Before push: `composer test` full
  suite + `bun run test` frontend + pre-push hook (runs both suites).
- CI: Backend CI + Frontend CI green on final push.

## Delegation
- Implementer: me (per team-delegation, implementation maps to coordinator).
- `explore` subagent: testsprite_tests/ provenance + WordPress route/CLI
  registration inventory (feeds Task 3 + Task 4 Step 0).
- `auditor` subagent: diff review before push (as in the search fix).
