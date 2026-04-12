# Plan: Multiple Media Upload for Posts

**Date:** 2026-04-12
**Status:** Draft
**Objective:** Allow selecting and uploading multiple images/videos at once when adding or editing a post.

---

## Affected Areas

### Backend
- `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` — add `uploadMediaBatch` method
- `backend/routes/api.php` — add batch upload route
- `backend/app/Http/Requests/Api/V1/Admin/StorePostRequest.php` — (no changes needed)

### Frontend
- `frontend/src/components/cms/post-editor.tsx` — switch to `<input multiple>`, update `handleAddMedia`
- `frontend/src/lib/cms-admin-client.ts` — add `adminUploadBatch` helper (optional, inline is fine)

---

## Steps

### Backend

- [ ] **1.** Add `uploadMediaBatch(Request $request, Post $post)` method to `PostController`
  - Accept `files[]` array of files (max 20 per batch, 50MB each)
  - Validate each file type: `mimes:jpg,jpeg,png,gif,webp,mp4,webm,mov`
  - Store each in `storage/posts/{post_id}/media/`
  - Create `PostMedia` record for each file
  - Return array of created `PostMediaResource` objects

- [ ] **2.** Add route: `POST posts/{post}/media/batch` in `routes/api.php`

### Frontend

- [ ] **3.** In `post-editor.tsx`, update the file input:
  - Add `multiple` attribute to the `<Input type="file">`
  - Add `webkitdirectory` hint in `accept` attribute

- [ ] **4.** Rewrite `handleAddMedia(file: File)` → `handleAddMedia(files: FileList | File[])`
  - Accept both single `File` (from change event) and `FileList`
  - Loop through all files and `await Promise.all([...])` concurrent uploads
  - Track per-file upload state (not just one global `uploadingMedia` flag)
  - Disable the input during upload; re-enable after all complete

- [ ] **5.** Update the upload hint text to reflect multiple-file support

---

## Decisions & Constraints

- **No existing endpoint** — create a dedicated batch endpoint rather than patching the single-file one, to avoid breaking existing callers (Filament admin may use the original endpoint).
- **Concurrent uploads** — fire all requests in parallel via `Promise.all`. This is faster and simpler than sequential, and each file upload is independent.
- **Max 20 files per batch** — reasonable UX guard rail matching typical CMS behavior.
- **No new backend dependencies** — reuse existing `Str::startsWith` MIME-type detection from the single-file endpoint.

---

## Out of Scope

- Drag-and-drop reordering of media (already exists as sort-order based)
- Bulk delete in the list view
- Video thumbnail generation
- Transcoding or media optimization
- Changing the per-media `sync_to_gallery` toggle UI

---

## Progress

- [x] Step 1 — Backend batch upload endpoint
- [x] Step 2 — Backend route registration
- [x] Step 3 — Frontend multi-file input
- [x] Step 4 — Frontend concurrent upload handler
- [x] Step 5 — Frontend upload hint text
