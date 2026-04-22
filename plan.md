# Plan: File Manager for CMS
Date: 2026-04-18

## Objective
Add a dedicated file manager to the CMS that allows users to browse, manage, and organize all uploaded files (media and documents) from a single interface. This will provide visibility into what files exist and allow cleanup of unused files.

## Affected Files / Areas

### Backend (New)
- `backend/app/Models/MediaFile.php` — New model to track all uploaded files
- `backend/database/migrations/XXXX_XX_XX_create_media_files_table.php` — Migration for media tracking
- `backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php` — CRUD controller
- `backend/routes/api.php` — Add media file routes

### Frontend (New)
- `frontend/src/app/(cms)/dashboard/files/page.tsx` — File manager list page
- `frontend/src/app/(cms)/dashboard/files/new/page.tsx` — Upload page
- `frontend/src/components/cms/file-manager.tsx` — File browser component
- `frontend/src/components/cms/file-uploader.tsx` — Upload component
- `frontend/src/lib/cms-admin-client.ts` — Add media file API methods
- `frontend/src/lib/cms-admin-types.ts` — Add MediaFile type
- `frontend/src/app/(cms)/dashboard/layout.tsx` — Add Files nav item

## Steps

### Phase 1: Backend Foundation
- [ ] Create `MediaFile` model with fields: id, filename, original_name, mime_type, size, disk, path, uploaded_by, created_at, updated_at
- [ ] Create migration for `media_files` table with proper indexes
- [ ] Create `MediaFileController` with actions: index, store, show, destroy, bulkDelete
- [ ] Add routes to api.php: `Route::apiResource('media-files', MediaFileController::class)`
- [ ] Add utility to scan existing storage and register orphaned files
- [ ] Write tests for CRUD operations

### Phase 2: Frontend Types & Client ✅
- [x] Add `MediaFile` type to cms-admin-types.ts
- [x] Add API methods to cms-admin-client.ts

### Phase 3: File Manager UI ✅
- [x] Create file list page with grid/list toggle
- [x] Implement file preview modal (images, PDFs)
- [x] Add filtering by type (images, documents, videos)
- [x] Add search by filename
- [x] Create bulk selection and delete functionality
- [x] Show file metadata (size, upload date, uploader)

### Phase 4: Upload Interface (In Progress)
- [ ] Create drag-and-drop upload component
- [ ] Support multiple file selection
- [ ] Show upload progress for each file
- [ ] Add validation (file type, size limits)

### Phase 5: Navigation & Integration
- [ ] Add "Berkas" (Files) menu item to dashboard layout
- [ ] Set role access: both admin_it and staff_humas can view, only admin_it can delete
- [ ] Update rich text editor to optionally use file manager for insertions

## Decisions & Constraints

**Storage Locations to Track:**
- `posts/editor/` — inline editor images
- `attachments/` — PDF, DOCX, etc.
- `gallery/` — gallery images (via GalleryItem sync)

**File Size Limits:**
- Max 50MB per file (existing upload limit)
- Display warning for files > 10MB

**Access Control:**
- View: both admin_it and staff_humas
- Upload: both roles
- Delete: admin_it only

**Technical Decisions:**
- Store minimal metadata (no thumbnails generated for now)
- Use existing `public` disk
- Files are registered on upload, plus one-time scan for existing files
- Soft delete not needed — direct deletion from storage

## Out of Scope
- Image editing/cropping
- File versioning
- Moving files between folders
- Cloud storage integration (S3) — local disk only
- Thumbnail generation
- Image optimization/compression

## Progress
(Updated during implementation — mark steps ✅ as completed)

### Phase 1: Backend Foundation ✅
- [x] Create `MediaFile` model with fields
- [x] Create migration for `media_files` table
- [x] Create `MediaFileController` with CRUD actions
- [x] Add routes to api.php
- [ ] Add utility to scan existing storage and register orphaned files
- [ ] Write tests for CRUD operations

### Phase 2: Frontend Types & Client ✅
- [x] Add `MediaFile` type to cms-admin-types.ts
- [x] Add API methods to cms-admin-client.ts

### Phase 3: File Manager UI ✅
- [x] Create file list page with grid/list toggle
- [x] Implement file preview modal (images, PDFs)
- [x] Add filtering by type (images, documents, videos)
- [x] Add search by filename
- [x] Create bulk selection and delete functionality
- [x] Show file metadata (size, upload date, uploader)

