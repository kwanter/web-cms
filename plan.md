# Plan: Auto-name Synced Gallery Media with Post Title + Timestamp

Date: 2026-04-12

## Objective

When a media item's ★ sync toggle is turned ON, automatically set its `title` to `{post_title} - {timestamp}` so gallery items have meaningful, unique names instead of the original filename or empty titles.

## Current Behavior

- Media title is set at upload time from the original filename (e.g. `fb3qVJ1f6hzP6e8DuOnP0RR0O4kdVXt62RyxmFS7.jpg`)
- `SyncPostGalleryAction` uses `$item->title ?: $post->title` for the gallery item title
- Gallery item title often falls back to post title — multiple items from same post get the same name

## Desired Behavior

When user toggles ★ ON:
1. Update the media's `title` to `"{post_title} - {timestamp}"` (e.g. `"Pelayanan terpadu PN Tanah Grogot - 12 Apr 2026 18:30"`)
2. This title then flows to the gallery item via the existing sync action

## Affected Files

- `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` — `updateMedia()` method: auto-set title when `sync_to_gallery` toggled to `true`
- `backend/tests/Feature/Api/V1/Admin/PostSyncGalleryTest.php` — add test for auto-naming

## Steps

- [ ] 1. In `updateMedia()`, when `sync_to_gallery` is being set to `true`, auto-generate title as `"{post->title} - {now()->format('d M Y H:i')}"` if no custom title provided
- [ ] 2. Add test: toggling sync ON auto-names the media
- [ ] 3. Run full test suite

## Decisions & Constraints

- Only auto-name when toggling ON (sync_to_gallery changes to true) — don't rename on every save
- Preserve custom titles — if user has set a title manually, don't overwrite it
- Timestamp format: `d M Y H:i` (e.g. "12 Apr 2026 18:30") — readable, Indonesian-friendly
- The title update happens on the `PostMedia` model, then the sync action picks it up naturally

## Out of Scope

- Changing how media titles are set at upload time
- Renaming physical files on disk
- Changing the gallery item title format (it already uses `$item->title ?: $post->title`)

## Progress

(Updated during implementation)
