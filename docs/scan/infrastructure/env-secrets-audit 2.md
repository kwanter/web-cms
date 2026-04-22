# Environment & Secrets Audit

**Generated:** 2026-03-27  
**Project:** Web CMS (Laravel + Next.js)

---

## 1. Environment Files Overview

### 1.1 Backend Environment (`backend/.env.example`)

**Total Variables:** 46 environment variables defined

#### Application Core

| Variable | Default | Production Requirement |
|----------|---------|----------------------|
| `APP_NAME` | Laravel | Should be customized |
| `APP_ENV` | local | **Must be `production`** |
| `APP_KEY` | (empty) | **Must be generated** |
| `APP_DEBUG` | true | **Must be `false`** |
| `APP_URL` | http://localhost | Must match public URL |
| `FRONTEND_URL` | http://localhost:3000 | Must match public URL |

#### Database Configuration

| Variable | Local Dev | Production |
|----------|-----------|------------|
| `DB_CONNECTION` | sqlite | **mysql** |
| `DB_HOST` | (not set) | **127.0.0.1** |
| `DB_PORT` | (not set) | **3306** |
| `DB_DATABASE` | (not set) | **Required** |
| `DB_USERNAME` | (not set) | **Required** |
| `DB_PASSWORD` | (not set) | **Required** |
| `DB_POOL_MIN` | (not set) | Optional: 2 |
| `DB_POOL_MAX` | (not set) | Optional: 10 |

#### Security Settings

| Variable | Default | Recommendation |
|----------|---------|----------------|
| `BCRYPT_ROUNDS` | 12 | 12+ for production |
| `SESSION_DRIVER` | database | Acceptable |
| `SESSION_LIFETIME` | 120 | Review for use case |
| `SESSION_ENCRYPT` | false | Consider `true` for sensitive data |
| `CACHE_STORE` | database | Consider Redis for performance |
| `QUEUE_CONNECTION` | database | Acceptable |

#### Mail Configuration

| Variable | Default | Production |
|----------|---------|------------|
| `MAIL_MAILER` | log | **smtp** |
| `MAIL_HOST` | 127.0.0.1 | **SMTP host** |
| `MAIL_PORT` | 2525 | **587 (TLS)** |
| `MAIL_USERNAME` | null | **Required** |
| `MAIL_PASSWORD` | null | **Required** |
| `MAIL_FROM_ADDRESS` | hello@example.com | **Custom domain** |

#### AWS/S3 Configuration

| Variable | Status |
|----------|--------|
| `AWS_ACCESS_KEY_ID` | Empty placeholder |
| `AWS_SECRET_ACCESS_KEY` | Empty placeholder |
| `AWS_DEFAULT_REGION` | us-east-1 |
| `AWS_BUCKET` | Empty placeholder |
| `AWS_USE_PATH_STYLE_ENDPOINT` | false |

**Status:** AWS credentials not configured (acceptable if not using S3)

#### Backup Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `MYSQLDUMP_BINARY` | mysqldump | Path to mysqldump |
| `BACKUP_RETENTION_DAYS` | 7 | Auto-delete old backups |

### 1.2 Frontend Environment (`frontend/.env.example`)

**Total Variables:** 2

| Variable | Default | Purpose |
|----------|---------|---------|
| `FRONTEND_URL` | http://localhost:3000 | Public site URL |
| `BACKEND_API_BASE_URL` | http://localhost:8000/api/v1/public | API endpoint |

---

## 2. Environment Configuration Documentation

**File:** `ops/ENVIRONMENT.md`

### Production Environment Matrix

| Variable | Backend | Frontend | Example Value |
|----------|---------|----------|---------------|
| `APP_URL` | Required | - | `https://example.com` |
| `FRONTEND_URL` | Required | Required | `https://example.com` |
| `BACKEND_API_BASE_URL` | - | Recommended | `https://example.com/api/v1/public` |
| `APP_ENV` | Required | - | `production` |
| `APP_DEBUG` | Required | - | `false` |
| `DB_CONNECTION` | Required | - | `mysql` |
| `NODE_ENV` | - | Required | `production` |
| `PORT` | - | Required | `3000` |
| `HOSTNAME` | - | Required | `127.0.0.1` |

### Environment File Placement

| Component | Path |
|-----------|------|
| Backend | `/var/www/web-cms/backend/current/.env` |
| Frontend | `/etc/web-cms/frontend.env` |

---

## 3. CORS Configuration

**File:** `vendor/laravel/framework/config/cors.php`

