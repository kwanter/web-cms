# Plan: Round-3 remediation — items 2, 3, 4

From Round-3 audit (`docs/audit-2026-08-12/`). Item 1 (AUD-01 prod secrets rotation) is out of scope — requires production access; excluded per user.

## P1 — Frontend dependency hygiene (audit item 2)

**Objective**: Clear the 47 frontend audit findings (1 critical, 20 high). Production bundle is already clean — all findings are dev/test-time. Patch the only direct dependency with a critical CVE (`vitest`), let Bun resolve the rest.

**Steps**
1. `frontend/package.json:87` — bump `"vitest": "^3.2.4"` → `"^3.2.6"` (patch fix for UI-server arbitrary file read).
2. `bun update` in `frontend/` to refresh transitive dev deps.
3. `bun audit` — record before/after count. Expected: critical gone; deep transitives (`ws` via jsdom, `fast-uri` via eslint/ajv, `postcss`, `@babel/core`) may persist with no newer patched version — document them as dev-only noise in the plan's Progress section, don't chase.
4. Verify: `bun run test` (225), `bun run typecheck`, `bun run lint`, `bun run build`.

**Affected**: `frontend/package.json`, `frontend/bun.lock`.

## P2 — Dead post-media API surface removal (audit item 3)

**Objective**: Delete the admin write endpoints the frontend stopped calling when the rich-text editor was removed (B1). Read side stays live: `PostResource` media list, `PostMediaCleanupService`, `SyncPostGalleryAction` via `PostObserver`.

**Routes to delete** — `backend/routes/api.php`:
- L54 `POST posts/{post}/media` → `uploadMedia`
- L55 `POST posts/{post}/media/batch` → `uploadMediaBatch`
- L56 `DELETE posts/{post}/media/{media}` → `deleteMedia`
- L57 `PUT posts/{post}/media/{media}` → `updateMedia`
- L58 `POST posts/{post}/media/inline` → `uploadInlineAttachment`
- L60 `POST posts/temp-draft` → `createTempDraft`
- L67 `POST pages/{page}/media/inline` → `PageController::uploadInlineAttachment`

**Controller cleanup**:
- `PostController`: remove `uploadMedia` (147), `deleteMedia` (187), `uploadInlineAttachment` (206), `updateMedia` (231), `uploadMediaBatch` (262), `createTempDraft` (300). Keep `index/store/show/update/destroy/preview`. Remove now-dead imports/usages: `PostMediaResource` (11), `PostMedia` (14), `PostMediaService` (15), constructor `$mediaService` (30–31).
- `PageController`: remove `uploadInlineAttachment` (111).
- Delete `backend/app/Services/PostMediaService.php` (creators at 33/68 reachable only via the orphaned endpoints). Grep whole backend first for other references.

**Tests** (contract change — handle before or with the deletion):
- `PostSyncGalleryTest.php` — 4 tests PUT `posts/{id}/media/{media}` (L252, 350, 379, 406) pin removed endpoints. Examine coverage intent: if they verify `sync_to_gallery` side-effects, re-target against `PUT /api/v1/admin/posts/{id}` (the surviving route that triggers `SyncPostGalleryAction` via `PostObserver`/`update`); drop tests that only exercised the removed route.
- `PostMediaOrphanCleanupTest.php` — L42/L103 use `->store()` disk uploads, not the API. Confirm it doesn't call removed routes; adjust only if it does.
- Regenerate OpenAPI: `composer scramble:export` (CI "API spec drift check" compares `storage/api-specs/openapi.json`).
- Verify: `./vendor/bin/pint`, `./vendor/bin/phpstan analyse` (regenerate baseline only if it references deleted code), `php artisan test`.

**Frontend**:
- Delete orphaned `AdminPostMedia` type — `frontend/src/lib/cms-admin-types.ts:243` (not imported anywhere).

**Affected**: `backend/routes/api.php`, `PostController`, `PageController`, `PostMediaService` (deleted), `PostSyncGalleryTest`, `PostMediaOrphanCleanupTest`, `storage/api-specs/openapi.json`, `frontend/src/lib/cms-admin-types.ts`.

## P3 — Taxonomy JSON-column drop (audit item 5)

**Objective**: End the two-sources-of-truth for taxonomy. Relational tables (C1) are the only source; drop the transitional JSON columns.

