# Mass Assignment Audit

**Scan Date:** 2026-03-27  
**Scope:** All Eloquent Models in `backend/app/Models/`

## Summary

| Model | $fillable | $guarded | Status |
|-------|-----------|----------|--------|
| Application | Defined | - | OK |
| AuditLog | Defined | - | OK |
| CaseStatistic | Defined | - | OK |
| GalleryItem | Defined | - | OK |
| ImportMapping | Defined | - | OK |
| ImportRun | Defined | - | OK |
| IntegrationRun | Defined | - | OK |
| Menu | Defined | - | OK |
| Post | Defined | - | OK |
| PostMedia | Defined | - | OK |
| RssItem | Defined | - | OK |
| ScanFinding | Defined | - | OK |
| ScanResult | Defined | - | OK |
| Setting | Defined | - | OK |
| SippSchedule | Defined | - | OK |
| Survey | Defined | - | OK |
| User | Defined | - | OK |
| VisitorEvent | Defined | - | OK |
| VisitorStat | Defined | - | OK |
| YoutubeItem | Defined | - | OK |

## Detailed Model Review

### User Model - Protected Attributes

**File:** `app/Models/User.php`

```php
protected $fillable = [
    'nip',
    'name',
    'role',
    'password',
    'last_login_at',
];

protected $hidden = [
    'password',
    'remember_token',
];
```

**Assessment:**
- `$fillable` restricts mass assignment
- `$hidden` prevents secrets from serialization
- `password` uses `'hashed'` cast for auto-hashing
- **Status:** **Secure**

### Post Model - Protected Attributes

**File:** `app/Models/Post.php`

```php
protected $fillable = [
    'title',
    'slug',
    'excerpt',
    'content',
    'post_type',
    'type_category',
    'status',
    'author_id',
    'featured_image_path',
    'featured_image_disk',
    'video_url',
    'sync_to_gallery',
    'is_featured',
    'seo_title',
    'seo_description',
    'published_at',
];
```

**Assessment:**
- All fields explicitly listed
- No sensitive fields exposed
- `status` and `published_at` control visibility
- **Status:** **Secure**

### Scan Models - Strict Types

**File:** `app/Models/ScanResult.php`

```php
declare(strict_types=1);

final class ScanResult extends Model
{
    protected $fillable = [
        'scan_id',
        'scan_type',
        'status',
        // ...
    ];
}
```

**Assessment:**
- Uses `strict_types=1`
- `final` class prevents extension attacks
- **Status:** **Secure**

## Risk Assessment

| Risk Level | Count | Description |
|------------|-------|-------------|
| **Critical** | 0 | No $guarded = [] with sensitive fields |
| **High** | 0 | Missing fillable on sensitive models |
| **Medium** | 0 | Overly permissive fillable arrays |
| **Low** | 0 | Minor concerns |

## Mass Assignment Patterns Found

### Safe Pattern - Explicit Fillable

All models use explicit `$fillable` (whitelist approach):

```php
// GOOD - Whitelist approach
protected $fillable = ['name', 'email'];
```

### Avoided Anti-Pattern

No models use the dangerous `$guarded = []` pattern:

```php
// BAD - Not found in codebase
protected $guarded = [];  // Allows everything!
```

## Controllers - Mass Assignment Usage

### VisitorController - Safe Pattern

**File:** `app/Http/Controllers/Api/V1/Public/VisitorController.php`

```php
public function store(Request $request): JsonResponse
{
    $data = $request->validate([
        'path' => ['required', 'string', 'max:255'],
        'referer' => ['nullable', 'string', 'max:255'],
    ]);

    VisitorEvent::query()->create([
        'session_hash' => hash('sha256', ...),
        'path' => $data['path'],
        // ... explicitly mapped
    ]);
}
```

**Assessment:**
- Uses validation before creation
- Does not use `$request->all()` directly
- Explicit field mapping
- **Status:** **Secure**

## Recommendations

### Current State
All models properly implement mass assignment protection through explicit `$fillable` arrays.

### Additional Security Layers

1. **Form Request Validation (Already Used)**
   - Filament resources use Form Request classes
   - Validation rules define allowed fields

2. **Controller-Level Protection**
   ```php
   // If using $request->only()
   Model::create($request->only(['allowed', 'fields']));
   ```

3. **Policy Authorization**
   ```bash
   php artisan make:policy PostPolicy --model=Post
   ```

### Audit Checklist

- [x] All models have explicit `$fillable`
- [x] No models use `$guarded = []`
- [x] Sensitive fields (passwords, tokens) are in `$hidden`
- [x] Controllers validate before mass assignment
- [x] No `$request->all()` used directly

## Conclusion

**No mass assignment vulnerabilities found.** All 20 models use secure explicit `$fillable` arrays and avoid dangerous patterns.
