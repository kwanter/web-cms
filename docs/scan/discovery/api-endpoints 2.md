# API Endpoint Catalog

**Project**: Web CMS Backend  
**Generated**: 2026-03-27  
**Base URL**: `http://localhost:8000/api/v1/public`  
**Source**: `backend/routes/api.php`

---

## Endpoint Summary

| # | Method | Endpoint | Controller | Description |
|---|--------|----------|------------|-------------|
| 1 | GET | `/navigation` | `NavigationController` | Get navigation menu |
| 2 | GET | `/homepage` | `HomepageController` | Get homepage data |
| 3 | GET | `/posts` | `PostController@index` | List all posts |
| 4 | GET | `/posts/{slug}` | `PostController@show` | Get single post by slug |
| 5 | GET | `/pages/{slug}` | `PageController` | Get page by slug |
| 6 | GET | `/applications` | `ApplicationController` | List applications |
| 7 | GET | `/gallery` | `GalleryController` | Get gallery items |
| 8 | GET | `/case-statistics` | `CaseStatisticController` | Get case statistics |
| 9 | GET | `/surveys/latest` | `SurveyController` | Get latest survey |
| 10 | GET | `/search` | `SearchController` | Search content |
| 11 | GET | `/jadwal-sidang` | `JadwalSidangController` | Get court schedule |
| 12 | GET | `/previews/posts/{id}` | `PreviewPostController` | Preview post (auth required) |
| 13 | GET | `/previews/pages/{id}` | `PreviewPageController` | Preview page (auth required) |
| 14 | POST | `/visitors` | `VisitorController@store` | Track visitor |

---

## Detailed Endpoint Documentation

### 1. Navigation
```
GET /api/v1/public/navigation
```
Returns the site navigation structure.

**Controller**: `App\Http\Controllers\Api\V1\Public\NavigationController`

---

### 2. Homepage
```
GET /api/v1/public/homepage
```
Returns homepage content and featured items.

**Controller**: `App\Http\Controllers\Api\V1\Public\HomepageController`

---

### 3. List Posts
```
GET /api/v1/public/posts
```
Returns paginated list of posts/news articles.

**Controller**: `App\Http\Controllers\Api\V1\Public\PostController@index`

---

### 4. Get Post
```
GET /api/v1/public/posts/{post:slug}
```
Returns a single post by its slug.

**Parameters**:
- `slug` (path): Post slug identifier

**Controller**: `App\Http\Controllers\Api\V1\Public\PostController@show`

---

### 5. Get Page
```
GET /api/v1/public/pages/{post:slug}
```
Returns a CMS page by its slug.

**Parameters**:
- `slug` (path): Page slug identifier

**Controller**: `App\Http\Controllers\Api\V1\Public\PageController`

---

### 6. Applications
```
GET /api/v1/public/applications
```
Returns list of available applications/services.

**Controller**: `App\Http\Controllers\Api\V1\Public\ApplicationController`

---

### 7. Gallery
```
GET /api/v1/public/gallery
```
Returns gallery images/media.

**Controller**: `App\Http\Controllers\Api\V1\Public\GalleryController`

---

### 8. Case Statistics
```
GET /api/v1/public/case-statistics
```
Returns case/statistics data.

**Controller**: `App\Http\Controllers\Api\V1\Public\CaseStatisticController`

---

### 9. Latest Survey
```
GET /api/v1/public/surveys/latest
```
Returns the most recent active survey.

**Controller**: `App\Http\Controllers\Api\V1\Public\SurveyController`

---

### 10. Search
```
GET /api/v1/public/search
```
Search across content.

**Query Parameters**:
- `q` (string): Search query

**Controller**: `App\Http\Controllers\Api\V1\Public\SearchController`

---

### 11. Court Schedule (Jadwal Sidang)
```
GET /api/v1/public/jadwal-sidang
```
Returns court hearing schedules.

**Controller**: `App\Http\Controllers\Api\V1\Public\JadwalSidangController`

---

### 12. Preview Post
```
GET /api/v1/public/previews/posts/{post}
```
Preview an unpublished post (requires authentication).

**Parameters**:
- `post` (path): Post ID

**Route Name**: `api.v1.public.previews.posts`

**Controller**: `App\Http\Controllers\Api\V1\Public\PreviewPostController`

---

### 13. Preview Page
```
GET /api/v1/public/previews/pages/{post}
```
Preview an unpublished page (requires authentication).

**Parameters**:
- `post` (path): Page ID

**Route Name**: `api.v1.public.previews.pages`

**Controller**: `App\Http\Controllers\Api\V1\Public\PreviewPageController`

---

### 14. Track Visitor
```
POST /api/v1/public/visitors
```
Record a visitor hit.

**Request Body**:
```json
{
  "path": "/berita/example-post",
  "referer": "https://google.com"
}
```

**Controller**: `App\Http\Controllers\Api\V1\Public\VisitorController@store`

---

## Route Configuration

```php
Route::prefix('v1/public')->group(function (): void {
    // All endpoints are prefixed with /api/v1/public
});
```

## Controller Namespace

All public API controllers are in:
```
App\Http\Controllers\Api\V1\Public\
```

---

## Frontend API Proxy

Next.js frontend also exposes:

| Method | URI | Handler | Description |
|--------|-----|---------|-------------|
| POST | `/api/visitors` | `frontend/src/app/api/visitors/route.ts` | Proxies visitor tracking to backend |

---

*Note: This catalog was generated from `routes/api.php`. For full request/response schemas, inspect individual controller methods.*
