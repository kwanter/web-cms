# Audit Follow-up: Wire-Contract Decision + Dead Code + Hygiene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the 2026-08-21 audit findings (excluding WordPress importer): kill the contradictory codegen half-state by decision, delete dead LegacyInterop, pin updater size, and clear repo sediment.

**Architecture:** Pure deletion + docs + one ratchet test. No runtime behavior changes. Hand-maintained types (`cms-types.ts`, `cms-admin-types.ts`) + contract tests in `backend/tests/Feature/Api/V1/Contract/` remain the frontend wire adapter; the committed OpenAPI spec stays as backend API documentation + drift canary only. ADR-002 records this to stop the round-10→12 flip-flop.

**Tech Stack:** git, PHPUnit 11, bash. No new dependencies.

---

## Operator prerequisites (NOT code — cannot be done in this plan)

AUD-01 (Critical, still open per docs/audit-2026-08-09/findings.md status table):

1. Rotate `UPDATER_GITHUB_TOKEN`, `API_SHARED_SECRET`, `API_BUILD_SHARED_SECRET`, `HONCHO_API_KEY`, and the prod DB password.

---

### Task 1: Discard the codegen WIP (restore clean tree)

The working tree currently re-adds the API-codegen layer that HEAD `26b68da` deliberately deleted. Verified: the four modified files contain ONLY codegen changes; `api-types-generated.ts` has zero importers even in the WIP tree; `git grep` at HEAD finds no codegen references.

**Files:**
- Restore: `.github/workflows/frontend.yml`, `frontend/package.json`, `frontend/bun.lock`, `frontend/next-env.d.ts`
- Delete: `frontend/src/lib/api-types-generated.ts`, `frontend/scripts/gen-api-types.mjs`, `CONTEXT.md`, `.gh-api/`

- [ ] **Step 1: Confirm the diff is only codegen**

Run: `git diff .github/workflows/frontend.yml frontend/package.json frontend/bun.lock frontend/next-env.d.ts`
Expected: only `gen:api-types` script, `openapi-typescript` dep + lock entries, drift-gate CI step, trivial next-env regen. If anything else appears, STOP and re-review before discarding.

- [ ] **Step 2: Restore tracked files, delete untracked artifacts**

```bash
git checkout -- .github/workflows/frontend.yml frontend/package.json frontend/bun.lock frontend/next-env.d.ts
rm frontend/src/lib/api-types-generated.ts frontend/scripts/gen-api-types.mjs CONTEXT.md
rm -rf .gh-api
```

- [ ] **Step 3: Verify clean**

Run: `git status --short`
Expected: only untracked `plan-*.md` files remain (archived in Task 5).

- [ ] **Step 4: Verify frontend still healthy**

Run: `cd frontend && bun install --frozen-lockfile && bun run typecheck && bun run test`
Expected: install clean (lock matches HEAD), typecheck PASS, tests PASS.

No commit — tree returns to HEAD.

---

### Task 2: ADR-002 — wire-contract decision record

Stops the codegen re-litigation (round-10 added → deferred → round-11 strategy B → 2026-08-21 deleted → WIP re-added).

**Files:**
- Create: `docs/adr-002-wire-contract-types.md`
- Modify: `AGENTS.md` (Wire-shape contract paragraph)

- [ ] **Step 1: Write the ADR**

```markdown
# ADR-002: Wire-Contract Type Strategy

**Date:** 2026-08-21
**Status:** Accepted — hand-maintained types + contract tests; codegen rejected.

## Context

Three representations of the API wire shape accumulated across rounds 10-11:
hand types pinned by contract tests, a committed 620KB OpenAPI spec with a
backend CI drift gate, and a 6.5k-LOC generated TS file. The generated file
sat with zero importers for days (round-11 interrupted before wiring imports);
the 2026-08-21 cleanup deleted it; uncommitted WIP re-added it the same day.

## Decision

1. Frontend adapter: hand-maintained `cms-types.ts` / `cms-admin-types.ts`,
   pinned by `backend/tests/Feature/Api/V1/Contract/`. Single source of truth
   for the frontend.
2. `backend/storage/api-specs/openapi.json` + the `scramble:export` drift gate
   in `backend.yml` stay: backend API documentation + early shape-drift
   canary. Nothing frontend-side consumes the spec.
3. API codegen (openapi-typescript, gen scripts, drift-gating generated files)
   is rejected. Re-proposing requires superseding this ADR with new evidence.

## Consequences

- One mechanism per side: contract tests (frontend), spec gate (backend docs).
- No generated artifacts in the frontend tree; no `openapi-typescript` dep.
```

