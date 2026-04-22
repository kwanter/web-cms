# Plan: Fix Gallery & Post Video Upload Bugs

**Date:** 2026-04-12
**Status:** COMPLETED

## Root Cause

**PHP `upload_max_filesize = 2M` (system default)**

Videos larger than ~2MB were silently rejected by PHP before Laravel even processed them. The Laravel error message `"The file failed to upload."` was misleading — it appeared to be a Laravel validation error, but it was actually a PHP upload limit being hit.

**Diagnosis steps:**
1. Added `console.error` to gallery editor error handler
2. Found HTTP 422 from Laravel — meaning PHP DID accept the request
3. Traced: the 19KB test video upload worked immediately (under 2MB)
4. Confirmed `php -i | grep upload_max_filesize` → `2M`
5. Verified: `ini_set('upload_max_filesize', '100M')` in `server.php` allows large files

## Fix Applied

**`backend/server.php`** — custom PHP built-in server configuration:
```php
ini_set('upload_max_filesize', '100M');
ini_set('post_max_size', '100M');
```

This file is auto-discovered by `php artisan serve` (it replaces Laravel's default `vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php`). Gitignored — user must recreate if missing (the file is small and obvious).

## Additional Improvements to gallery-editor.tsx

While investigating, improved error handling:
- Added `console.error` in error path for faster debugging
- Structured 422 parsing shows specific field errors (not just generic message)

## Files Changed

| File | Change |
|------|--------|
| `backend/server.php` | **NEW** — PHP ini overrides for video upload |
| `backend/.user.ini` | **NEW** — backup for `.user.ini` approach (gitignored) |
| `backend/.gitignore` | Added `server.php` and `.user.ini` |
| `frontend/src/components/cms/gallery-editor.tsx` | Better error logging + 422 parsing |
| `CLAUDE.md` | Documented video upload requirement |

## Verified Working

- ✅ Gallery single video upload (via `new-single` route)
- ✅ Gallery batch video upload (via `new` route — 2 files created separate gallery items)
- ✅ Post editor batch media (already working — individual files under PHP limit)
- ✅ Gallery list shows all 13 items correctly with Video/Gambar type badges
- ✅ Backend tests: 6/6 gallery tests pass

## Post Editor

Post media upload (`handleAddMedia`) was already working correctly. No changes needed.