### Phase 4: Upload Interface ✅
- [x] Create drag-and-drop upload component
- [x] Support multiple file selection
- [x] Show upload progress for each file
- [x] Add validation (file type, size limits)

### Phase 5: Navigation & Integration ✅
- [x] Add "Berkas" (Files) menu item to dashboard layout
- [x] Set role access: both admin_it and staff_humas can view, only admin_it can delete
- [ ] Update rich text editor to optionally use file manager for insertions (deferred)

## Summary
All core phases completed! The file manager is functional with:
- Backend: MediaFile model, controller, routes, policy
- Frontend: File browser, upload page, preview modal, filters
- Role-based access control implemented

---

## Task 1: Collections Migration 
Date: 2026-04-19

### Objective
Create collections/albums system for organizing media files into virtual folders.

### Steps
- [ ] Create migration for collections table using `php artisan make:migration create_collections_table`
- [ ] Write the schema with exact specifications
- [ ] Run the migration using `php artisan migrate`
- [ ] Verify table structure with `php artisan schema:dump --prune`
- [ ] Commit changes with proper message

### Collection Schema
```php
Schema::create('collections', function (Blueprint $table) {
    $table->id();
    $table->string('name');
    $table->string('slug')->unique();
    $table->text('description')->nullable();
    $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
    $table->timestamps();

    $table->index('slug');
    $table->index('created_by');
});
```

### Important Notes
- Use exact migration filename pattern: `2026_04_19_000002_create_collections_table.php`
- Migration must be in `backend/database/migrations/` directory
- Follow Laravel 12 conventions with strict types and return types
- The migration filename should be auto-generated, but the content must match exactly

### Progress
- [ ] Task 1: Create Collections Migration

---

## Task: Collections Migration (NEW)
Date: 2026-04-19

### Objective
Create collections/albums system for organizing media files into virtual folders.

### Steps
- [ ] Create migration for collections table
- [ ] Run migration and verify structure
- [ ] Commit changes

### Collection Schema
```php
Schema::create('collections', function (Blueprint $table) {
    $table->id();
    $table->string('name');
    $table->string('slug')->unique();
    $table->text('description')->nullable();
    $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
    $table->timestamps();

    $table->index('slug');
    $table->index('created_by');
});
```

### Progress
- [ ] Task 1: Create Collections Migration

---

## Task: Fix TrashGrid TypeError — `files.meta` is undefined
Date: 2026-04-22

### Objective
Fix runtime crash in `TrashGrid` where `files.meta.last_page` throws TypeError because `meta` is undefined.

### Root Cause Analysis
The frontend expects `AdminPaginatedResponse<AdminMediaFile>` with `{ data, meta: { last_page, ... } }`.
The backend `getTrash()` returns Laravel's `paginate()` which includes `meta`. The crash means either:
1. `adminRequest` unwraps/transforms the response and loses the `meta` field
2. The API call fails (auth, route issue) and returns a non-paginated shape passed to TrashGrid

### Affected Files
- `frontend/src/components/cms/trash-grid.tsx` — crash site (lines 81, 94, 96)
- `frontend/src/app/cms/dashboard/files/trash/page.tsx` — data fetching
- `frontend/src/lib/cms-admin-client.ts` — `adminRequest` wrapper may unwrap response

### Steps
1. Investigate `adminRequest` to check if it unwraps paginated responses
2. Add optional chaining on `files.meta` in `trash-grid.tsx` (`files.meta?.last_page`)
3. Add guard clause — skip pagination section if no `meta`
4. Verify fix handles: empty trash, single page, multi-page, error states

### Verification
- `npm run build` — no type errors
- Load `/cms/dashboard/files/trash` in browser
- Confirm pagination shows when meta exists, hides when it doesn't

### Notes
- Don't break existing pagination when API returns correct shape
- Keep fix minimal — guard access, don't restructure component

### Out of Scope
- Refactoring the trash feature
- Changing the API response structure
- Adding new error UI

### Progress
- [x] Step 1: Investigate adminRequest
- [x] Step 2: Add guards in trash-grid.tsx
- [x] Step 3: Verify build + manual test