**Steps**
1. New migration `backend/database/migrations/2026_08_12_000003_drop_taxonomy_json_columns.php` — `dropColumn(['categories_json', 'tags_json'])` on `posts`; `down()` re-adds nullable json columns. Runs after backfill (000002) in order, so fresh installs still backfill then drop.
2. `Post.php` — remove `categories_json`, `tags_json` from `$fillable` (38–39) and `$casts` (63–64).
3. `backend/app/Support/Imports/WordPress/WordPressPostImporter.php` — remove JSON writes (194–195) and `[]` defaults (306–307). Relational sync via `syncTaxonomy` already mirrors (C1).
4. Tests:
   - `WordPressRestImportTest.php` — L146–147, 178, 213–214 assert `$post->categories_json`/`tags_json` → rewrite to assert relational rows (`$post->categories()->pluck('name')`, `$post->tags()->pluck('name')`).
   - `WordPressRestImportAuditTest.php` — L307–308 drop `categories_json`/`tags_json` from expected payload.
   - `PublicWireShapeSnapshotTest.php` — remove `categories_json`, `tags_json` from leak-guard lists (L521, 537, 553); they'd pass unchanged but the list should reflect reality.
   - `PublicPostContractTest.php` — remove same two entries (L63–64).
5. Frontend hint: `frontend/src/app/cms/dashboard/wordpress-import/page.tsx:152` — "Disimpan ke tags_json" → "Disimpan ke tabel tags".
6. Keep historical migration `2026_06_21_084235_add_categories_tags_json_to_posts.php` as-is (record of the transitional state).
7. Verify: `php artisan test`, `./vendor/bin/pint`, `./vendor/bin/phpstan analyse`, frontend `typecheck` + `lint`.

**Affected**: new migration, `Post.php`, `WordPressPostImporter.php`, 4 test files, `wordpress-import/page.tsx`.

## Progress

- ✅ **P1** — vitest `^3.2.6` (resolved 3.2.7). `bun audit`: 47 → 43 findings, **critical eliminated** (1 critical → 0, 20 high → 18). Remaining 43 are dev/test-time transitives at semver ceilings (postcss, ws via jsdom, fast-uri via ajv, @babel/core) — documented noise, no overrides forced. Frontend: 225 tests, typecheck, lint (0 errors), clean build all green.
- ✅ **P2** — 7 routes deleted; 6 `PostController` methods + `PageController::uploadInlineAttachment` removed; `PostMediaService` deleted; `cleanupOrphanedContentMedia` moved into `PostMediaCleanupService` (the wrapper's only live caller, from `update()` on both controllers); dead `diffAndCleanup` (zero callers) deleted; 4 API tests removed from `PostSyncGalleryTest` (10 unit tests covering `SyncPostGalleryAction` kept); `PostMediaOrphanCleanupTest` untouched (exercises only surviving routes — doubles as relocation coverage); `AdminPostMedia` type deleted; OpenAPI spec regenerated via CI's sqlite command. PHPStan baseline 535 → 533 (only the 2 stale entries).
- ✅ **P3** — drop migration `2026_08_12_000003_drop_taxonomy_json_columns.php`; `categories_json`/`tags_json` removed from `Post` fillable/casts; importer JSON writes removed; 4 assertion sites in `WordPressRestImportTest` rewritten to relational (`pluck('name')` — matches old JSON content exactly since `syncTaxonomy` stores labels as names); seed helpers cleaned in `WordPressRestImportTest` + `WordPressRestImportAuditTest`; leak-guard lists updated in both contract tests; frontend hint → "Disimpan ke tabel tags". Remaining `categories_json`/`tags_json` refs are migrations only (historical + backfill, correct).
- ⏳ Commits — pending user diff review.

## Verification (all phases)

- Backend: `./vendor/bin/pint && ./vendor/bin/phpstan analyse && php artisan test` (866 tests expected).
- Frontend: `bun run test && bun run typecheck && bun run lint && bun run build`.
- `composer scramble:export` + confirm `openapi.json` diff is only removed endpoints.

## Commit grouping (review diff with user before each commit)

1. `chore(frontend): bump vitest to 3.2.6 and refresh lockfile` — P1.
2. `refactor(backend): remove dead post-media admin API surface` — P2 (routes, controllers, service, tests, spec).
3. `refactor: drop taxonomy JSON columns, relational tables are source of truth` — P3.

Push only after user approval of diffs.

## Out of scope

- AUD-01 prod secrets rotation (user-only).
- OpenAPI codegen (deferred in C2 with documented blockers).
- Updater V2 reduction (freeze-growth documented in `ops/UPDATE-SYSTEM.md`).
