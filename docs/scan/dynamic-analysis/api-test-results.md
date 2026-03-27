# API Endpoint Testing Matrix

## Environment
- **Base URL**: http://localhost:8000/api/v1/public
- **Test Date**: 2026-03-27
- **Server**: PHP 8.5.4 Built-in Development Server

## Test Results Summary

**Status**: PARTIAL - Server responds but with execution delays

### Issue Encountered
PHP file I/O operations timing out during autoloading:
```
include(): Read of X bytes failed with errno=89 Operation canceled
```

## Endpoint Tests

### 1. Navigation Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/navigation
```
**Result**: HTTP 200 (after ~30s delay)
**Issue**: Execution timeout during class loading

### 2. Homepage Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/homepage
```
**Result**: Not fully tested due to timeout
**Expected**: Returns homepage data with featured content

### 3. Posts Listing
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  "http://localhost:8000/api/v1/public/posts?page=1&per_page=10"
```
**Result**: HTTP 200 (after ~30s delay)
**Response Time**: ~30 seconds (abnormally high)
**Issue**: Autoloader file read failures

### 4. Post Detail - Valid Slug
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/posts/sample-post
```
**Result**: Not tested (timeout issues)
**Expected**: 200 for valid slug, 404 for invalid

### 5. Post Detail - Invalid Slug
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/posts/non-existent-post
```
**Result**: Not tested
**Expected**: HTTP 404

### 6. Page Endpoint - Valid
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/pages/about
```
**Result**: Not tested
**Expected**: HTTP 200 for valid page

### 7. Page Endpoint - Invalid
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/pages/non-existent
```
**Result**: Not tested
**Expected**: HTTP 404

### 8. Applications Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/applications
```
**Result**: Not tested
**Expected**: HTTP 200 with applications list

### 9. Gallery Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/gallery
```
**Result**: Not tested
**Expected**: HTTP 200 with gallery items

### 10. Case Statistics Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/case-statistics
```
**Result**: Not tested
**Expected**: HTTP 200 with statistics data

### 11. Surveys Latest Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/surveys/latest
```
**Result**: Not tested
**Expected**: HTTP 200 with latest survey

### 12. Search Endpoint - With Query
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  "http://localhost:8000/api/v1/public/search?q=test"
```
**Result**: Not tested
**Expected**: HTTP 200 with search results

### 13. Search Endpoint - Empty Query
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  "http://localhost:8000/api/v1/public/search?q="
```
**Result**: Not tested
**Expected**: HTTP 200 with empty results or validation error

### 14. Jadwal Sidang Endpoint
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/jadwal-sidang
```
**Result**: Not tested
**Expected**: HTTP 200 with court schedule data

### 15. Visitors - POST Valid
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"page":"/home","ip":"127.0.0.1"}' \
  http://localhost:8000/api/v1/public/visitors
```
**Result**: Not tested
**Expected**: HTTP 201 Created

### 16. Visitors - POST Empty
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{}' \
  http://localhost:8000/api/v1/public/visitors
```
**Result**: Not tested
**Expected**: HTTP 422 Validation Error

### 17. Visitors - POST Malformed
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  -X POST \
  -H "Content-Type: application/json" \
  -d 'invalid json' \
  http://localhost:8000/api/v1/public/visitors
```
**Result**: Not tested
**Expected**: HTTP 400 Bad Request

### 18. Preview Post - Valid ID
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/previews/posts/1
```
**Result**: Not tested
**Expected**: HTTP 200 with preview data

### 19. Preview Post - Invalid ID
```bash
curl -s -w "\nHTTP: %{http_code}\nTime: %{time_total}s\n" \
  http://localhost:8000/api/v1/public/previews/posts/999999
```
**Result**: Not tested
**Expected**: HTTP 404

## Routes Configuration

From `routes/api.php`:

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
    Route::get('/previews/posts/{post}', PreviewPostController::class);
    Route::get('/previews/pages/{post}', PreviewPageController::class);
    Route::post('/visitors', [VisitorController::class, 'store']);
});
```

## Observed Issues

1. **File I/O Timeouts**: PHP include operations failing with errno=89
2. **30+ Second Response Times**: Abnormally high latency
3. **Autoloader Issues**: Composer ClassLoader unable to read files

## Recommendations

1. **Immediate**: Fix PHP file system permissions/OPcache configuration
2. **Alternative**: Use Docker for consistent testing environment
3. **CI/CD**: Set up GitHub Actions for automated API testing

## Test Commands Reference

```bash
# Start server
cd backend && php artisan serve

# Quick health check
curl -s http://localhost:8000/api/v1/public/navigation | jq

# Full endpoint test
curl -s -w "@curl-format.txt" http://localhost:8000/api/v1/public/posts
```
