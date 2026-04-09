# Plan: Sidebar widget → "Ucapan Terkini" (replace pengumuman with ucapan)

Date: 2026-04-08

## Objective

Replace the sidebar "Pengumuman Terkini" widget with **"Ucapan Terkini"** — pulling `ucapan`-category posts from the backend instead of `pengumuman`. The `pengumuman` category already lives in "Topik Terkini" tabs on the homepage, so it doesn't need a second sidebar slot.

## Why Change

- `sidebar.announcements` currently returns `latestPosts('pengumuman', 3)` — but `pengumuman` is already shown in the **Topik Terkini** tabs
- No data exists for `ucapan` in the sidebar — this adds it and renames the widget
- `type_category = 'ucapan'` is defined in the PostForm select and `categoryLabel()` in mappers

## Steps

### Step 1 — Backend: rename `announcements` → `ucapan` in HomepagePayload
- [x] Done: `'announcements' => self::latestPosts('pengumuman', 3)` → `'ucapan' => self::latestPosts('ucapan', 3)`

### Step 2 — Frontend: update API types
- [x] Done: `announcements: ApiPost[]` → `ucapan: ApiPost[]` in `ApiHomepageResponse.sidebar`

### Step 3 — Frontend: update mappers
- [x] Done: `announcementSlide` → `ucapanSlide`, `sidebar.announcements` → `sidebar.ucapan`, `pengumumanItems` comment updated

### Step 4 — Frontend: update component label
- [x] Done: `SidebarStack title="Pengumuman Terkini"` → `title="Ucapan Terkini"`

## Decisions & Constraints

- **Rename key rather than add new one** — avoids a dead `announcements` field in the API response
- **`pengumumanItems` in HomeScreenData is separate** — used for a dedicated widget elsewhere; renaming sidebar's data does NOT affect it
- **`categoryRoute('ucapan')` returns `/ucapan`** — links in the sidebar will navigate to `/ucapan` which is already routed as a public page

## Out of Scope

- Adding new API endpoints
- Changes to PostForm, Post model, or scheduled publishing
- Changes to Topik Terkini tabs (pengumuman tab stays as-is)

Date: 2026-04-08

## Objective

Wire up three homepage content sections to real backend data: **Topik Terkini** (berita + relaas tabs), and **Pengumuman Terkini** in the sidebar widget.

## Current State

| Area | Status | Notes |
|------|--------|-------|
| Backend API | ✅ Returns `latest_topics: {berita, pengumuman, relaas}` | Only 1 berita + 1 relaas seeded; pengumuman empty |
| Backend sidebar | ✅ Returns `sidebar.announcements` | 0 items — same data gap |
| `cms-types.ts` | ✅ `ApiHomepageResponse.latest_topics` and `sidebar.announcements` typed | |
| `cms-mappers.ts` | ✅ `mapTopicTab()`, `announcementSlide`, `pengumumanItems` all wired | |
| `HomeTabs` | ✅ Consumes `TopicTab[]`, renders cards | |
| Sidebar widget | ✅ Uses `pengumumanItems: ListItem[]` | |
| **Missing** | — Content seeded in DB via Filament | pengumuman needs posts; sidebar needs announcement posts |

## Why Data Is Empty

`latest_topics` is populated by `HomepagePayload::latestPosts()` which calls `Post::query()->published()->where('type_category', $category)`. The database has no published posts with `type_category = 'pengumuman'`, and only 1 each of 'berita' and 'relaas'.

## Steps

### Step 1 — Verify test data coverage
- [ ] Confirm current seeders create enough posts across all categories
- [ ] Check if `PostFactory` and `DatabaseSeeder` cover berita/pengumuman/relaas

### Step 2 — Backend: verify endpoint returns correct shape
- [ ] Test `GET /api/v1/public/homepage` returns non-empty arrays for all 3 categories
- [ ] Add/verify seeder creates 5+ published posts per category (berita, pengumuman, relaas)
- [ ] Add/verify seeder creates 3+ announcement posts for sidebar

### Step 3 — Frontend: verify data flows end-to-end
- [ ] Check `HomeTabs` renders berita and relaas tabs with real data
- [ ] Check sidebar shows pengumuman items (3 from `sidebar.announcements`)

### Step 4 — Optional polish
- [ ] Add empty state fallback if a category has zero posts
- [ ] Ensure `mapTopicTab` handles partial data (e.g., hanya ada berita, tidak ada relaas)

## Decisions & Constraints

- **No new API endpoints needed** — all data is in the existing `GET /api/v1/public/homepage` payload
- **No type changes needed** — `ApiHomepageResponse.latest_topics` already typed correctly
- **No mapper changes needed** — `mapTopicTab` and `mapHomeScreenData` handle the data correctly
- Data gap is purely a content/seeding issue

## Out of Scope

- Adding new API endpoints
- Refactoring the Post model
- Changing the PostController
- Creating new CMS types
- Changes to auth, middleware, or admin screens