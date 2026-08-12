# Plan A: Quick wins — items 1, 2, 4, 5, 6

From Round-4 review. Five targeted fixes, all low-risk.

## A1 — Release pipeline fail-closed (review item 1)

**Problem**: `release.yml` builds with placeholder secrets/URLs and the secret scanner passes while scanning nothing.

**Affected**: `.github/workflows/release.yml`, `frontend/scripts/scan-secrets.mjs`

**Steps**:
1. Remove all `|| 'fallback'` env defaults in the `build` job:
   - L164: `PRODUCTION_API_URL` — hard-require `vars.PRODUCTION_API_URL`
   - L304: `NEXT_PUBLIC_BACKEND_API_BASE_URL` — hard-require `vars.NEXT_PUBLIC_BACKEND_API_BASE_URL`
   - L306–307: `BACKEND_API_SHARED_SECRET` / `BACKEND_API_BUILD_SHARED_SECRET` — hard-require `secrets.*` (no canary fallback)
2. L223–228: remove the `example.com` skip in preflight — if we're fail-closed on the URL, the placeholder case never reaches preflight.
3. L331–332, 381–382: same secret env lines for scan steps — hard-require.
4. L409–411: remove the `SIGNING_KEY` empty-skip + `exit 0`. If signing key is absent, fail the build. (The existing `upload-artifact` `if-no-files-found: error` was the implicit gate — make it explicit.)
5. `scan-secrets.mjs:200–202`: change the zero-secrets exit from `process.exit(0)` to `console.error(...) + process.exit(1)`. If no real secrets are configured, the scan failed, not passed.

**Risk**: release.yml changes can't be tested locally — they run only in GitHub Actions. The `production-release` environment already requires manual approval, so the first real release after this change will surface any misconfiguration immediately.

## A2 — cpanel-deploy.sh maintenance-mode trap (review item 2)

**Problem**: failed migration leaves production `artisan down` with no recovery.

**Affected**: `ops/scripts/cpanel-deploy.sh`

**Steps**:
1. After `artisan down` (L52), add: `trap '$PHP "$BACKEND/artisan" up' EXIT`
2. Remove the explicit `artisan up` at L93 (the trap handles it on success too — or keep it and let the trap be redundant on success).

**Risk**: none — the trap fires on all exits including success, guaranteeing `up` always runs.

## A3 — Delete dead Scan cluster (review item 4)

**Problem**: `ReportGeneratorService` + `ScanResult` + `ScanFinding` + 2 migrations have zero callers.

**Affected**:
- `backend/app/Services/Scan/ReportGeneratorService.php` (delete)
- `backend/app/Models/ScanResult.php` (delete)
- `backend/app/Models/ScanFinding.php` (delete)
- `backend/database/migrations/2026_03_27_000000_create_scan_results_table.php` (delete)
- `backend/database/migrations/2026_03_27_000001_create_scan_findings_table.php` (delete)

**Steps**:
1. Grep entire backend for any remaining references to `ReportGeneratorService`, `ScanResult`, `ScanFinding` — verify zero app callers (already confirmed: `ProjectScanCommand` injects only the 4 live services).
2. Delete the 5 files.
3. Regenerate phpstan baseline (should shrink by whatever entries referenced these files).
4. Run `composer test`.

**Risk**: zero — dead code deletion.

## A4 — Menu cycle protection (review item 5)

**Problem**: two-node cycle (A→B, B→A) passes validation, causes infinite recursion in `buildTreeNode`/`deleteMenuRecursive`.

**Affected**: `backend/app/Http/Controllers/Api/V1/Admin/MenuController.php`

**Steps**:
1. `reorder()` (L139): after the self-parenting check, add a batch-level cycle check — build a parent-id map from the submitted items + existing menus not in the batch, then detect cycles via visited-set traversal. Reject with 422 if any cycle found.
2. `buildTreeNode()` (L170): add a `$visited` set parameter; if `$menu->id` is already visited, stop recursion.
3. `deleteMenuRecursive()` (L186): same visited-set guard.
4. Add test: `MenuCycleTest` — submit A.parent=B, B.parent=A, assert 422. Also test `buildTreeNode` with a pre-existing cycle in DB (defensive depth guard).

**Risk**: low — cycle check is additive validation; depth guard is defensive only.

## A5 — GalleryController soft-delete authorization (review item 6)

**Problem**: soft-delete path (`moveToTrash`) has no gate check — any staff can trash any item.

**Affected**: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`

**Steps**:
1. L168 (before `$gallery_item->moveToTrash()`): add `Gate::authorize('trash', $gallery_item)`.
2. Check `GalleryItemPolicy` — if no `trash` method exists, add one (same rules as `delete`: admin_it only, or owner). Check what `MediaFilePolicy::trash` does for consistency.
3. Add/update test: assert staff role gets 403 on soft-delete of another user's gallery item.

**Risk**: low — adds a missing authorization check.

## Verification

- Backend: `./vendor/bin/pint && ./vendor/bin/phpstan analyse --memory-limit=1G && php artisan test`
- Frontend: `bun run typecheck` (if `AdminPostMedia` type or similar frontend types change — they don't here)
- CI-only: release.yml changes validate on next release run

## Out of scope

- Items 3, 7–12 (separate plans).
