# Profile and Logo Image Sources Implementation Plan

**Goal:** Add media-library selection for profiles and direct upload for logos.

**Architecture:** The profile API accepts an exclusive media-file ID or upload;
the server validates and copies selected bytes into profile-owned storage.
The settings page uploads logos through the existing media API and stores the
returned URL only when the administrator saves settings.

**Tech stack:** Laravel 12, React, Next.js, PHPUnit, Vitest.

## Slice 1: Personnel photo from Berkas

- [ ] Add backend feature tests to
  `backend/tests/Feature/Api/V1/Admin/PersonnelProfileCrudTest.php` covering
  creation and replacement from a media ID, a missing or trashed file, invalid
  bytes, oversized data, both sources supplied, copy failure, transaction failure,
  and preservation of original media after profile replacement and deletion.
  Run `php artisan test --filter=PersonnelProfileCrudTest` and verify new cases
  fail before implementation.
- [ ] Update `backend/app/Http/Controllers/Api/V1/Admin/PersonnelProfileController.php`
  to authorize the existing route, validate exclusive source selection, inspect
  the actual file bytes and size, copy into a unique `personnel-profiles/` path,
  and preserve transaction cleanup. Never accept a client-provided storage path.
  Re-run the focused tests and verify the upload-only path remains green.
- [ ] Extend `frontend/src/components/cms/personnel-profile-editor.test.tsx` with
  media selection, switching sources, preview, edit-without-replacement, and
  failed save cases. Run the focused suite and confirm the new cases fail.
- [ ] Update `frontend/src/components/cms/personnel-profile-editor.tsx` to use
  the existing `MediaLibraryBrowser`, submit only the selected media ID or the
  local upload, preserve 3:4 preview and dirty-state behavior, and re-run tests.

## Slice 2: Direct logo upload

- [ ] Extend `frontend/src/app/cms/dashboard/settings/page.test.tsx` to cover
  direct uploads for WBK and WBBM, selected URL persistence on Save All, failed
  upload preserving the old URL, out-of-order completions, and changing or
  clearing the selection during an upload. Verify the tests fail first.
- [ ] Update `frontend/src/app/cms/dashboard/settings/page.tsx` to use
  `uploadMediaFile`, keep each logo's upload state isolated, ignore stale upload
  completions, report failures, and retain the existing Berkas picker and save
  contract. Re-run the focused tests.

## Verification

- [ ] Run backend focused and full tests, Pint and Larastan.
- [ ] Run frontend focused and full tests, typecheck, lint, and validation build.
- [ ] Review media lifecycle, permissions, error paths, and the diff. Exercise
  desktop and mobile in the isolated development environment when available.
- [ ] Do not deploy or publish without separate approval. Keep existing SQL and
  release artifacts untouched.
