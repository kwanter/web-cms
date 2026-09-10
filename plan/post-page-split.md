# Implementation Plan: Post/Page Controller Split (remove `postType` route-defaults god controller)

## Objective

Split `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` — currently one controller serving both `/posts/*` and `/pages/*` via `->defaults('postType', ...)` and `if ($type !== 'post')` branching — into two thin controllers (`AdminPostController`, `AdminPageController`) that share extraction/normalization concerns. Remove the `defaults()` route trick and the dead `post_type` validation rule. **Zero wire-path or response-shape changes** (frontend untouched).

## Scope

**In:**
- Route group restructure in `backend/routes/api.php` (posts block + pages block).
- Controller split with shared concern/service for common logic (validation normalization, media-orphan cleanup, authorization delegation).
- Remove `post_type` from `StorePostRequest` / `UpdatePostRequest` rules (server assigns it; client input for it was already overwritten).
- Move posts-only behavior (status counts meta, taxonomy sync trigger, `type_category` filtering) into `AdminPostController` only.

**Out:**
- Any change to route paths, HTTP verbs, response JSON shapes, or resource field sets (contract tests must pass untouched).
- No DB migrations. No model changes. No frontend changes.
- Public `PostController`/`PageController` (Api/V1/Public) — untouched.

## Context (self-contained)

Headless CMS for PN Tanah Grogot. Repo has `backend/` (Laravel 12.60, PHP 8.3+, Filament v4 ops-console-only, Sanctum v4 cookie sessions, PHPUnit 11, Pint, Larastan 3) and `frontend/` (Next 16, React 19, TS 5, Bun). DB: SQLite in tests/local (forced by `phpunit.xml`), MySQL 8 prod. Two admin roles via `admin.role` middleware: `admin_it` (full), `staff_humas` (own-content only, enforced by `PostPolicy`).

Current mechanics being removed (audit finding P2):
- `routes/api.php:57-76` registers `posts/*` and `pages/*` onto the same controller with `->defaults('postType', 'post'|'page')`; comment in file explains this exists because group-level `defaults()` doesn't exist and closure middleware breaks `route:cache`.
- Controller's `postType(Request)` helper reads `$request->route('postType', 'post')`; every method branches: different `with()` loads, counts meta only for posts, `type_category` nulled for pages, `abort_unless($post->post_type === $type, 404)` guards, taxonomy sync only for posts.
- `StorePostRequest` still validates `post_type` as `sometimes|in:post,page` — dead path (controller overwrites from route default).

Wire contract is pinned by contract tests in `backend/tests/Feature/Api/V1/Contract/` (`AdminPostContractTest`, `AdminListEndpointsContractTest`, `PublicWireShapeSnapshotTest`). If a contract test fails, the API changed — update BOTH sides (but this plan must not change the API at all).

## Dependencies

- None on sibling plans. **This plan merges FIRST** (merge order 1 of 3) — it reshapes the admin post/page write path that `plan/media-pivot-observer-removal.md` later extracts services from.

## Files / Areas Likely Affected

| File | Change |
|------|--------|
| `backend/routes/api.php` | Two explicit route groups (posts, pages); remove all `->defaults('postType', ...)` |
| `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` | Becomes posts-only; drop `postType()` branching; keep counts meta + taxonomy |
| `backend/app/Http/Controllers/Api/V1/Admin/PageController.php` | **New** — pages-only mirror; no taxonomy, no counts, `type_category` forced null |
| `backend/app/Http/Controllers/Concerns/NormalizesPublicationData.php` | Shared by both (unchanged or slightly widened) |
| `backend/app/Http/Requests/Api/V1/Admin/StorePostRequest.php` | Remove `post_type` rule; remove `type_category`-irrelevant rules for pages if split into `StorePageRequest` |
| `backend/app/Http/Requests/Api/V1/Admin/UpdatePostRequest.php` | Same treatment |
| Possibly new: `StorePageRequest.php` / `UpdatePageRequest.php` | If validation divergence warrants it (recommended) |
| Tests (must stay green, ideally unmodified): `PostCrudTest`, `PageCrudTest`, `PostPolicyAuthorizationTest`, `PostSyncGalleryTest`, `PostMediaOrphanCleanupTest`, `AdminPostContractTest`, `AdminRouteAuthMatrixTest`, `RestrictedRoutesTest` | Route names referenced in tests must be preserved (`posts.index`, `pages.index`, etc.) |

