# Validation Coverage Review

**Scan Date:** 2026-03-27  
**Scope:** `backend/app/Http/Controllers/Api/V1/Public/`

## Summary

| Controller | Form Request | Inline Validation | No Validation | Status |
|------------|--------------|-------------------|---------------|--------|
| PostController::index | No | No | **Yes (but safe)** | OK |
| PostController::show | No | No | **Yes (but safe)** | OK |
| PageController | No | No | **Yes (but safe)** | OK |
| GalleryController | No | No | **Yes (but safe)** | OK |
| SearchController | No | No | **Partial** | Needs validation |
| CaseStatisticController | No | No | **Yes (but safe)** | OK |
| ApplicationController | No | No | **Yes (but safe)** | OK |
| NavigationController | No | No | **Yes (safe)** | OK |
| SurveyController | No | No | **Yes (safe)** | OK |
| VisitorController | No | **Yes** | No | OK |
| JadwalSidangController | No | No | **Partial** | Needs validation |
| PreviewPostController | No | No | **Yes (but safe)** | OK |
| PreviewPageController | No | No | **Yes (but safe)** | OK |

## Detailed Analysis

### Controllers with Validation

#### 1. VisitorController - Good Validation

**File:** `app/Http/Controllers/Api/V1/Public/VisitorController.php:15-19`

```php
$data = $request->validate([
    'path' => ['required', 'string', 'max:255'],
    'referer' => ['nullable', 'string', 'max:255'],
]);
```

**Assessment:**
- Proper inline validation
- String length limits prevent abuse
- Nullable fields properly marked
- **Status:** **Secure**

### Controllers Needing Validation

#### 2. SearchController - Missing Input Validation

**File:** `app/Http/Controllers/Api/V1/Public/SearchController.php`

```php
public function __invoke(Request $request): JsonResponse
{
    $term = trim((string) $request->string('q')->value());
    
    if ($term === '') {
        return response()->json([
            'query' => '',
            'results' => [],
        ]);
    }
    // ...
}
```

**Issues:**
- No length limit on search term
- No sanitization of input
- Empty string check only

**Recommendation:**
```php
$data = $request->validate([
    'q' => ['nullable', 'string', 'max:100'],
]);
$term = trim($data['q'] ?? '');
```

#### 3. JadwalSidangController - Missing Input Validation

**File:** `app/Http/Controllers/Api/V1/Public/JadwalSidangController.php`

```php
$keyword = trim((string) $request->string('keyword')->value());
$date = $request->string('date')->value() ?: null;
```

**Issues:**
- No length limit on keyword
- No date format validation

**Recommendation:**
```php
$data = $request->validate([
    'keyword' => ['nullable', 'string', 'max:100'],
    'date' => ['nullable', 'date_format:Y-m-d'],
]);
```

### Controllers Without Validation (Acceptable)

#### 4. PostController::index - Safe Without Validation

**File:** `PostController.php:12-21`

```php
public function index(Request $request): JsonResponse
{
    $posts = Post::query()
        ->published()
        ->where('post_type', 'post')
        ->when(
            $request->string('category')->isNotEmpty(),
            fn ($query) => $query->where('type_category', $request->string('category')->value())
        )
        ->latest('published_at')
        ->paginate(9);
```

**Assessment:**
- `category` is validated by Eloquent's query builder
- No SQL injection risk (parameterized query)
- Limited by enum/constraint in database
- **Status:** **Acceptable**

#### 5. PostController::show - Route Model Binding

**File:** `PostController.php:24-34`

```php
public function show(Post $post): JsonResponse
{
    abort_unless($post->post_type === 'post' && $post->status === 'published', 404);
    // ...
}
```

**Assessment:**
- Implicit route model binding validates post exists
- Authorization check via `abort_unless`
- **Status:** **Secure**

#### 6. Preview Controllers - Signed URL Protection

**File:** `PreviewPostController.php:11-14`

```php
public function __invoke(Post $post): JsonResponse
{
    abort_unless(request()->hasValidSignature(), 403);
    abort_unless($post->post_type === 'post', 404);
```

**Assessment:**
- Signed URL validation acts as authentication
- Route model binding validates post exists
- **Status:** **Secure**

## Form Request Classes Analysis

### Current State

No Form Request classes found in the public API controllers.

Filament resources use inline validation through schemas.

### Recommendation

For public API endpoints, consider creating Form Request classes:

```bash
php artisan make:request Api/SearchRequest
php artisan make:request Api/VisitorStoreRequest
php artisan make:request Api/JadwalSidangRequest
```

Example:
```php
// app/Http/Requests/Api/SearchRequest.php
class SearchRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'min:2', 'max:100'],
        ];
    }
}
```

## Validation Coverage Matrix

| Endpoint | Parameters | Current | Recommended |
|----------|------------|---------|-------------|
| GET /posts | category | String cast | Add enum validation |
| GET /search | q | None | String, max:100 |
| GET /applications | location | String cast | Add enum if limited |
| GET /case-statistics | period, case_type | None | Add format validation |
| GET /jadwal-sidang | keyword, date | None | String + date_format |
| POST /visitors | path, referer | **Good** | - |

## Recommendations

### Priority: High
1. **Add validation to SearchController**
   - Limit search term length
   - Prevent abuse

2. **Add validation to JadwalSidangController**
   - Validate date format
   - Limit keyword length

### Priority: Medium
3. **Create Form Request classes**
   - Better organization
   - Reusable validation rules
   - Authorize() method for future auth needs

### Priority: Low
4. **Add enum validation**
   - Validate category values match allowed types
   - Validate location values

## Validation Checklist

- [x] Visitor endpoint has proper validation
- [x] Route model binding used consistently
- [x] Preview routes use signed URL validation
- [ ] Search needs length limits
- [ ] Jadwal sidang needs date validation
- [ ] Form Request classes not used (optional improvement)

## Conclusion

**2 endpoints need validation improvements.** SearchController and JadwalSidangController should add input validation to prevent abuse and ensure data integrity.
