# Gallery Video Poster Generation Design

## Goal

Replace the generic gallery fallback with a frame from each uploaded video,
while supporting a manually selected poster when browser decoding fails.

## Root Cause

For `video_upload`, `mapGalleryScreenData()` uses only `thumbnail_path` as the
poster. When that field is null, it selects `galleryFallbackImages[0]`,
`/assets/quick-galeri.jpg` — the bus image shown in the screenshot. The admin
gallery form accepts the video file but never creates or submits a thumbnail;
the backend stores `thumbnail_path` only when provided.

## Design

- On local video selection, the browser loads the file through a temporary
  object URL, captures its first decoded frame into a bounded JPEG, and shows
  the poster preview. The temporary URL is always revoked.
- An image-only manual poster input can replace the generated frame. If capture
  fails due to unsupported/corrupt media or canvas failure, show a clear error
  and require a manual poster before saving.
- Editing an existing video with no poster allows manual poster upload. The
  editor does not attempt canvas capture from stored cross-origin videos:
  `/storage` is not configured for CORS canvas access.
- Submit the poster as `thumbnail_file` in the existing multipart gallery
  request. Validate JPEG/PNG/WebP only, max 2 MB, store under
  `gallery/thumbnails/` on the existing public disk, and persist the relative
  path in the existing `thumbnail_path` column. No database migration or
  FFmpeg dependency.
- When a video is selected from the Media Library and a manual poster is
  attached, submit and persist its `media_file_id`. Accept only active files on
  the public disk with a gallery-supported MIME matching the selected media
  type. Preserve a shared MediaFile while another live gallery item references
  it.
- `GalleryThumbnailStorage` owns storing posters and deleting only files under
  that generated prefix. Replaced posters are removed only after a successful
  update. A GalleryItem force-delete removes its managed poster after commit;
  soft delete/restore preserves the poster. Legacy/custom paths outside the
  managed prefix are never deleted.

## Verification

- Unit-test generated-path storage, cleanup, and protection of unmanaged paths.
- Feature-test image-only/size validation, multipart poster persistence,
  replacement cleanup, force-delete cleanup, and soft-delete preservation.
- Test browser capture success/failure and object-URL cleanup.
- Test GalleryEditor capture, manual override/fallback, multipart request, and
  save guard after capture failure.
- Keep the public API and gallery mapper behavior unchanged: the saved
  `thumbnail_path` is already the poster field.
