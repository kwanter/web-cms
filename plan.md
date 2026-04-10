# Plan: Add RSS Synchronization Menu in CMS Admin

**Date:** 2026-04-10

## Objective

Add a "RSS Feed" menu in the CMS admin sidebar that lets staff view synced RSS items from MA/Badilum and trigger a manual sync — mirroring the existing SIPP Schedules page pattern.

## Affected Files / Areas

- `backend/app/Http/Controllers/Api/V1/Admin/AdminRssController.php` — new controller
- `backend/routes/api.php` — new routes group
- `backend/app/Http/Resources/Api/V1/Admin/RssItemResource.php` — new API resource
- `frontend/src/lib/cms-admin-client.ts` — `getRssStatus()`, `syncRssFeeds()`
- `frontend/src/app/cms/dashboard/rss-feeds/page.tsx` — new page
- `frontend/src/app/cms/dashboard/layout.tsx` — nav item

## Steps

- [ ] 1. Create `AdminRssController.php` — `status()`, `sync()`, `index()` endpoints (mirrors `AdminSippScheduleController`)
- [ ] 2. Create `RssItemResource.php` — serializes `RssItem` model for the API
- [ ] 3. Add `admin/rss-feeds` routes to `api.php` — GET `/`, GET `/status`, POST `/sync`
- [ ] 4. Add `getRssStatus()`, `syncRssFeeds()` to `cms-admin-client.ts`
- [ ] 5. Create `rss-feeds/page.tsx` — shows sync status card + paginated RSS item table (no filters needed)
- [ ] 6. Add RSS Feeds nav item to `dashboard/layout.tsx` sidebar — icon from Lucide, accessible to both roles

## Design Decisions

- **No filters on RSS list**: Unlike SIPP schedules, RSS items are not date-filtered — staff just browse latest items. Simple table with pagination only.
- **Both roles access it**: Same as SIPP schedules — `staff_humas` manages public-facing RSS content too.
- **Sync busts homepage cache**: Backend `sync()` calls `Cache::forget('homepage:payload')` after sync.
- **API Resource**: `RssItemResource` wraps the model with proper field names for the frontend.

## Out of Scope

- Configuring RSS source URLs (managed via Settings, already works)
- Editing/deleting individual RSS items (read-only, data sourced from MA/Badilum)
