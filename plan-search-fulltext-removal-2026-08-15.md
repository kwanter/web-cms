# Plan: Remove FULLTEXT search branch (CI mysql-leg fix)

> EXECUTING 2026-08-15. Root cause: backend CI mysql leg red since f8b2e43 —
> SearchController FULLTEXT branch is incompatible with RefreshDatabase
> (InnoDB FTS index invisible inside test transactions) + one driver-dependent
> unit test. Option 1 chosen: delete the branch, LIKE everywhere.

**Goal:** Both CI matrix legs green; single deterministic search path.

**Approach:** Remove the `usesFulltextIndex()` branch so LIKE is unconditional; delete the seam's unit test; drop the now-unused FULLTEXT indexes via a new driver-guarded migration. No API shape change (response mapper untouched, openapi spec unaffected — CI drift gate verifies).

## Tasks

1. **SearchController** (`backend/app/Http/Controllers/Api/V1/Public/SearchController.php`)
   - Replace the if/else with the LIKE branch only (dedent).
   - Delete `usesFulltextIndex()` + its docblock.
   - Drop the now-unused `use Illuminate\Support\Facades\DB;` import.
2. **Delete** `backend/tests/Unit/SearchControllerBranchTest.php` — tests a seam that no longer exists (approved: "do option 1").
3. **New migration** `backend/database/migrations/2026_08_15_000002_drop_fulltext_search_indexes.php`
   - Mirror the driver guard of `2026_03_30_100000` (`mysql|mariadb` only).
   - up(): DROP INDEX posts_search_fulltext, applications_search_fulltext; down(): re-ADD.

## Delegation (team-delegation)

- Implementation: me (maps to controller per dispatch table).
- `tester` subagent: verify no stale fulltext/usesFulltextIndex refs anywhere; run the two previously-failing feature tests + search-related filters; confirm they pass.
- `auditor` subagent: fresh-eyes diff review (blocker/warning/suggestion tiers) before push.

## Gates

- Full suite (expect 947 passed / 1 skipped — 2 fewer after test deletion... exact count reported), pint --test, phpstan clean.
- Push → watch Backend CI: BOTH sqlite + mysql legs must be green (first green mysql run since e8d7d63).

## Out of scope

- WordPress importer, release pipeline, dependabot advisories.