- [ ] **Step 2: Reference it from AGENTS.md**

In AGENTS.md, extend the hand-maintained-types row (the `cms-types.ts` table
entry / contract-test note) with: `See docs/adr-002-wire-contract-types.md — codegen rejected; spec is docs-only.`

- [ ] **Step 3: Commit**

```bash
git add docs/adr-002-wire-contract-types.md AGENTS.md
git commit -m "docs(adr-002): pin wire-contract type strategy — hand types win, codegen rejected"
```

---

### Task 3: Delete dead LegacyInterop

95 LOC, zero production callers. The subsystem's own README already lists it as a deletion candidate; the round-8 keep-rationale (test suite liveness) is circular. `LegacyRetirementGateTest` is UNRELATED (tests V1 fail-closed) — do not touch it.

**Files:**
- Delete: `packages/updater/src/V2/LegacyInterop.php`, `backend/tests/Feature/Updater/V2/LegacyInteropTest.php`
- Modify: `AGENTS.md:92` (remove the LegacyInterop keep-note), `packages/updater/src/README.md:41`

- [ ] **Step 1: Re-verify zero callers**

Run: `grep -rln 'LegacyInterop' backend/app backend/routes backend/config packages/updater/src --include='*.php' | grep -v LegacyInterop.php`
Expected: empty. If not empty, STOP.

- [ ] **Step 2: Delete and check phpstan baseline**

```bash
git rm packages/updater/src/V2/LegacyInterop.php backend/tests/Feature/Updater/V2/LegacyInteropTest.php
grep -n 'LegacyInterop' backend/phpstan-baseline.neon 2>/dev/null || echo "no baseline entry"
```
If a baseline entry exists, remove that entry too (precedent: commit 837b011).

- [ ] **Step 3: Update the two doc mentions**

- AGENTS.md line ~92: delete the bullet starting "`LegacyInterop` ... do not delete."
- packages/updater/src/README.md line 41: replace the LegacyInterop sentence with: `LegacyInterop removed 2026-08-21 (ADR-002 audit follow-up); zero callers, rationale expired.`

- [ ] **Step 4: Run updater suites**

