# Plan: Inline Image Upload in TipTap Editor
Date: 2026-04-12

## Objective
Add WordPress-like inline image embedding to the TipTap rich text editor so users can upload and insert images directly into post/page content while editing.

## Affected Files / Areas
- `frontend/package.json` — add `@tiptap/extension-image` dependency
- `frontend/src/components/cms/rich-text-editor.tsx` — add Image extension, image upload toolbar button, upload dialog
- `frontend/src/lib/cms-admin-client.ts` — add `adminUploadImage()` helper for standalone uploads
- `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php` — **NEW** standalone image upload controller
- `backend/routes/api.php` — register `POST /admin/uploads/image` route

## Steps

### Phase 1: Backend — Standalone Upload Endpoint
- [ ] Create `UploadController` with `uploadImage()` method that:
  - Validates file (image only, max 5MB)
  - Stores to `posts/editor/` on the `public` disk
  - Returns JSON with `url` (relative storage path) and `full_url` (resolveable URL)
- [ ] Register route `POST v1/admin/uploads/image` in `api.php`

### Phase 2: Frontend — API Client
- [ ] Add `adminUploadImage(file: File)` function to `cms-admin-client.ts` using FormData + existing auth pattern

### Phase 3: Frontend — TipTap Image Extension
- [ ] `npm install @tiptap/extension-image` in frontend
- [ ] Add `Image` extension to the editor's `extensions` array in `rich-text-editor.tsx`
- [ ] Add CSS for responsive images in editor content (`.ProseMirror img`)

### Phase 4: Frontend — Toolbar Upload Button + Dialog
- [ ] Add `ImagePlus` icon import from lucide-react
- [ ] Add image upload dialog state (similar to existing link dialog pattern)
- [ ] Add `onImageUpload` prop to `RichTextEditorProps` — parent provides the upload handler
- [ ] Add "Insert Image" toolbar button that opens a dialog with:
  - File picker input
  - Alt text input (optional)
  - On confirm: call upload handler → get URL → `editor.chain().focus().setImage({ src, alt })`

### Phase 5: Integration — Post Editor & Page Editor
- [ ] Pass `onImageUpload` handler from `post-editor.tsx` to `RichTextEditor`
  - If editing (postId exists): upload via new standalone endpoint
  - If creating (no postId): upload via new standalone endpoint (same — always standalone for inline)
- [ ] Same for `page-editor.tsx`

## Decisions & Constraints
- **Standalone endpoint only** for inline uploads — `/admin/uploads/image` stores to `posts/editor/`, no postId needed, no database record. The image exists purely as a file referenced by `<img src>` in the HTML content.
- **No new database model** — inline images are just files, tracked as `<img>` tags in the HTML content
- **Image extension** allows `src`, `alt`, `title`, `width` attributes (matches HTMLPurifier config)
- **Max file size**: 5MB (matches existing media upload limit)
- **Accepted types**: jpg, jpeg, png, gif, webp only (images, no video for inline)

## Out of Scope
- Image resizing handles within the editor (future enhancement)
- Image caption editing within the editor (future enhancement)
- Video embedding inline (video stays in sidebar)
- Drag-and-drop from external URLs (URL-based insertion only via dialog)
- Migrating existing gallery media into inline content

## Progress
(Updated during implementation — mark steps ✅ as completed)
