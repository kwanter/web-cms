# Plan: Architecture Round 8 — audit findings (2026-08-15)

Source: post-round-7 architecture audit, findings 1-6. #4 (codegen) deferred
to next sprint as in round-7.

## Tasks

### Task 1 — Complete the WordPress importer freeze on the frontend (30-45 min)
Round-7 gated backend only; the Next.js admin SPA still ships a 711-LOC
importer UI + nav entry pointing at 404 routes by default.
- Add NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED (default false) to
  frontend/.env.example; helper isWordPressImportEnabled() reading
  process.env.NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED === "true" (safe default off).
- frontend/src/app/cms/dashboard/layout.tsx:27: render "Import WordPress" nav
  item only when enabled.
- frontend/src/app/cms/dashboard/wordpress-import/page.tsx: notFound() (or
  redirect) when disabled.
- Graceful error state on the page when the backend 404s despite the flag
  (config drift — flag on, backend gate off).
- Test: gate test for helper default false + page notFound behavior.
- Do NOT touch cms-admin/wordpress-import.ts / components (harmless when gated).

### Task 2 — Untrack stray node_modules artifact (2 min)
- git rm --cached node_modules/.vite/vitest/da39a3ee…/results.json; verify
  .gitignore covers node_modules/.vite (or add node_modules/**/.vite/** guard).
- Gate: git ls-files node_modules/ empty.

### Task 3 — LegacyInterop: decision gate (BLOCKING, human)
Step 0: delete or keep? Evidence: packages/updater/src/V2/LegacyInterop.php
+ backend/tests/Feature/Updater/V2/LegacyInteropTest.php (5 tests), zero
runtime callers (no new/:: refs outside the class).
- **Option A (recommended):** delete both (dead code; tests reference only the
  class itself). Verify suite green after.
- **Option B:** keep + add AGENTS.md line documenting why (explicit freeze).
Default: A. If user does not answer, leave untouched (sealed package rule).

### Task 4 — cms-types codegen (DEFERRED, next sprint)
Unchanged from round-7 T5: generate cms-types.ts + cms-admin-types.ts from
backend/storage/api-specs/openapi.json + drift gate. No action this round.

### Task 5 — Root clutter (10 min)
- Delete empty nimbalyst-local/ (0 bytes, verified).
- Inbox/ (12K), fixtures/ (20K): inspect; if test/scratch fixtures with no
  references, delete; else move under dist/ + document. Report, no unilateral
  deletion of referenced content.
- Gate: git status --porcelain clean of intended moves.

### Task 6 — Strip stale testsprite rules + graphify typo (15 min)
- Remove testsprite_tests/ entries: .gitignore:56-61, release.yml:299
  (drop the (^|/)testsprite_tests/ alternative), cpanel-package.sh:113,159,169,191,
  cpanel-split-packages.py:30 (exclude_list entry).
- Fix .graphifyignore:33 .testsprite_tests/ (dot typo, matched nothing) — remove.
- Gate: grep for testsprite returns only CHANGELOG/docs history mentions.

## Order
1 → 2 → 5 → 6 → 3 (Step 0 gate) → 4 deferred. Independent; parallelize 2/5/6.

## Gates
- Task 1: cd frontend && bun run typecheck && bun run test; bun run build
  (validation mode; nav/page gating compiles).
- Pre-push: backend composer test untouched this round except Task 3;
  frontend suite + pre-push hook.
- CI: backend + frontend workflows green on final push.

## Delegation
- Implementer: me.
- tester: frontend gate tests (Task 1) + Task 3 option-A suite check.
- auditor: diff review before push (frontend gate correctness, no bypass).