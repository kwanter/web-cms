# Gallery Video Poster Implementation Plan

> **For agentic workers:** Use a fresh specialist per task where available. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate and persist a real thumbnail for uploaded gallery videos, with a manual poster fallback.

**Architecture:** The frontend captures a frame from the selected local video and submits the poster as `thumbnail_file`. A small backend storage service stores it under a dedicated public-disk prefix and writes the path to existing `thumbnail_path`; managed posters are deleted on replacement or permanent gallery deletion. No schema migration and no FFmpeg dependency.

**Tech Stack:** Laravel 12 / PHP 8.3 / PHPUnit; Next.js 16 / React 19 / TypeScript / Vitest; browser video/canvas APIs; Laravel public Storage disk.

---

## File Map

| File | Responsibility |
| --- | --- |
| `backend/app/Services/Media/Actions/GalleryThumbnailStorage.php` | Store posters and delete only files in the managed poster directory. |
| `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php` | Validate and persist optional `thumbnail_file` on create/update. |
| `backend/app/Models/GalleryItem.php` | Schedule managed poster cleanup after force delete commits. |
| `backend/tests/Unit/Services/Media/GalleryThumbnailStorageTest.php` | Pin managed-path storage/deletion behavior. |
| `backend/tests/Feature/Api/V1/Admin/GalleryThumbnailUploadTest.php` | Pin API validation, save, replacement, soft delete, and force-delete lifecycle. |
| `frontend/src/lib/video-poster.ts` | Capture a bounded JPEG poster from a local video file. |
| `frontend/src/lib/video-poster.test.ts` | Pin frame capture, failures, and temporary URL cleanup. |
| `frontend/src/components/cms/gallery-editor.tsx` | Generate/preview poster, support manual fallback, submit multipart poster. |
| `frontend/src/components/cms/gallery-editor.test.tsx` | Pin editor capture, fallback, and multipart payload behavior. |
| `docs/ARCHITECTURE.md` | Document the new storage helper/test seam. |

## Task 1: Add Managed Poster Storage

**Files:**
- Create: `backend/tests/Unit/Services/Media/GalleryThumbnailStorageTest.php`
- Create: `backend/app/Services/Media/Actions/GalleryThumbnailStorage.php`

- [ ] **Step 1: Write failing storage tests**

Test that an `UploadedFile::fake()->image()` is stored under `gallery/thumbnails/`; `deleteManaged()` removes that generated file; an arbitrary legacy path such as `uploads/manual.jpg` is preserved.

- [ ] **Step 2: Run the test and verify RED**

Run from `backend/`:

```bash
php artisan test tests/Unit/Services/Media/GalleryThumbnailStorageTest.php
```

Expected: FAIL because `GalleryThumbnailStorage` does not exist.

- [ ] **Step 3: Implement the storage helper**

Add `store(UploadedFile $file): string` using `$file->store('gallery/thumbnails', 'public')`; throw `RuntimeException` if storage returns false. Add `deleteManaged(?string $path): void` that deletes only normalized paths directly under `gallery/thumbnails/` with a JPEG/PNG/WebP extension. It must not delete arbitrary paths.

- [ ] **Step 4: Run the storage tests**

Run the command from Step 2. Expected: all storage tests pass.

## Task 2: Accept Posters and Clean Up Replaced/Deleted Files

