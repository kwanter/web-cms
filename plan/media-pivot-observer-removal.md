# Implementation Plan: Media-Usage Pivot + Explicit Post Lifecycle Services (observer removal)

## Objective

Eliminate the two highest-friction hidden-coupling findings (audit P4 + P3):

1. **Replace JSON-column media-usage resolution with an indexed pivot.** `MediaUsageResolver::referencingPosts()` currently scans `posts.media_items` JSON with per-driver branches (`whereJsonContains` / SQLite `json_each` / `LIKE` fallback). Add a `post_media_file` pivot, backfill from the JSON, dual-write during transition, then make usage checks a single indexed `EXISTS` — deleting all three driver branches.
2. **Make post lifecycle explicit.** `PostObserver` (cache bust + audit + gallery sync on every event) and `MediaFile::booted()` (deleting/deleted/restored cascade via a `loadedGalleryItems` capture hack) move into explicit, transactional service methods invoked by controllers. Observers are deleted.

## Scope

**In:**
- Migration: `post_media_file` pivot (`post_id`, `media_file_id`, composite unique) + PHP backfill from `posts.media_items` JSON (portable SQLite/MySQL — no SQL-dialect backfill).
- `MediaReferenceSync` service: diff `media_items` JSON ids ↔ pivot rows; called from explicit write paths; `media:resync-references` command as safety net.
- `MediaUsageResolver` rewrite onto the pivot; JSON query branches deleted (keep `media_items` column — WordPress importer still writes it; dual-write keeps JSON authoritative until WP importer is archived).
- `CreatePost` / `UpdatePost` / `DeletePost` / `RestorePost` services wrapping `DB::transaction`: sanitize (model `saving` hook stays — it's data integrity, not orchestration) → write → `PublicCacheInvalidator::invalidate()` → `AuditLogger` → `SyncPostGalleryAction` → `PostMediaCleanupService` where applicable.
- Controllers call services; `PostObserver` registration deleted; `MediaFile::booted()` cascade moved into `MediaFileService` / `MediaTrashAction` (already service-backed).

**Out:**
- Dropping `posts.media_items` column (blocked on WordPress importer archival — separate future plan).
- Updater subsystem, Filament pages, frontend code (zero frontend changes — wire shapes unchanged).
- Gallery/Media CRUD behavior changes (cascade *semantics* preserved exactly; only the *mechanism* moves).

## Context (self-contained)

Headless CMS, `backend/` Laravel 12.60 (PHP 8.3+), SQLite in tests (forced by `phpunit.xml`) / MySQL 8 prod. SoftDeletes everywhere in the Post/MediaFile/GalleryItem triangle. Current coupling (from audit):

- `PostObserver` (`backend/app/Observers/PostObserver.php`): `created/updated` → invalidate + audit + `SyncPostGalleryAction`; `updated` short-circuits on `wasChanged('deleted_at')` (restore ordering); `deleted` mass-soft-deletes gallery items with 30-day `trash_expires_at` (bypasses item observers deliberately); `restored` re-cascades via `withoutGlobalScope(SoftDeletingScope::class)`.
- `MediaFile::booted()` (`backend/app/Models/MediaFile.php:102-125`): `deleting` captures linked gallery items into a public `loadedGalleryItems` property (DB FK would null `media_file_id` mid-force-delete); `deleted` force/soft-deletes them; `restored` restores them.
- `MediaUsageResolver` (`backend/app/Support/Media/MediaUsageResolver.php`): three dialect branches for "which posts reference this media id inside `posts.media_items` JSON"; consumers include `MediaFile` accessors (`is_used`, `usage_count`), `MediaFileController::destroy/trash` delete-protection, and `MediaFileService::usageData`.
- WordPress importer (`backend/app/Support/Imports/WordPressRestImporter.php`, gated by `WORDPRESS_IMPORT_ENABLED=false`) writes `Post` + `media_items` directly — any write path audit must account for it.
- Contract/wire: `media_items` is part of public/admin wire shapes (`PublicPostContractTest`, `MediaFileContractTest`, `PublicWireShapeSnapshotTest`) — this plan changes **no** wire shape.

Tests that pin current behavior (must stay green or be consciously rewritten): `PostCrudTest`, `PageCrudTest`, `PostSyncGalleryTest`, `PostMediaOrphanCleanupTest`, `PostPolicyAuthorizationTest`, `MediaFileCascadeTest`, `MediaFileUsageTest`, `MediaFileDeleteProtectionTest`, `MediaFileUsageQueryScopeTest`, `MediaFileStatsSqliteTest`, contract tests.

## Dependencies

- **Merge order: 3rd (last) of 3.** Hard dep on `plan/post-page-split.md` (controllers it extracts services from must already be split). Soft dep on `plan/cache-transport-simplify.md` (cache semantics frozen before migration; merge-order only).
- Operator awareness: DB migration + backfill runs on prod MySQL during cutover; dual-write window means a rollback of code (not data) is always safe — JSON stays authoritative until the final cutover of this plan.

## Files / Areas Likely Affected

| File | Change |
|------|--------|
| `backend/database/migrations/xxxx_create_post_media_file_pivot.php` | **New** — pivot + indexes |
| `backend/app/Services/Media/MediaReferenceSync.php` | **New** — JSON↔pivot diff sync |
| `backend/app/Console/Commands/ResyncMediaReferences.php` | **New** — `media:resync-references` |
| `backend/app/Support/Media/MediaUsageResolver.php` | Pivot `EXISTS` query; driver branches deleted |
| `backend/app/Actions/CreatePost.php`, `UpdatePost.php`, `DeletePost.php`, `RestorePost.php` | **New** (or `app/Services/Posts/` — match repo taste for Actions) |
| `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` + `PageController.php` | Call services; observers gone |
| `backend/app/Observers/PostObserver.php` | **Deleted** (+ registration in `AppServiceProvider`/model `#[ObservedBy]`) |
| `backend/app/Models/MediaFile.php` | `booted()` cascade removed; `loadedGalleryItems` hack removed |
| `backend/app/Services/Media/Actions/MediaTrashAction.php`, `MediaReplaceAction.php`, `MediaFileService.php` | Absorb cascade (destroy/trash/restore paths call gallery cascade inside transaction) |
| `backend/app/Support/Imports/WordPressRestImporter.php` (+ sub-importers) | Call `MediaReferenceSync` after media_items writes (gated code; minimal touch) |
| Tests above | Green; new: pivot backfill test, `MediaReferenceSyncTest`, lifecycle-service tests replacing observer tests |

## Implementation Steps

1. **[Recon — read-only]** Mutation-site audit: every `Post::create|->update()|->delete()|->restore()|->forceDelete()` and `MediaFile` mutation call site across `backend/app` (incl. gated WP importer, seeders, updater package). Output: table of site → current observer dependency → service routing decision. **Blocks step 4, not steps 2–3.**
2. **Pivot + backfill**: migration creates `post_media_file`; backfill command/seed step iterates posts, decodes `media_items`, inserts pivot rows (idempotent — safe to rerun). Test: backfill on fixture posts (SQLite), rerun = no dupes.
3. **`MediaReferenceSync` + resolver rewrite**: sync service diff-syncs on demand; `MediaUsageResolver` reads pivot; keep JSON-branch code paths in place but **unused** until step 5 (rollback insurance). Usage tests now assert pivot behavior.
4. **Dual-write wiring**: route every `media_items`-mutating write path (from step 1 audit) through `MediaReferenceSync`; wire `media:resync-references` as scheduled safety net. WP importer call site included.
5. **Lifecycle services**: extract `CreatePost/UpdatePost/DeletePost/RestorePost` (transactional, ordering copied verbatim from observer semantics — including the restore/soft-delete ordering subtlety documented in `PostObserver::updated`); controllers call services; delete `PostObserver` + registration.
6. **Media cascade extraction**: move `MediaFile::booted()` cascade into `MediaFileService::destroy` / `MediaTrashAction` / restore path, each inside `DB::transaction`; delete the `loadedGalleryItems` capture hack. Cascade tests must pass unmodified where possible.
7. **JSON branch removal**: after backfill verified + dual-write soaked (one release cycle), delete the three dialect branches from `MediaUsageResolver` and the `MediaFileStatsSqliteTest`-style driver shims that only existed for them. Mark this as its own commit — it is the point of no return for rollback-by-code.
8. Full verification + reviewer gate.

## Acceptance Criteria

- `grep -rn "json_each\|whereJsonContains\|media_items', 'like" backend/app/Support/Media/` returns nothing after step 7.
- `grep -rn "ObservedBy\|PostObserver" backend/app --include="*.php"` returns nothing after step 5 (model-level `saving` sanitize hook in `Post::booted` remains — that one is intentional).
- `MediaFile` model has no `booted()` lifecycle cascade and no public `loadedGalleryItems` property.
- Delete-protection semantics unchanged: trashing/deleting a referenced file still 422s with `safe_to_delete: false` (tests prove).
- Wire shapes unchanged: all contract tests green unmodified.
- Backfill idempotent; `media:resync-references` converges pivot to JSON (property-style test: run twice, second run = zero changes).
- Pint + PHPStan clean; full backend suite green.

## Verification / Tests

```bash
cd backend
composer test                         # full suite incl. cascade/usage/delete-protection tests
./vendor/bin/pint --test
./vendor/bin/phpstan analyse
php artisan media:resync-references   # against local seeded DB; run twice, diff = empty
```

MySQL parity (pre-merge, operator machine or CI job with MySQL service): run migration + backfill + `MediaFileUsageTest` against MySQL 8 once — SQLite tests cannot prove the pivot's MySQL index behavior.

## Git

Branch: `feature/media-pivot-observer-removal`. Commit per step; steps 2–4 and 5–6 are independently revertible; step 7 ships only after step 4's release has soaked in prod.

## Integration Notes

- **Merge order: 3rd of 3** — after `plan/post-page-split.md` (hard: controller shape) and `plan/cache-transport-simplify.md` (soft: merge sequence).
- Overlap: `routes/api.php` untouched; `Admin/PostController.php`+`PageController.php` touched (rebases on plan 1); no frontend files.
- Rollback story: code rollback safe until step 7 (JSON authoritative, pivot derived). After step 7, rollback requires re-running backfill — call this out in release notes.
- Located at `plan/media-pivot-observer-removal.md` per operator instruction (2026-09-10); supersedes root `plan-*.md` convention this round.

## Delegation Strategy

| Step | Owner | Parallel batch | Why |
|------|-------|----------------|-----|
| 1 | explore (read-only recon) | A | Large-scale grep-audit across backend incl. gated importer — bloats builder context; report is a table |
| 2 | builder | – | Migration + backfill — single-file-surface, DB-risk work stays with one owner |
| 3 | builder | – | Sync service + resolver — depends directly on 2 |
| 4 | builder | – | Write-path wiring — depends on 1 (audit results) + 3 |
| 5 | tester | B | Lifecycle-service tests written against step-3/4 code while builder starts 6? No — same model files; tester runs after 6 |
| 6 | builder | – | Cascade extraction — depends on 3 |
| 7 | builder | – | Branch removal — gated on soak window; smallest diff of the plan |
| 8a | tester | C | Full suite + resync idempotence verification in isolation |
| 8b | reviewer | – (after C) | Read-only gate: authz/cascade semantics vs repo standards, WP-importer touch review |

Batch A = step 1 (runs immediately, parallel with step 2 prep). Batch B folded into C (steps 5–6 share files; honest sequencing is sequential). Batch C = step 8a. Recon→build parallelism is the only real speedup; everything else is a dependency chain by design (DB-risk plan — deliberately not parallelized).