Run: `cd backend && php artisan test --filter=Updater`
Expected: PASS, ~5 fewer tests than before (the deleted LegacyInteropTest's).

- [ ] **Step 5: Commit**

```bash
git add -A packages/updater/src AGENTS.md backend/phpstan-baseline.neon
git commit -m "refactor(updater): remove dead LegacyInterop (zero callers, rationale expired)"
```

---

### Task 4: Updater LOC ratchet (finding #1 — containment, not refactor)

Updater is 13,050 → 12,955 LOC after Task 3 = 51.6% of backend app code. Sealed per ADR-001; the only safe action is preventing creep.

**Files:**
- Create: `backend/tests/Unit/Updater/UpdaterLocRatchetTest.php`

- [ ] **Step 1: Write the ratchet test**

```php
<?php

declare(strict_types=1);

namespace Tests\Unit\Updater;

use PHPUnit\Framework\TestCase;

/**
 * ADR-001 sealed the updater against growth. This ratchet fails when
 * packages/updater/src grows beyond the 2026-08-21 post-LegacyInterop
 * baseline. Raising the number is an explicit decision — update ADR-001
 * when you do.
 */
final class UpdaterLocRatchetTest extends TestCase
{
    private const BASELINE = 12955;

    public function test_updater_source_does_not_grow(): void
    {
        $src = dirname(__DIR__, 3).'/../packages/updater/src';
        $this->assertDirectoryExists($src);

        $loc = 0;
        $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(
            $src, \FilesystemIterator::SKIP_DOTS
        ));
        foreach ($files as $file) {
            if ($file->getExtension() === 'php') {
                $loc += count(file($file->getPathname()) ?: []);
            }
        }

        $this->assertLessThanOrEqual(
            self::BASELINE,
            $loc,
            "packages/updater/src grew to {$loc} LOC (baseline ".self::BASELINE
            .'). Updater is sealed per ADR-001 — shrink or justify via ADR update.'
        );
    }
}
```

Note: verify the path resolves from `backend/tests/Unit/Updater` (`backend` is the Laravel root; `packages/` is its sibling). Adjust the `dirname` depth if the test reports a missing directory — print the resolved path first if unsure.

- [ ] **Step 2: Run it**

Run: `cd backend && php artisan test --testsuite=Unit --filter=UpdaterLocRatchet`
Expected: PASS (12,955 ≤ 12,955). If the count differs, set BASELINE to the actual post-Task-3 count — never higher without an ADR note.

- [ ] **Step 3: Add a one-line pointer in ADR-001**

Append to `docs/adr-001-updater-scope.md` Status section: `Size ratchet: backend/tests/Unit/Updater/UpdaterLocRatchetTest.php (2026-08-21).`

- [ ] **Step 4: Commit**

```bash
git add backend/tests/Unit/Updater/UpdaterLocRatchetTest.php docs/adr-001-updater-scope.md
git commit -m "test(updater): add LOC ratchet — sealed subsystem must not grow"
```

---

### Task 5: Repo hygiene — archive plans, drop merged branches

All 7 local branches verified merged into master (`git branch --merged`). Remote branches left untouched.

**Files:**
- Move: 4 root `plan-*.md` → `docs/archive/2026-08-21/` (via script)

- [ ] **Step 1: Archive the four root plans**

```bash
./ops/scripts/archive-plan.sh plan-arch-cleanup-2026-08-21.md
./ops/scripts/archive-plan.sh plan-architecture-2026-08-15.md
./ops/scripts/archive-plan.sh plan-ponytail-cleanup-2026-08-16.md
./ops/scripts/archive-plan.sh plan-round11-spec-repair-codegen-2026-08-20.md
```
The script moves each into `docs/archive/<today>/` and stages both sides.

- [ ] **Step 2: Delete merged local branches**

```bash
git branch -d chore/ponytail-cleanup round11/spec-repair \
  traycer/traycer-clever-lemur traycer/traycer-cosmic-panda \
  traycer/traycer-daring-leopard traycer/traycer-snappy-rabbit traycer/traycer-soft-rabbit
```
`-d` (not `-D`) refuses unmerged — safety net.

- [ ] **Step 3: Commit archives**

```bash
git commit -m "docs: archive rounds 10-11 and 2026-08-21 plans"
```

---

### Task 6: Full verification gate

- [ ] **Step 1: Backend suite**

Run: `cd backend && composer test`
Expected: PASS (preflight + full suite, including the new ratchet).

- [ ] **Step 2: Frontend gates**

Run: `cd frontend && bun run typecheck && bun run test && bun run lint && bun run build:validation`
Expected: all PASS.

- [ ] **Step 3: Final state check**

Run: `git status --short && git log --oneline -5`
Expected: clean tree (only this plan's file if kept at root — archive it too via the script), 4 new commits.

- [ ] **Step 4: Archive this plan**

```bash
./ops/scripts/archive-plan.sh plan-audit-followup-2026-08-21.md
git commit -m "docs: archive audit follow-up plan"
```

---

## Skipped deliberately

- **WordPress importer** (2,170 LOC + forced phpunit flag) — excluded by request.
- **Updater refactoring/shrinking** — sealed per ADR-001; ratchet only.
- **OpenAPI spec/blob removal** — kept as docs + canary per ADR-002; removing re-litigates a landed, green CI gate.
- **AUD-01 secret rotation** — operator action, listed at top.
