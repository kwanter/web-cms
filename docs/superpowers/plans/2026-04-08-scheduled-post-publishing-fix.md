# Plan: Scheduled Post/Page Publishing — Analysis & Fix

Date: 2026-04-08

## Objective

Fix the scheduled publishing feature so posts/pages with `status = 'scheduled'` and a future `published_at` date are automatically promoted to `status = 'published'` when that time arrives.

## Root Cause Analysis

| Component | Finding |
|-----------|---------|
| **PostObserver** | Clears cache on create/update, but does **not** promote status |
| **Post model** | `scopePublished()` filters `status = 'published'` **AND** `published_at <= now()` — both conditions must pass |
| **Public API** (`PostController::index`) | Calls `->published()` scope — will never return `status = 'scheduled'` posts |
| **HomepagePayload** | Uses `Post::query()->published()` — same problem |
| **Scheduled command** | None exists for this purpose |
| **PostObserver `created/updated`** | No logic to promote `scheduled → published` |
| **PostFactory** | Only `draft` or `published` — no `scheduled` seed data |

**The bug:** A post saved with `status = 'scheduled'` and `published_at = tomorrow` stays `status = 'scheduled'` forever. The promotion logic is simply missing. When `published_at` arrives, nothing promotes `status` from `scheduled` to `published`, so it never appears in the public API.

## Progress

- [x] Step 1 — Created `app/Console/Commands/PublishScheduledPosts.php`
- [x] Step 2 — Registered `posts:publish-scheduled` in `bootstrap/app.php` scheduler → `everyMinute()`
- [x] Step 3 — Updated `PostFactory` / `DatabaseSeeder` with a scheduled post
- [x] Step 4 — 4 tests passing in `tests/Feature/ScheduledPostPublishingTest.php`

## Decisions & Constraints

- **Command over observer:** An observer-only approach would miss posts scheduled weeks in advance (observer only fires on admin save events). A cron-scheduled command is the reliable approach.
- **Uses existing PostObserver:** The command just sets `status = 'published'` and calls `save()` — PostObserver already handles cache invalidation and audit logging automatically.
- **No queue needed:** The promotion operation is fast (single `UPDATE` per post). No queue worker required.
- **Frequency:** Every minute is appropriate — acceptable delay between `published_at` and public visibility.

## Out of Scope

- Changing the public API query logic
- Modifying `Post::scopePublished()` or the Post model
- Adding scheduled page publishing (same fix covers both via Post model — pages are stored in the same table)
- Admin UI changes (Filament form already supports status + datetime picker correctly)
- Testing the actual cron schedule in CI (would need real clock)