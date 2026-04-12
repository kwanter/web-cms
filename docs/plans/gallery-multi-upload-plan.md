# Plan: Multi-Media Gallery Admin with Batch Upload

**Date:** 2026-04-12
**Status:** Draft
**Objective:** Create gallery admin pages (list + new/edit) with multi-file batch upload support, mirroring the pattern established for posts.

---

## Affected Areas

### Backend
- `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php` — add `storeBatch` method
- `backend/routes/api.php` — add batch route

### Frontend
- `frontend/src/app/(cms)/dashboard/gallery/page.tsx` — gallery list page
- `frontend/src/app/(cms)/dashboard/gallery/new/page.tsx` — "Add Multiple" batch create page
- `frontend/src/app/(cms)/dashboard/gallery/[id]/edit/page.tsx` — single item edit page
- `frontend/src/components/cms/gallery-editor.tsx` — keep as single-item editor
- `frontend/src/components/cms/gallery-list.tsx` — new reusable gallery list + multi-select component

---

## Steps

### Backend

- [ ] **1.** Add `storeBatch(Request $request)` to `GalleryController`
  - Accept `files[]` array (max 20, 50MB each) + shared metadata (`title`, `description`, `is_active`, `sort_order`)
  - Each file becomes a separate `GalleryItem` record with `media_type = 'image'` (detect video from MIME if needed)
  - Auto-assign sequential `sort_order` starting from max+1
  - Return array of created `GalleryItemResource` objects

- [ ] **2.** Add route: `POST gallery/batch` in `routes/api.php`

### Frontend

- [ ] **3.** Create `gallery-list.tsx` — reusable component:
  - Table/grid of gallery items (thumbnail, title, type badge, active toggle, actions)
  - Bulk select + bulk delete
  - Pagination
  - Empty state

- [ ] **4.** Create `gallery/page.tsx` — list view
  - Wraps `gallery-list.tsx`
  - Has "Tambah Baru" button → single item editor
  - Has "Tambah Beberapa" button → batch create page

- [ ] **5.** Create `gallery/[id]/edit/page.tsx` — edit view
  - Uses `gallery-editor.tsx` for single-item edit

- [ ] **6.** Create `gallery/new/page.tsx` — "Tambah Beberapa" batch page
  - File input with `multiple` attribute
  - Shared metadata form (title prefix, description, is_active, sort_order base)
  - Shows selected files with preview thumbnails
  - Calls `POST gallery/batch`, then redirects to gallery list

---

## Decisions & Constraints

- **Batch creates gallery items** — not a single record with multiple files. This keeps the data model consistent (one row per file).
- **Single-item editor stays** — `gallery-editor.tsx` remains for editing one existing item.
- **Batch page is separate** — accessible via "Tambah Beberapa" button, not mixed into the editor.
- **Bulk delete in list** — checkbox selection on list page for multi-item deletion (nice-to-have alongside batch create).

---

## Out of Scope

- Drag-and-drop reorder in the list (use sort_order input for now)
- YouTube embed batch (batch only supports image/video upload)
- Editing sort_order in batch (all items share one base sort_order)

---

## Progress

- [x] Step 1 — Backend batch endpoint
- [x] Step 2 — Backend route
- [x] Step 3 — gallery-list.tsx component (list page already existed — updated its buttons)
- [x] Step 4 — gallery/page.tsx list page (already existed — added dual buttons)
- [x] Step 5 — gallery/[id]/edit/page.tsx edit page (already existed)
- [x] Step 6 — gallery/new/page.tsx batch create page + new gallery-batch-editor.tsx + new-single page
