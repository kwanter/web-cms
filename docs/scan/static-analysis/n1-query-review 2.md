# N+1 Query Detection Review

**Scan Date:** 2026-03-27  
**Scope:** `backend/app/Http/Controllers/Api/V1/Public/`

## Summary

| Controller | N+1 Risk | Status |
|------------|----------|--------|
| PostController::index | Low | Uses pagination |
| PostController::show | **Medium** | Missing eager load on related posts |
| PageController | Low | Proper eager loading |
| GalleryController | Low | Simple paginated query |
| SearchController | **High** | Multiple model queries without eager loading |
| CaseStatisticController | Low | Simple query |
| ApplicationController | Low | Simple query |
| NavigationController | **Medium** | Recursive menu loading |
| SurveyController | Low | Simple query |
| VisitorController | Low | Single insert |
| JadwalSidangController | Low | Paginated query |
| HomepageController | **High** | Multiple queries without eager loading |

## Detailed Findings

### 1. PostController::show() - N+1 Risk on Related Posts

**File:** `PostController.php:22-30`

```php
public function show(Post $post): JsonResponse
{
    // ...
    'related' => Post::query()
        ->published()
        ->where('id', '!=', $post->id)
        ->where('type_category', $post->type_category)
        ->latest('published_at')
        ->limit(3)
        ->get(),  // N queries for each related post's relations
}
```

**Issue:** Related posts don't eager load `media` and `author` relations.

**Fix:**
```php
->with(['media', 'author'])
```

### 2. SearchController - Multiple N+1 Risks

**File:** `SearchController.php`

Both `$posts` and `$applications` queries return results that may have relations accessed:

```php
$posts = Post::query()
    // ...
    ->get()  // No eager loading
    ->map(fn (Post $post) => [...]);
```

**Risk:** If frontend accesses post relations, causes N+1.

### 3. NavigationController - Recursive Menu Loading

**File:** `NavigationController.php:11-14`

Uses `HomepagePayload::navigation()` which has recursive menu serialization:

```php
// HomepagePayload.php
protected static function serializeMenu(Menu $menu): array
{
    $children = $menu->children()  // Query per menu
        ->where('is_active', true)
        ->get()  // N queries for children
        ->map(fn (Menu $child) => self::serializeMenu($child));  // Recursive!
}
```

**Risk:** Recursive N+1 for nested menu structures.

**Fix:** Eager load children:
```php
Menu::with(['children' => fn($q) => $q->where('is_active', true)])
```

### 4. HomepageController - Multiple N+1 Risks

**File:** `HomepageController.php` → `HomepagePayload::make()`

Multiple queries without eager loading:

| Query | Line | Missing Relations |
|-------|------|-------------------|
| `sidebarApplications` | ~29 | None (simple) |
| `quick_links` | ~36 | None (simple) |
| `latest_topics` (berita) | ~41 | None (toArray) |
| `latest_topics` (pengumuman) | ~42 | None (toArray) |
| `latest_topics` (relaas) | ~43 | None (toArray) |
| `survey_links` | ~54 | None (simple) |
| `announcements` | ~55 | None (toArray) |
| `achievements` | ~56 | None (toArray) |
| `gallery` | ~64 | None (simple) |
| `surveys` | ~65 | None (simple) |
| `rss_items` | ~73 | None (simple) |
| `youtube_items` | ~74 | None (simple) |
| `sipp_items` | ~75 | None (simple) |

Most queries are simple selects, but `latestPosts()` uses `toArray()` which may trigger lazy loading if accessed elsewhere.

## Recommendations

### Priority: High
1. Fix `PostController::show()` - Add `with(['media', 'author'])` to related query
2. Fix `NavigationController` - Eager load menu children

### Priority: Medium
3. Consider eager loading in `SearchController` if frontend accesses relations
4. Add `with()` to `HomepagePayload::latestPosts()` if relations needed

### Tools for Detection
```bash
# Use Laravel Telescope in development
# Or install debugbar:
composer require barryvdh/laravel-debugbar --dev

# Look for duplicate queries in logs
```