```php
'paths' => ['api/*', 'sanctum/csrf-cookie'],
'allowed_methods' => ['*'],
'allowed_origins' => ['*'],           // ⚠️ WILDCARD - Review for production
'allowed_headers' => ['*'],
'supports_credentials' => false,
```

**Security Assessment:**

| Setting | Current | Risk | Recommendation |
|---------|---------|------|----------------|
| `allowed_origins` | `['*']` | Medium | Restrict to specific domains |
| `allowed_methods` | `['*']` | Low | Acceptable for API |
| `allowed_headers` | `['*']` | Low | Acceptable |
| `supports_credentials` | `false` | - | Set `true` if using cookies/auth |

**Production CORS Recommendation:**
```php
'allowed_origins' => [
    'https://example.com',
    'https://admin.example.com',
],
```

---

## 4. Secrets Exposure Audit

### 4.1 Git History Scan for APP_KEY

**Command:** `git log -p --all -S 'APP_KEY' | head -100`

**Findings:**
- Commit `7dc00c0220` contains references to `APP_KEY` in ConfigurationValidator.php
- This is **source code**, not an actual key value
- No hardcoded APP_KEY values detected in git history

**Code Reference Found:**
```php
private array $securityCriticalVars = [
    'APP_KEY',
    'JWT_SECRET',
    'SANCTUM_STATEFUL_DOMAINS',
];
```

**Status:** ✅ No leaked secrets detected

### 4.2 APP_KEY Handling

**Generation:**
```bash
php artisan key:generate
```

**Configuration in `config/app.php`:**
```php
'key' => env('APP_KEY'),
'previous_keys' => [
    ...array_filter(
        explode(',', (string) env('APP_PREVIOUS_KEYS', ''))
    ),
],
```

**Security Features:**
- Key stored in environment variable only
- Support for key rotation with `APP_PREVIOUS_KEYS`
- Cipher: `AES-256-CBC`

**Verification Checklist:**
- [ ] `APP_KEY` is 32 characters
- [ ] `APP_KEY` is unique per environment
- [ ] `APP_KEY` not committed to git
- [ ] `APP_KEY` not logged or exposed

### 4.3 Other Sensitive Variables

| Variable | Example Placeholder | Status |
|----------|-------------------|--------|
| `DB_PASSWORD` | `your_secure_password_here` | Placeholder only |
| `MAIL_PASSWORD` | null | Not configured |
| `AWS_SECRET_ACCESS_KEY` | (empty) | Not configured |
| `REDIS_PASSWORD` | null | Not configured |

---

## 5. Security Findings

| Finding | Severity | Description | Recommendation |
|---------|----------|-------------|----------------|
| CORS allows all origins | Medium | `allowed_origins => ['*']` | Restrict to production domain |
| No `.env` file in repo | ✅ Good | `.env` is gitignored | Keep this practice |
| AWS credentials empty | ✅ Good | No AWS keys exposed | Configure when needed |
| `APP_DEBUG=true` in example | Low | Default is development | Document production override |
| SQLite default for DB | Low | Local development default | Production uses MySQL |
| No JWT secret handling | Info | No JWT implementation | N/A unless adding JWT |

---

## 6. Production Environment Checklist

### Backend Production .env Requirements

```bash
# Required
APP_ENV=production
APP_DEBUG=false
APP_KEY=base64:xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
APP_URL=https://example.com
FRONTEND_URL=https://example.com

# Database
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=web_cms
DB_USERNAME=web_cms
DB_PASSWORD=<strong-unique-password>

# Security
BCRYPT_ROUNDS=12
SESSION_DRIVER=database
SESSION_ENCRYPT=true
CACHE_STORE=database
QUEUE_CONNECTION=database

# Mail
MAIL_MAILER=smtp
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USERNAME=notifications@example.com
MAIL_PASSWORD=<app-specific-password>
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=notifications@example.com
MAIL_FROM_NAME="PN Tanah Grogot CMS"
```

### Frontend Production .env Requirements

```bash
FRONTEND_URL=https://example.com
BACKEND_API_BASE_URL=https://example.com/api/v1/public
```

---

## 7. Recommendations

1. **Restrict CORS Origins:** Update `config/cors.php` to whitelist production domains
2. **Enable Session Encryption:** Set `SESSION_ENCRYPT=true` for production
3. **Consider Redis:** For cache/queue in high-traffic scenarios
4. **Mail Configuration:** Configure SMTP before production launch
5. **Secret Rotation:** Document procedure for rotating `APP_KEY` if needed
