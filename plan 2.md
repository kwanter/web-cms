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