**Files:**
- Create: `backend/tests/Feature/Api/V1/Admin/GalleryThumbnailUploadTest.php`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php`
- Modify: `backend/app/Models/GalleryItem.php`
- Modify: `backend/app/Services/Media/MediaFileService.php`

- [ ] **Step 1: Write failing create/upload tests**

Use `Storage::fake('public')`, an `admin_it` user, `UploadedFile::fake()->create('clip.mp4', 100, 'video/mp4')`, and `UploadedFile::fake()->image('poster.jpg')`. POST multipart `/api/v1/admin/gallery`; assert 201, `thumbnail_path` starts with `gallery/thumbnails/`, and the poster exists on the public disk. Add a bad-poster test using a PDF renamed `poster.jpg`; expect 422 and no poster stored.

- [ ] **Step 2: Run the focused tests and verify RED**

Run from `backend/`:

```bash
php artisan test tests/Feature/Api/V1/Admin/GalleryThumbnailUploadTest.php
```

Expected: poster upload is ignored/rejected because `thumbnail_file` is not accepted yet.

- [ ] **Step 3: Validate and store `thumbnail_file`**

Inject `GalleryThumbnailStorage` into `GalleryController`. Add validation `thumbnail_file => ['nullable', 'file', ...AllowedUploads::rules('image'), 'max:2048']` to both store and update. When present, store it and persist the returned path into `thumbnail_path`. If the gallery DB operation throws, delete the newly stored managed poster before rethrowing.

- [ ] **Step 4: Add replacement and delete lifecycle tests before cleanup code**

Add tests that update a gallery item with a new poster (new poster stored, old managed poster removed), soft-delete the gallery item (poster remains for restore), and force-delete the item (poster is removed after DB commit). Add a direct helper test for a legacy `thumbnail_path` outside the managed directory and assert it is never removed.

- [ ] **Step 5: Run lifecycle tests and verify expected RED**

Run the focused test file. Expected: upload tests pass; replacement and force-delete cleanup tests fail until cleanup hooks are added; soft-delete preservation passes.

- [ ] **Step 6: Implement lifecycle cleanup**

On update, capture the old path; after a successful transaction, call `deleteManaged()` only when the path changed. On `GalleryItem::forceDeleted`, schedule `deleteManaged($thumbnailPath)` with `DB::afterCommit()` so all force-delete callers (controller, media cascade, post-gallery sync, trash purge) clean posters. Do not delete on soft delete.

- [ ] **Step 7: Re-run backend thumbnail tests**

Run `php artisan test tests/Unit/Services/Media/GalleryThumbnailStorageTest.php tests/Feature/Api/V1/Admin/GalleryThumbnailUploadTest.php`. Expected: all pass.

## Task 3: Capture a Poster in the Browser

**Files:**
- Create: `frontend/src/lib/video-poster.ts`
- Create: `frontend/src/lib/video-poster.test.ts`

- [ ] **Step 1: Read the installed Next.js client-component guide**

From `frontend/`, read `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md` and the CSS guide if the editor layout changes. If dependencies are missing, run `npm ci` first; do not symlink `node_modules` across worktrees.

- [ ] **Step 2: Write failing poster-capture tests**

Using Vitest/jsdom, stub `URL.createObjectURL`/`revokeObjectURL`, mock a video element that emits `loadeddata` with nonzero video dimensions, and mock canvas `getContext().drawImage()` plus `toBlob()`. Assert a JPEG `File` is returned, frame dimensions are downscaled to at most 1280px wide, and the object URL is revoked. Add failure tests for video `error`, zero dimensions, and failed canvas encoding.

- [ ] **Step 3: Verify RED**

Run from `frontend/`:

```bash
npx vitest run src/lib/video-poster.test.ts
```

Expected: FAIL because the helper does not exist.

- [ ] **Step 4: Implement `captureVideoPoster(file)`**

Create a temporary object URL; load a muted video element with `preload="auto"`; wait for the first decoded frame or error with a 10-second timeout; draw the frame to a canvas scaled to maximum width 1280; encode JPEG at quality 0.8; reject null/oversize (>2 MB) output; revoke the object URL in `finally`; return `new File([blob], 'video-poster.jpg', { type: 'image/jpeg' })`.

- [ ] **Step 5: Run poster helper tests**

Run the command from Step 3. Expected: success, failure, and cleanup cases all pass.

## Task 4: Integrate Capture and Manual Fallback in GalleryEditor

**Files:**
- Modify: `frontend/src/components/cms/gallery-editor.tsx`
- Modify: `frontend/src/components/cms/gallery-editor.test.tsx`

- [ ] **Step 1: Add failing editor tests**

Test selecting a video calls `captureVideoPoster` and shows the generated poster; selecting a manual image overrides it; capture failure shows a recovery message and prevents Save until a manual poster is selected; saving a video sends both `file` and `thumbnail_file` in `FormData`; editing an existing video with no poster can save a manual poster without reuploading the video.

- [ ] **Step 2: Verify RED**

Run from `frontend/`:

```bash
npx vitest run src/components/cms/gallery-editor.test.tsx
```

Expected: new poster-generation and multipart assertions fail.

- [ ] **Step 3: Implement editor poster state and file handling**

Add `thumbnailFile`, `thumbnailPreviewUrl`, `posterCaptureError`, and `posterCapturing` state. Generate a poster on local video selection, ignore stale capture results with a monotonically increasing request id, create/revoke object URLs with effects, and provide a manual `accept="image/jpeg,image/png,image/webp"` file input for replacement/fallback. Use an `<img>` for the poster preview, never a video element with an image source.

- [ ] **Step 4: Add multipart poster submission and save guard**

Submit through existing `adminFormRequest`. If `currentFile` or `thumbnailFile` exists, append all non-file form fields, append `file` only when a new primary file exists, and append `thumbnail_file` when present. For a new video or an existing video without a poster, block Save until a generated/manual poster exists. Preserve the old `thumbnail_path` when an existing video already has one and no replacement is selected.

- [ ] **Step 5: Run GalleryEditor tests and lint**

Run from `frontend/`:

```bash
npx vitest run src/components/cms/gallery-editor.test.tsx
npx eslint src/components/cms/gallery-editor.tsx src/components/cms/gallery-editor.test.tsx src/lib/video-poster.ts src/lib/video-poster.test.ts
```

Expected: editor tests pass and ESLint exits 0.

## Task 5: Lifecycle Documentation and Full Verification

**Files:**
- Modify: `docs/ARCHITECTURE.md`

- [ ] **Step 1: Document the thumbnail storage seam**

Add `GalleryThumbnailStorage` to the media storage/action section, stating its managed path prefix and that `thumbnail_path` remains the public wire path.

- [ ] **Step 2: Run backend verification**

Run from `backend/`:

```bash
php artisan test
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Admin/GalleryController.php app/Models/GalleryItem.php app/Services/Media/Actions/GalleryThumbnailStorage.php app/Services/Media/MediaFileService.php tests/Feature/Api/V1/Admin/GalleryThumbnailUploadTest.php tests/Unit/Services/Media/GalleryThumbnailStorageTest.php
./vendor/bin/phpstan analyse --no-progress --memory-limit=1G
```

Expected: full backend tests pass, Pint passes, and PHPStan reports no errors.

- [ ] **Step 3: Run frontend verification**

Run from `frontend/`:

```bash
npm test
npm run typecheck
npm run lint
```

Expected: tests and typecheck pass; lint reports no new error in changed files.

- [ ] **Step 4: Review the diff**

Confirm posters only come from the captured/manual image, only generated-prefix files are deleted, soft delete preserves posters, failed DB writes remove newly stored posters, and no FFmpeg dependency or database migration was added.
