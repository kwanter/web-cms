# Plan: Architecture Audit Remediation 2026-08-13

## Objective

Resolve all critical and high findings from the 2026-08-13 architecture audit, and address the medium-severity findings that are cheap to fix. Leave low-severity items as tracked debt.

## Affected Areas

| Layer | Files |
|-------|-------|
| Backend model | `backend/app/Models/Post.php` |
| Backend controllers | `GalleryController.php`, `UploadController.php`, `MenuController.php`, `StatusController.php`, `UserController.php` |
| Backend service | `backend/app/Services/Media/MediaFileService.php` |
| Backend migrations | New: `add_hearing_date_index`, `add_taxonomy_reverse_indexes`, `fix_menus_url_nullable` |
| Backend tests | `PostCrudTest.php`, `GalleryController` tests, `MenuController` tests |
| Frontend lib | `frontend/src/lib/cms-admin/media.ts`, `frontend/src/lib/cms-admin/core.ts` |
| Frontend components | `application-editor.tsx` (blob leak) |
| Ops scripts | `ops/scripts/cpanel-deploy.sh` |
| Ops config | `ops/cpanel.env.template`, `backend/.env.example` |
| CI/CD | `.github/workflows/release.yml`, all 4 workflows (bun pin) |

## Steps

### Phase 1 — Critical fixes (data loss + security)

1. **C1: Add `author_id` to `Post::$fillable`**
   - Add `'author_id'` to the `$fillable` array in `Post.php`
   - Add test assertion in `PostCrudTest` verifying `author_id` is set after admin store
   - Run `php artisan test --filter=PostCrud`

2. **C2: Rotate production HMAC secret**
   - Generate new secret: `openssl rand -hex 32`
   - Update `backend/.env` (dev), `backend/.env.production` (build), `frontend/.env`, `frontend/.env.production`
   - Update cPanel production `.env` via phpMyAdmin or file manager
   - Update GitHub repo secret `BACKEND_API_SHARED_SECRET` via `gh secret set`
   - Document the rotation in `docs/audit-2026-08-13/` 
   - **Note: This step requires the user to apply the cPanel side — I cannot reach production**

### Phase 2 — High fixes (correctness + reliability)

3. **H1: Route GalleryController + UploadController through MediaFileService**
   - Extract shared `storeMediaFile` logic from `GalleryController` (lines 260-295)
   - Add `MediaFileService::storeFromUpload(Request, string $disk): MediaFile` method
   - Route `GalleryController.storeMediaFile`, `UploadController.uploadImage`, `UploadController.uploadAttachment` through it
   - Delete the inline duplicates
   - Add test verifying disk is always `public`

4. **H2: Route `cms-admin/media.ts` through `adminFormRequest`**
   - Rewrite `uploadMediaFile`, `bulkDownloadMediaFiles`, `replaceMediaFile`, `downloadMediaFile` to use `adminFormRequest`
   - Throw `AdminApiError` / `ValidationError` instead of generic `Error`
   - Add unit tests for error paths

5. **H3: Add V2 control-plane vars to env template**
   - Add 6 missing vars to `ops/cpanel.env.template`: `UPDATER_V2_ENABLED`, `UPDATER_CONTROL_ROOT`, `UPDATER_V2_NONCE_SESSION_HMAC_KEY`, `UPDATER_V2_NODE_UID`, `UPDATER_V2_NODE_GID`, `UPDATER_V2_BACKEND_PROBE_URL`
   - Fix `backend/.env.example` V2 comment (remove "not wired up yet")

6. **H4: Add post-deploy smoke check to `cpanel-deploy.sh`**
   - After `artisan up`, curl `/api/v1/health` and verify HTTP 200/204
   - If health check fails, print error + run `artisan down` automatically
   - Fix `git rev-parse` fallback to read `VERSION` file instead

7. **H5: Add index on `sipp_schedules.hearing_date`**
   - New migration: `2026_08_13_000001_add_hearing_date_index_to_sipp_schedules.php`
   - `$table->index(['is_active', 'hearing_date'])` composite — matches the public scope

### Phase 3 — Medium fixes (cheap wins)

8. **M2: Fix `menus.url` nullable validation**
   - New migration: make `menus.url` nullable (route-type menus have no URL)
   - Or: make `MenuController` store validation require URL when `link_type !== 'route'`

9. **M3: Align release pipeline gates with CI**
   - Add PHPStan to `release.yml` `backend-test` job
   - Add API-spec drift check to `release.yml`
   - Add `bun audit --production` + `check:client-boundary` to `release.yml` `frontend-test` job

10. **M4: Pin `bun-version` in all workflows**
    - Replace `bun-version: latest` with `bun-version: "1.3.14"` (current stable)

11. **M9: Add reverse-column indexes to taxonomy pivots**
    - New migration: add index on `category_id` in `post_category`, `tag_id` in `post_tag`

12. **M10: Fix CSRF fail-closed**
    - In `cms-admin/core.ts`, if XSRF cookie absent after `ensureCsrfToken()`, throw `AdminApiError(419, ...)` instead of proceeding silently

13. **M11: Fix blob URL leak in `application-editor.tsx`**
    - Use `useEffect` + `URL.revokeObjectURL` on cleanup (mirror `gallery-editor.tsx` pattern)

14. **M5: Extract shared editor-form hook**
    - Create `useEditorForm<T>(fetcher, saver, defaults)` hook in `frontend/src/hooks/`
    - Refactor `user-editor`, `statistic-editor`, `survey-editor` to use it first (smallest)
    - Leave `gallery-editor` and `application-editor` for a follow-up (they have file uploads)

### Phase 4 — Verification

15. **Run full test suites**
    - `bash ops/scripts/preflight.sh && cd backend && php artisan test`
    - `cd frontend && bun run typecheck && bun run test`
    - `cd frontend && bun audit --production`
    - `./vendor/bin/pint --dirty && ./vendor/bin/phpstan analyse`

16. **Commit in logical groups**
    - One commit per finding (C1, H1, H2, etc.)
    - Push with pre-push hook active (verifies both test suites)

## Notes / Constraints

- C2 (secret rotation) requires the user to apply the cPanel production side manually — I can prepare the new secret and update all local/CI copies, but cannot reach the live server
- M1 (controller domain logic extraction) is deferred — large refactor, no active bugs, lower ROI than the items above
- M6 (CSP unsafe-inline) deferred — requires nonce-based CSP architecture change
- M7 (component tests) deferred — separate effort, tracked as debt
- M8 (WordPress importer exception swallowing) deferred — fossilized migration code
- All new migrations will be included in the next `cms-export.sql` regeneration via `export-sqlite-to-mysql.py`

## Out of Scope

- L1–L10 (low-severity findings) — tracked as known debt, no active bugs
- Updater V2 refactoring — 11.8k LOC, working correctly, too risky to refactor without dedicated time
- WordPress importer overhaul — fossilized, one-time migration tool
- E2E test suite — no Playwright infrastructure on CI yet
- Public search fulltext vs LIKE — already resolved (LIKE on all drivers)