## Implementation Steps

1. **Baseline green**: run full backend suite + PHPStan; record pass state before touching anything.
2. **Create `AdminPageController`**: copy pages-relevant methods from `PostController` (index/store/show/update/destroy/preview), strip taxonomy + counts + `type_category` handling; constructor keeps `PostMediaCleanupService`.
3. **Slim `AdminPostController`**: remove `postType()` helper and all branching; `type_category`/taxonomy logic becomes unconditional (posts only).
4. **Rewire routes**: `posts` group → `AdminPostController`, `pages` group → `AdminPageController`; preserve every route name, path, verb, middleware, and ordering constraint (`withTrashed`, `->parameter()` where applicable). No `->defaults()`.
5. **Requests split**: remove `post_type` from rules; introduce `StorePageRequest`/`UpdatePageRequest` (subset: no `categories`/`tags`/`type_category`) or reuse post requests minus dead fields — prefer explicit page requests for clarity.
6. **Delete dead code**: `postType()`, `post_type` validation rule, page-branch conditionals.
7. Full verification (see below), then reviewer gate.

## Acceptance Criteria

- `grep -n "postType" backend/app/Http/Controllers/Api/V1/Admin/` returns nothing.
- `grep -n "defaults('postType'" backend/routes/api.php` returns nothing.
- Route paths, names, verbs, and middleware identical to baseline (diff `php artisan route:list` output before/after — normalize to sorted set; must be equal).
- All previously listed tests pass **without assertion edits** (test file may only change if it referenced controller internals, which it should not).
- Frontend untouched: `git diff --stat` shows zero changes under `frontend/`.
- Pint clean, PHPStan clean (baseline level).

## Verification / Tests

```bash
cd backend
php artisan route:list > /tmp/routes-after.txt   # compare against pre-change capture
composer test                                     # preflight + full suite
./vendor/bin/pint --test
./vendor/bin/phpstan analyse
```

Frontend sanity (should be no-op, proves wire untouched):
```bash
cd frontend && bun run typecheck && bun run test
```

## Git

Branch: `feature/post-page-split` — single PR/merge into `main`. Commit per step (routes+controller+requests may be one atomic commit if tests demand).

## Integration Notes

- **Merge order: 1st of 3.** `plan/cache-transport-simplify.md` (2nd) and `plan/media-pivot-observer-removal.md` (3rd) follow.
- Overlap risk with plan 3: both touch `Admin/PostController.php` and `routes/api.php` — plan 3 must rebase on this plan's shape (services invoked from the split controllers).
- NOTE: this plan lives at `plan/post-page-split.md` per operator instruction (2026-09-10), superseding the legacy repo-root `plan-*.md` convention for this round. Archive via `git rm` after `/integrate`, not `ops/scripts/archive-plan.sh` (which expects root `plan-*.md`).

## Delegation Strategy

| Step | Owner | Parallel batch | Why |
|------|-------|----------------|-----|
| 1 | builder | – | Baseline run; needs builder's current context; trivial |
| 2–6 | builder | – | Single shared-file surface (controller/routes/requests) — sequential refactor, splitting across agents would race |
| 7a | tester | A | Run full suites + iterate failures in isolation; report compact results |
| 7b | reviewer | – (after A) | Security-sensitive: authz/policy wiring per route — read-only diff review vs repo standards after tests green |

Batch A = step 7a only. No true parallelism exists in this workstream (all steps mutate the same 4–5 files); honest delegation is builder-inline + tester + final reviewer.
