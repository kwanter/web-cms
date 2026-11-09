# Project Quality Constraints (`CONSTRAINTS.md`) — web-cms

<!--
  Numerical quality bar and anti-cheat floor for the Laravel 12 + Next.js 16 monorepo.
  Permanent contract for human engineers and AI coding agents.
-->
<!-- markdownlint-disable  -->

## 1. Quality Thresholds

| Metric                        | Target Threshold            | Hard Floor (CI Failure)      | Enforcement Tool                          |
| ----------------------------- | --------------------------- | ---------------------------- | ----------------------------------------- |
| **Backend Test Coverage**     | >= 85% line coverage        | >= 75%                       | PHPUnit / coverage driver                 |
| **Frontend Test Coverage**    | >= 80% line / >= 75% branch | >= 75% line                  | Vitest / coverage                         |
| **Unit Test SLA**             | < 10.0s (backend Unit suite)| < 30.0s                      | `php artisan test --testsuite=Unit`       |
| **Linter Errors**             | 0 warnings, 0 errors        | 0 errors                     | Pint (PHP), ESLint (TS)                   |
| **Static Analysis**           | Larastan 3, 0 errors        | 0 errors                     | `./vendor/bin/phpstan analyse`            |
| **Type Checking**             | `tsc --noEmit` strict, 0    | 0 errors                     | `npm run typecheck`                       |
| **Bundle / ISR Gates**        | budget:status clean         | no unexplained ledger growth | `npm run budget:status`, `check:isr-manifest` |
| **Security**                  | 0 Critical, 0 High          | 0 High/Critical              | `npm audit --omit=dev` (blocking), `npm audit` full tree (advisory-only), `composer audit` (blocking on push, advisory on PR; runs last so it cannot mask other gates), `scan:secrets` |

### Test Commands (canonical)

```bash
# Backend (runs ops/scripts/preflight.sh FIRST — deletes bootstrap/cache/*.php)
cd backend && composer test

# Frontend
cd frontend && npm run test        # vitest run
cd frontend && npm run typecheck   # tsc --noEmit
cd frontend && npm run lint
```

Gotcha: never run `composer test` while a dev server is mid-request (preflight
wipes `bootstrap/cache/`). Never use `php artisan optimize:clear` when the DB may
be down — use the four specific clears instead.

---

## 2. Floor-Guard Anti-Cheat Policy

The agent is **strictly prohibited** from performing any of the following actions to achieve green status:

1. **Suppression Insertion:** Adding `@ts-ignore`, `@ts-nocheck`, `eslint-disable`,
   `# noqa`, `// nolint`, PHP `@` error suppression, or Larastan baseline entries
   (`ignoreErrors`) to silence genuine compiler/linter/analyser errors.
2. **Assertion Stripping:** Modifying or removing existing `expect(...)`,
   `assertSame(...)`/`assertEquals(...)`, or `assert` statements from existing
   tests without explicit user instruction.
3. **Test Skipping:** Adding `.skip`, `xit`, `it.skip`, `@group skip`,
   `markTestSkipped()`, or commenting out failing test suites.
4. **Tautological Testing:** Writing tests that replicate the internal code
   calculation instead of asserting against independent expected outputs.
5. **Threshold Lowering:** Modifying this `CONSTRAINTS.md` file or CI
   configuration (`.github/workflows/backend.yml`, `frontend.yml`) to lower
   required passing percentages.
6. **Contract Side-Skipping:** Editing `cms-types.ts` / `cms-admin-types.ts`
   without updating the corresponding backend contract test (or vice versa).
   The wire shape is the contract — both sides move together.
7. **Env-Gate Abuse:** Deleting or weakening gates
   (`UPDATER_ENABLED`, `WORDPRESS_IMPORT_ENABLED`, `CI_ALLOW_EMPTY_CMS_PRERENDER`)
   to make failing pipelines pass.

*Violations of the Floor-Guard policy will trigger immediate task abortion and rollback.*

---

> **Last Calibrated On:** 2026-09-21
