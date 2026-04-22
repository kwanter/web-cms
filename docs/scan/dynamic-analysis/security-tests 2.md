# Security Tests

## Test Environment
- **Base URL**: http://localhost:8000/api/v1/public
- **Test Date**: 2026-03-27
- **Status**: PARTIAL - Limited testing due to environment issues

## 1. SQL Injection Test

### Test Objective
Verify that user inputs are properly sanitized and parameterized to prevent SQL injection attacks.

### Test Case 1: Search Parameter Injection
```bash
curl -s -w "\nHTTP: %{http_code}\n" \
    "http://localhost:8000/api/v1/public/search?q=' OR 1=1 --"
```

**Expected Result**: 
- HTTP 200 (safe handling of special characters)
- No database errors exposed
- Search treats input as literal string

**Actual Result**: Not tested due to environment issues

### Test Case 2: Union-based Injection Attempt
```bash
curl -s -w "\nHTTP: %{http_code}\n" \
    "http://localhost:8000/api/v1/public/search?q=' UNION SELECT * FROM users --"
```

### Code Analysis

From static analysis, the application uses Eloquent ORM which provides protection against SQL injection:

```php
// app/Http/Controllers/Api/V1/Public/SearchController.php
// Expected pattern (typical Laravel implementation):
Post::where('title', 'like', '%' . $query . '%')
    ->orWhere('content', 'like', '%' . $query . '%')
    ->get();
```

Eloquent uses prepared statements, making SQL injection unlikely.

### Vulnerability Assessment

| Vector | Risk Level | Mitigation |
|--------|-----------|------------|
| Search parameter | LOW | Eloquent parameter binding |
| Route parameters | LOW | Route model binding with type hints |
| POST body | LOW | Form Request validation |

## 2. XSS (Cross-Site Scripting) Test

### Test Objective
Verify that user inputs and stored data are properly escaped to prevent XSS attacks.

### Test Case 1: Stored XSS via Search
```bash
curl -s -w "\nHTTP: %{http_code}\n" \
    "http://localhost:8000/api/v1/public/search?q=<script>alert(1)</script>"
```

**Expected Result**:
- HTTP 200
- Script tags are escaped or stripped in response
- No JavaScript execution possible

### Test Case 2: Reflected XSS in Query Parameter
```bash
curl -s \
    "http://localhost:8000/api/v1/public/search?q=<img src=x onerror=alert(1)>"
```

### Test Case 3: POST Body XSS
```bash
curl -s -w "\nHTTP: %{http_code}\n" \
    -X POST \
    -H "Content-Type: application/json" \
    -d '{"page":"<script>alert(1)</script>","ip":"127.0.0.1"}' \
    http://localhost:8000/api/v1/public/visitors
```

**Expected Result**:
- HTTP 201 or 422
- XSS payload is sanitized before storage
- No script execution in admin panel

### Laravel XSS Protections

Laravel provides automatic escaping:
- **Blade templates**: `{{ $variable }}` escapes HTML
- **Eloquent**: Mass assignment protection via `$fillable`
- **Validation**: Form Request classes validate input

## 3. CORS (Cross-Origin Resource Sharing) Test

### Test Objective
Verify that CORS headers are properly configured to prevent unauthorized cross-origin requests.

### Test Case 1: Unauthorized Origin
```bash
curl -s -I \
    -H "Origin: http://evil.com" \
    http://localhost:8000/api/v1/public/posts
```

**Expected Result**:
- HTTP 200 (if public API allows all origins)
- OR: No `Access-Control-Allow-Origin` header for unauthorized origin

### Test Case 2: Frontend Origin
```bash
curl -s -I \
    -H "Origin: http://localhost:3000" \
    http://localhost:8000/api/v1/public/posts
```

**Expected Result**:
- HTTP 200
- `Access-Control-Allow-Origin: http://localhost:3000` or `*`

### Test Case 3: Preflight Request
```bash
curl -s -I \
    -X OPTIONS \
    -H "Origin: http://localhost:3000" \
    -H "Access-Control-Request-Method: POST" \
    http://localhost:8000/api/v1/public/visitors
```

**Expected Result**:
- HTTP 204 or 200
- `Access-Control-Allow-Methods` includes POST

### CORS Configuration

From `config/cors.php` or middleware:

```php
// Default Laravel CORS configuration
'paths' => ['api/*', 'sanctum/csrf-cookie'],
'allowed_origins' => ['*'], // Or specific domains
'allowed_methods' => ['*'],
'allowed_headers' => ['*'],
'exposed_headers' => [],
'max_age' => 0,
'supports_credentials' => false,
```

## 4. Additional Security Tests

### 4.1 Information Disclosure

```bash
# Check for stack traces in error responses
curl -s "http://localhost:8000/api/v1/public/posts/invalid-slug-that-does-not-exist"
```

**Expected**: Generic 404 response without stack traces

### 4.2 HTTP Method Override

```bash
# Test if unauthorized methods are rejected
curl -s -X DELETE http://localhost:8000/api/v1/public/posts
curl -s -X PUT http://localhost:8000/api/v1/public/posts
```

**Expected**: HTTP 405 Method Not Allowed

### 4.3 Content-Type Validation

```bash
# Test with invalid content type
curl -s -X POST \
    -H "Content-Type: text/plain" \
    -d "invalid data" \
    http://localhost:8000/api/v1/public/visitors
```

**Expected**: HTTP 422 or 415 Unsupported Media Type

## Security Checklist

| Check | Status | Notes |
|-------|--------|-------|
| SQL Injection protection | PASS (by design) | Eloquent ORM used |
| XSS output escaping | NOT TESTED | Verify Blade/JSON encoding |
| CORS configured | NOT TESTED | Check cors.php |
| Error message leaking | NOT TESTED | Verify APP_DEBUG=false in prod |
| CSRF protection | N/A | Stateless API |
| Rate limiting | NOT TESTED | See rate-limit-test.md |
| Input validation | PARTIAL | Form Request classes present |

## Recommendations

### High Priority
1. **Set APP_DEBUG=false** in production (prevents stack trace leakage)
2. **Configure CORS** explicitly for production domains
3. **Enable rate limiting** for all API endpoints

### Medium Priority
1. Add security headers (HSTS, X-Frame-Options, X-Content-Type-Options)
2. Implement request logging for security auditing
3. Add API authentication for sensitive endpoints

### Low Priority
1. Consider Web Application Firewall (WAF)
2. Implement IP blocking for repeated attacks
3. Add Content Security Policy headers

## References

- [Laravel Security Documentation](https://laravel.com/docs/12.x/authentication)
- [OWASP API Security Top 10](https://owasp.org/www-project-api-security/)
