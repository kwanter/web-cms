# Plan: resolve codebase audit findings (2026-09-18)

Defaults (confirmed): updater subsystem sealed/untouched, phased PRs,
migrations allowed (MySQL prod + SQLite tests), manual cPanel deploy gate.
Decisions (2026-09-18, user-confirmed): single branch
`codex/fix-findings-2026-09-18` for all phases; new migrations are safe
(MySQL prod + SQLite tests, with dupe pre-check, fail loudly never silent
drop); cPanel deploy is manual-approve (package + checksums, deploy only on
explicit approval).
Conventions: conventional commits (feat/fix/chore/docs/refactor), Form Request
validation, policies own ownership, tests in tests/Feature/Api/V1/Admin/*Test.php
(backend) and co-located *.test.ts(x) (frontend).

## Phase 1 - Authz + data integrity (backend, highest risk first)

1. Survey update invariant merge.
   File: backend/app/Http/Controllers/Api/V1/Admin/SurveyController.php, update().
   Change: merge stored row with validated input before validateRespondents(),
   so partial PATCH cannot hide male+female > total or edu sum > total.
   Add score <= max_score rule. Reuse ValidationException::withMessages pattern.
   Tests: PATCH male-only exceeding total -> 422; score > max_score -> 422.

2. author_id ownership transfer.
   File: backend/app/Http/Requests/Api/V1/Admin/UpdatePostRequest.php.
   Change: remove author_id rule (keep in StorePostRequest; store() overwrites
   with authenticated id anyway). Strip silently; do not gate on role in Request.
   Tests: PATCH with author_id leaves author unchanged (PostCrudTest / Policy test).

3. duplicate() transaction.
   File: backend/app/Http/Controllers/Api/V1/Admin/PostController.php:118.
   Change: wrap create + media loop + syncTaxonomy() in DB::transaction(),
   shape copied from GalleryController:74. Keep response codes identical.
   Tests: forced mid-copy failure leaves no post row.

4. UNIQUE(survey_type, period).
   Surveys table has only index(['survey_type','period']).
   Change: migration 2026_09_19_000001_add_unique_to_surveys_type_period.php
   with dupe pre-check (fail loudly + backfill plan, never silent drop).
   Friendly 422 via Rule::unique or QueryException catch. Tests in SurveyCrudTest.

## Phase 2 - Correctness + consistency (backend)

5. Taxonomy race. categories.name/tags.name already unique (2026_08_12_000001).
   File: backend/app/Models/Post.php, resolveTaxonomy().
   Change: try/catch unique-violation per iteration, re-fetch on collision.
   Code-only, no schema change. Test: concurrent double-create of same name.

6. Menu depth N+1. HomepageService::navigation() eager-loads one children level
   while serializeMenu() recurses.
   Change: recursive eager load to sane depth or single-query tree build.
   Test: assert query count.

7. Cache agreement doc. Document dual mechanism (version-keyed trait vs fixed
   homepage:payload + forget()) as intentional in PublicCacheInvalidator docblock.
   Record 'draft saves flush public cache' as accepted trade-off. Optional: align
   homepage TTL 55 -> 60 only with sign-off. No behavior change by default.

8. Slug-vs-trash consistency. One rule everywhere (recommend duplicate()-style
   auto-suffix): relax Store uniqueness to ignore trashed OR keep strict + document.
   Restore routes already use withTrashed() (routes/api.php:63,78).

9. Filament Resources/ vs ops-console-only rule. Recon only: confirm whether dir
   is actually empty, then delete stale dir or file one-line ADR.
   No new Filament Resources either way.

## Phase 3 - Frontend + edge

10. Proxy session gate. File: frontend/src/proxy.ts (CMS check is cookie-presence
    only). Change: cookie-forwarded call to /api/v1/auth/user with ~60s cache,
    copied from checkMaintenance() shape. Fail closed to login on 401, fail open
    on network error. Tests in proxy.test.ts.

11. CMS maintenance bypass. Exempt /cms/* from maintenance rewrite so admins keep
    access; keep no-store headers.

12. Visitor throttle hardening. Backend throttle is the real gate; treat Next
    in-memory map as dampening only; fix x-forwarded-for trust to prefer last
    untrusted hop / platform header. Document as non-security-control.

13. Publish-now path. Spec first: manual Purge cache admin button on
    PublicCacheInvalidator, then on-demand Next revalidation. Do not build blind.

14. frontend/server.js (generated standalone blob, dirty in git) -> gitignore +
    package-time generation after confirming cpanel-package.sh regenerates it.
    Root release zips already git-ignored (verified).

## Phase 4 - Verification (final gate, mirrors CI)

- cd backend: composer test, ./vendor/bin/pint --test,
  ./vendor/bin/phpstan analyse --no-progress.
- cd frontend: npm run test, typecheck, lint, check:client-boundary,
  check:isr-manifest.
- Anti-pattern greps: no author_id in UpdatePostRequest, DB::transaction in
  duplicate(), no new Filament Resources, git status packages/updater clean.
- Manual cPanel deploy gate: package, verify checksums, deploy on approval.

Risks/fallbacks: unique migration on dirty prod data -> pre-check query first;
transaction changing error shape -> tests pin response codes; proxy fail-closed
lockout on backend blip -> fail open on network error, closed only on 401.
