# Middleware Coverage Review

**Scan Date:** 2026-03-27  
**Scope:** `backend/routes/api.php`

## API Routes Structure

```php
Route::prefix('v1/public')->group(function (): void {
    Route::get('/navigation', NavigationController::class);
    Route::get('/homepage', HomepageController::class);
    Route::get('/posts', [PostController::class, 'index']);
    Route::get('/posts/{post:slug}', [PostController::class, 'show']);
    Route::get('/pages/{post:slug}', PageController::class);
    Route::get('/applications', ApplicationController::class);
    Route::get('/gallery', GalleryController::class);
    Route::get('/case-statistics', CaseStatisticController::class);
    Route::get('/surveys/latest', SurveyController::class);
    Route::get('/search', SearchController::class);
    Route::get('/jadwal-sidang', JadwalSidangController::class);
    Route::get('/previews/posts/{post}', PreviewPostController::class)
        ->name('api.v1.public.previews.posts');
    Route::get('/previews/pages/{post}', PreviewPageController::class)
        ->name('api.v1.public.previews.pages');
    Route::post('/visitors', [VisitorController::class, 'store']);
});
```

## Middleware Assessment

### Current Middleware Stack

| Middleware | Applied To | Status |
|------------|------------|--------|
| **Rate Limiting** | None explicitly | **MISSING** |
| **CORS** | Global (via middleware config) | **OK** |
| **Auth** | Preview routes only (via signed URL) | **Partial** |
| **Validation** | VisitorController only | **Partial** |

### Route-by-Route Analysis

#### Public GET Routes (No Auth Required - OK)

| Route | Auth | Rate Limit | Notes |
|-------|------|------------|-------|
| `/navigation` | None | None | Public data |
| `/homepage` | None | None | Public data |
| `/posts` | None | None | Public data |
| `/posts/{slug}` | None | None | Public data |
| `/pages/{slug}` | None | None | Public data |
| `/applications` | None | None | Public data |
| `/gallery` | None | None | Public data |
| `/case-statistics` | None | None | Public data |
| `/surveys/latest` | None | None | Public data |
| `/search` | None | None | **Needs rate limiting** |
| `/jadwal-sidang` | None | None | Public data |

#### Protected Routes

| Route | Protection | Status |
|-------|------------|--------|
| `/previews/posts/{post}` | Signed URL | **OK** |
| `/previews/pages/{post}` | Signed URL | **OK** |

#### Write Operations

| Route | Method | Validation | Rate Limit | Notes |
|-------|--------|------------|------------|-------|
| `/visitors` | POST | Yes | None | **Needs rate limiting** |

## Security Findings

### 1. Missing Rate Limiting (Medium Risk)

**Issue:** No rate limiting on public API endpoints

**Impact:**
- Search endpoint vulnerable to abuse
- Visitor tracking endpoint could be flooded
- Potential for data scraping

**Recommendation:**

```php
// routes/api.php
use Illuminate\Support\Facades\RateLimiter;

// Add to route group
Route::prefix('v1/public')->middleware(['throttle:api'])->group(function (): void {
    // ... routes
});

// Or specific limits
Route::post('/visitors', [VisitorController::class, 'store'])
    ->middleware('throttle:10,1');  // 10 requests per minute

Route::get('/search', SearchController::class)
    ->middleware('throttle:30,1');  // 30 searches per minute
```

### 2. CORS Configuration (OK)

CORS is handled globally via `config/cors.php` and `HandleCors` middleware.

### 3. Preview Route Protection (OK)

Preview routes use Laravel's signed URL validation:

```php
// PreviewPostController.php
abort_unless(request()->hasValidSignature(), 403);
```

**Status:** Secure - requires valid signature

### 4. No API Authentication (Expected)

This is a public API - no authentication required for read operations. This is by design.

## Middleware Configuration Review

### bootstrap/app.php

Check that required middleware are registered:

```php
->withMiddleware(function (Middleware $middleware) {
    $middleware->api([
        \Illuminate\Routing\Middleware\ThrottleRequests::class,  // Ensure present
        \Illuminate\Routing\Middleware\SubstituteBindings::class,
    ]);
})
```

## Recommendations

### Priority: High
1. **Add rate limiting to search endpoint**
   - Prevent abuse and scraping
   - 30 requests/minute reasonable for search

2. **Add rate limiting to visitor tracking**
   - Prevent log flooding
   - 10 requests/minute per IP

### Priority: Medium
3. **Consider API key for high-volume access**
   ```php
   Route::middleware(['api.key'])->group(function () {
       // High-volume endpoints
   });
   ```

4. **Add request logging middleware**
   - Track API usage patterns
   - Detect abuse

### Priority: Low
5. **Review CORS allowed origins**
   ```php
   // config/cors.php
   'allowed_origins' => [
       env('FRONTEND_URL', 'http://localhost:3000'),
   ],
   ```

## Security Checklist

| Item | Status | Notes |
|------|--------|-------|
| CORS configured | OK | Global middleware |
| Rate limiting | **NEEDS IMPLEMENTATION** | Add to routes |
| Auth for previews | OK | Signed URLs |
| Input validation | Partial | Only VisitorController |
| HTTPS enforcement | Review | Should be in production |

## Conclusion

**Medium risk identified:** Missing rate limiting on public endpoints could lead to abuse. Implement `throttle` middleware on search and visitor endpoints immediately.
