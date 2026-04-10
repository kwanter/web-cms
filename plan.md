# Plan: Debug Gallery Homepage Display + File Upload

Date: 2026-04-10

## Problem Summary

Two related issues reported:
1. **Homepage** galeri foto/video section doesn't show data
2. **Admin CMS** when creating new gallery with image/video, file doesn't upload to storage

## Data Flow (known working parts)

```
Backend: GalleryItem::query()->public()->limit(8)->get()  [HomepagePayload]
       → Cache key: homepage:payload (TTL: 55s)
       → JSON response via HomepageController

Frontend: getHomepage() [cms-client.ts:143]
       → mapHomeScreenData() [cms-mappers.ts:390-397]
       → resolveCmsAssetUrl() [cms-client.ts:39-48]
       → {baseUrl}/storage/{file_path}

Admin Create: gallery-editor.tsx FormData POST
            → GalleryController::store()
            → $file->store('gallery', 'public')
            → file saved to storage/app/public/gallery/
```

## Hypotheses (ranked by likelihood)

### Issue 2 — File upload (easier to diagnose first)
1. **`is_active` validation bug** — we just fixed this; FormData was sending `"true"` string → Laravel rejected with 422 before saving file. **Fix already applied.**
2. **Storage disk misconfigured** — `public` disk in `config/filesystems.php` might not have correct root/path
3. **Storage symlink missing** — `public/storage` symlink may not point to `storage/app/public`
4. **Upload max size** — `max:51200` (50MB) validation might be hit, or PHP `post_max_size`/`upload_max_filesize`

### Issue 1 — Homepage doesn't display gallery
1. **Homepage cache stale** — `homepage:payload` cache (55s) may need clearing after adding items
2. **No gallery items with `is_active=true`** — `public()` scope filters `is_active=true`, if items are inactive → empty array
3. **`file_path` is null** — items exist but no file uploaded (consequence of Issue 2 above)
4. **Storage URL broken** — symlink missing → `baseUrl/storage/gallery/...` returns 404
5. **API returns empty `gallery` array** — `public()` scope or cache issue

## Debug Steps

### Step 1: Check database — are there gallery items?
```bash
php artisan tinker
# Check active gallery items
GalleryItem::query()->where('is_active', true)->count();
GalleryItem::query()->where('is_active', true)->take(3)->get(['id','title','file_path','is_active']);
# Check ALL gallery items
GalleryItem::all(['id','title','file_path','is_active']);
```

### Step 2: Check backend API response directly
```bash
curl -s http://localhost:8000/api/v1/public/homepage | jq '.gallery'
```

### Step 3: Check storage configuration
```bash
php artisan storage:link
ls -la public/storage
ls -la storage/app/public/gallery/
```

### Step 4: Test file upload manually
```bash
php artisan tinker
$path = \Illuminate\Support\Facades\Storage::disk('public')->put('gallery/test.jpg', file_get_contents('/tmp/test.jpg'));
curl -I http://localhost:8000/storage/gallery/test.jpg
```

### Step 5: Check PHP upload limits
```bash
php -i | grep upload_max_filesize
php -i | grep post_max_size
```

### Step 6: Check GalleryController store method
Read `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php:67-72` — verify file save logic.

### Step 7: Check `public()` scope
Read `backend/app/Models/GalleryItem.php:42-54` — `is_active=true` AND (`published_at=null` OR `published_at<=now`).

### Step 8: Clear caches
```bash
php artisan cache:clear
php artisan view:clear
php artisan config:clear
```

## Affected Files / Areas
- `backend/app/Models/GalleryItem.php` — `scopePublic()` filter
- `backend/app/Support/HomepagePayload.php` — gallery query + cache
- `backend/config/filesystems.php` — storage disk config
- `frontend/src/lib/cms-client.ts` — `resolveCmsAssetUrl()` storage URL
- `frontend/src/lib/cms-mappers.ts:390-397` — gallery mapping

## Key Insight
The file upload failure was likely caused by the **`is_active` bug we just fixed** — Laravel validation rejected FormData with `"true"` string before the file save logic ever ran. After the fix, new uploads should work. **But existing gallery items may still have `null` `file_path`** if attempts failed before.

## Progress
- [x] Understand full data flow
- [ ] Execute debug steps (run these manually)
