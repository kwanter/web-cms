# Server Security Baseline

**Generated:** 2026-03-27  
**Project:** Web CMS (Laravel + Next.js)

---

## 1. Runtime Environment

### 1.1 PHP Version

```
PHP 8.5.4 (cli) (built: Mar 10 2026 23:15:23) (NTS)
```

**Status:** ✅ Current

| Metric | Value | Assessment |
|--------|-------|------------|
| Installed Version | 8.5.4 | Latest/Development |
| Required Version | ^8.2 | Satisfied |
| Support Status | Active | Supported |

### 1.2 PHP Version Requirement

**From `backend/composer.json`:**
```json
"require": {
    "php": "^8.2"
}
```

**Compatibility:** Installed PHP 8.5.4 exceeds minimum requirement of 8.2

### 1.3 Node.js Version

```
v25.8.2
```

**From `frontend/package.json`:**
```json
"engines": {
    "node": ">=18.0.0"
}
```

**Compatibility:** ✅ Node 25.8.2 exceeds requirement

---

## 2. File Permissions Audit

### 2.1 Storage Directory

**Path:** `/Users/macbook/Documents/Developer/php/web-cms/backend/storage/`

```
drwxr-xr-x@  5 macbook  staff  160 Mar 13 10:35 .
drwxr-xr-x@ 28 macbook  staff  896 Mar 27 22:51 ..
drwxr-xr-x@  7 macbook  staff  224 Mar 27 04:58 app
drwxr-xr-x@  7 macbook  staff  224 Mar 13 10:35 framework
drwxr-xr-x@  4 macbook  staff  128 Mar 13 10:35 logs
```

**Status:** Development permissions (755)

**Production Requirement:**
```bash
chmod -R 775 storage/
chown -R www-data:www-data storage/
```

### 2.2 Bootstrap Cache Directory

**Path:** `/Users/macbook/Documents/Developer/php/web-cms/backend/bootstrap/cache/`

```
drwxr-xr-x@ 5 macbook  staff    160 Mar 27 04:57 .
drwxr-xr-x@ 5 macbook  staff    160 Mar 27 04:57 ..
-rw-r--r--@ 1 macbook  staff     14 Mar 11 03:58 .gitignore
-rwxr-xr-x@ 1 macbook  staff   3868 Mar 15 13:08 packages.php
-rwxr-xr-x@ 1 macbook  staff  24075 Mar 15 13:08 services.php
```

**Files Present:**
- `.gitignore` - Excludes cache files from git
- `packages.php` - Package manifest cache
- `services.php` - Service container cache

**Production Requirement:**
```bash
chmod -R 775 bootstrap/cache/
chown -R www-data:www-data bootstrap/cache/
```

---

## 3. Application Debug Configuration

### 3.1 APP_DEBUG Setting

**From `config/app.php`:**
```php
'debug' => (bool) env('APP_DEBUG', false),
```

**Default:** `false` (secure default)

**From `.env.example`:**
```bash
APP_DEBUG=true  # Development default
```

**Production Requirement:**
```bash
APP_DEBUG=false  # Must be set in production
```

### 3.2 Debug Mode Risks

| Risk | When APP_DEBUG=true | Mitigation |
|------|---------------------|------------|
| Stack traces exposed | High risk | Set to false |
| Environment variables leaked | High risk | Set to false |
| SQL queries visible | Medium risk | Set to false |
| File paths exposed | Low risk | Set to false |

---

## 4. Production Security Checklist

### 4.1 File Permissions (Production)

| Path | Owner | Permissions | Purpose |
|------|-------|-------------|---------|
| `storage/` | www-data:www-data | 775 | Writable by web server |
| `bootstrap/cache/` | www-data:www-data | 775 | Writable by web server |
| `.env` | www-data:www-data | 640 | Readable only by owner |
| `public/` | www-data:www-data | 755 | Web root |

### 4.2 Environment Security

| Setting | Development | Production | Status |
|---------|-------------|------------|--------|
| `APP_ENV` | local | production | ⚠️ Must change |
| `APP_DEBUG` | true | false | ⚠️ Must change |
| `APP_KEY` | generated | generated | ✅ Secure |
| `SESSION_SECURE_COOKIE` | false | true | ⚠️ Must enable |
| `SESSION_HTTP_ONLY` | true | true | ✅ Good |

### 4.3 Web Server Security

**Apache Configuration (`ops/apache/web-cms-vhost.conf.example`):**

| Security Feature | Status |
|------------------|--------|
| HTTPS redirect (80→443) | ✅ Configured |
| SSL/TLS certificates | ✅ Let's Encrypt |
| X-Forwarded-Proto header | ✅ Set |
| X-Forwarded-Port header | ✅ Set |
| Document root to /public | ✅ Correct |
| .htaccess enabled (AllowOverride) | ✅ Required for Laravel |

---

## 5. Server Security Posture

### 5.1 Current Assessment

| Component | Score | Notes |
|-----------|-------|-------|
| PHP Version | ✅ Good | 8.5.4 (current) |
| Node Version | ✅ Good | 25.8.2 (current) |
| Debug Mode Default | ✅ Good | Defaults to false |
| File Permissions (dev) | ⚠️ Warning | Development mode |
| SSL Configuration | ✅ Good | Configured in example |
| CORS Wildcard | ⚠️ Warning | Needs restriction |

### 5.2 Pre-Deployment Security Hardening

```bash
# 1. File Permissions
sudo chown -R www-data:www-data /var/www/web-cms/backend/storage/
sudo chown -R www-data:www-data /var/www/web-cms/backend/bootstrap/cache/
sudo chmod -R 775 /var/www/web-cms/backend/storage/
sudo chmod -R 775 /var/www/web-cms/backend/bootstrap/cache/

# 2. Environment Security
sudo chmod 640 /var/www/web-cms/backend/current/.env
sudo chown www-data:www-data /var/www/web-cms/backend/current/.env

# 3. Log Directory
sudo mkdir -p /var/log/web-cms/
sudo chown www-data:www-data /var/log/web-cms/

# 4. Disable Directory Listing
# Ensure Apache config has: Options -Indexes
```

---

## 6. Security Headers (To Implement)

### Recommended Headers for Production

```apache
# In Apache Virtual Host
Header always set X-Frame-Options "SAMEORIGIN"
Header always set X-Content-Type-Options "nosniff"
Header always set X-XSS-Protection "1; mode=block"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set Permissions-Policy "geolocation=(), microphone=(), camera=()"

# Content Security Policy (adjust as needed)
Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';"
```

---

## 7. Summary

| Category | Status | Priority |
|----------|--------|----------|
| PHP/Node Versions | ✅ Current | - |
| Debug Mode | ⚠️ Configurable | High |
| File Permissions | ⚠️ Needs hardening | High |
| SSL/HTTPS | ✅ Configured | - |
| CORS | ⚠️ Needs restriction | Medium |
| Security Headers | ❌ Not implemented | Medium |
| Environment Protection | ⚠️ File perms needed | High |

**Critical Actions for Production:**
1. Set `APP_DEBUG=false` in production .env
2. Set `APP_ENV=production` in production .env
3. Fix storage/cache directory permissions
4. Restrict CORS origins
5. Add security headers to Apache config
6. Enable `SESSION_SECURE_COOKIE=true`
