# Laravel Routes Inventory

**Project**: Web CMS  
**Generated**: 2026-03-27  
**Source**: Manual scan of route files

---

## Web Routes (`routes/web.php`)

| Method | URI | Name | Action |
|--------|-----|------|--------|
| GET | `/` | - | Closure: Returns app status JSON |

**Route Details**:
```php
Route::get('/', function () {
    return response()->json([
        'name' => config('app.name'),
        'status' => 'ok',
        'admin' => url('/admin'),
        'api' => url('/api/v1/public/homepage'),
    ]);
});
```

---

## API Routes (`routes/api.php`)

| Method | URI | Name | Action |
|--------|-----|------|--------|
| GET | `/api/v1/public/navigation` | - | `NavigationController` |
| GET | `/api/v1/public/homepage` | - | `HomepageController` |
| GET | `/api/v1/public/posts` | - | `PostController@index` |
| GET | `/api/v1/public/posts/{post:slug}` | - | `PostController@show` |
| GET | `/api/v1/public/pages/{post:slug}` | - | `PageController` |
| GET | `/api/v1/public/applications` | - | `ApplicationController` |
| GET | `/api/v1/public/gallery` | - | `GalleryController` |
| GET | `/api/v1/public/case-statistics` | - | `CaseStatisticController` |
| GET | `/api/v1/public/surveys/latest` | - | `SurveyController` |
| GET | `/api/v1/public/search` | - | `SearchController` |
| GET | `/api/v1/public/jadwal-sidang` | - | `JadwalSidangController` |
| GET | `/api/v1/public/previews/posts/{post}` | `api.v1.public.previews.posts` | `PreviewPostController` |
| GET | `/api/v1/public/previews/pages/{post}` | `api.v1.public.previews.pages` | `PreviewPageController` |
| POST | `/api/v1/public/visitors` | - | `VisitorController@store` |

---

## Console Routes (`routes/console.php`)

| Command | Purpose | Action |
|---------|---------|--------|
| `inspire` | Display an inspiring quote | Closure with `Inspiring::quote()` |

---

## Route Controllers Location

All API controllers are located in:
```
app/Http/Controllers/Api/V1/Public/
```

**Controller List**:
- `ApplicationController`
- `CaseStatisticController`
- `GalleryController`
- `HomepageController`
- `JadwalSidangController`
- `NavigationController`
- `PageController`
- `PostController`
- `PreviewPageController`
- `PreviewPostController`
- `SearchController`
- `SurveyController`
- `VisitorController`

---

## Route Groups

### Public API Group
- **Prefix**: `v1/public`
- **Middleware**: api (default)
- **Routes**: 14 endpoints

---

*Note: This inventory was generated from manual file inspection. Run `php artisan route:list` for runtime route information including middleware and additional bindings.*
