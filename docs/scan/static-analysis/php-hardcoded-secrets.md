# Hardcoded Secrets Scan

**Scan Date:** 2026-03-27  
**Command:** `rg -i 'password|secret|api_key|token' backend/app/ backend/config/`

## Summary

| Category | Count | Status |
|----------|-------|--------|
| **Env-based Configs** | 16 | OK - Using `env()` |
| **Security Pattern Detection** | 1 | OK - Legitimate security scanner |
| **Potential Issues** | 0 | None found |

## Detailed Findings

### Config Files - All Using env() (GOOD)

All secret configurations properly use `env()` helper:

| File | Line | Variable | Usage |
|------|------|----------|-------|
| `config/filesystems.php` | 53 | `AWS_SECRET_ACCESS_KEY` | S3 filesystem |
| `config/database.php` | 54 | `DB_PASSWORD` | MySQL connection |
| `config/database.php` | 74 | `DB_PASSWORD` | MySQL connection |
| `config/database.php` | 94 | `DB_PASSWORD` | MySQL connection |
| `config/database.php` | 109 | `DB_PASSWORD` | MySQL connection |
| `config/database.php` | 160 | `REDIS_PASSWORD` | Redis connection |
| `config/database.php` | 173 | `REDIS_PASSWORD` | Redis connection |
| `config/cache.php` | 61 | `MEMCACHED_PASSWORD` | Memcached |
| `config/cache.php` | 84 | `AWS_SECRET_ACCESS_KEY` | S3 cache |
| `config/queue.php` | 59 | `AWS_SECRET_ACCESS_KEY` | S3 queue |
| `config/services.php` | 18 | `POSTMARK_API_KEY` | Email service |
| `config/services.php` | 22 | `RESEND_API_KEY` | Email service |
| `config/services.php` | 27 | `AWS_SECRET_ACCESS_KEY` | AWS services |
| `config/services.php` | 33 | `SLACK_BOT_USER_OAUTH_TOKEN` | Slack integration |
| `config/mail.php` | 47 | `MAIL_PASSWORD` | SMTP password |

### Auth Configuration - Documented (OK)

`config/auth.php` contains password-related configuration comments and settings - all legitimate framework configuration.

### App Code Findings

#### 1. Login.php - Authentication (OK)

**File:** `app/Filament/Pages/Auth/Login.php:25`

```php
'password' => $data['password'],
```

**Status:** OK - This is form input handling, not a hardcoded secret.

#### 2. SecurityAuditService.php - Pattern Definitions (OK)

**File:** `app/Services/Scan/SecurityAuditService.php:18-27`

```php
private array $secretPatterns = [
    'aws_access_key' => '/(?i)aws(.{0,20})?[\'"][0-9a-zA-Z\/+]{20}[\'"]/',
    'aws_secret_key' => '/(?i)aws(.{0,20})?[\'"][0-9a-zA-Z\/+]{40}[\'"]/',
    // ... more patterns for detecting secrets
];
```

**Status:** OK - These are regex patterns for detecting secrets in code, not actual secrets.

#### 3. User.php - Model Configuration (OK)

**File:** `app/Models/User.php:28-51`

```php
protected $fillable = [
    'nip',
    'name',
    'role',
    'password',  // Password field name
    'last_login_at',
];

protected $hidden = [
    'password',         // Hidden from serialization
    'remember_token',   // Hidden from serialization
];

protected function casts(): array
{
    return [
        'password' => 'hashed',  // Auto-hash password
    ];
}
```

**Status:** OK - Standard Laravel user model configuration.

#### 4. SiteSettings.php - Theme Tokens (OK)

**File:** `app/Filament/Pages/SiteSettings.php:57-216`

References to `theme_tokens` - these are UI/design tokens, not security tokens.

#### 5. BackupDatabase.php - Command Building (OK)

**File:** `app/Console/Commands/BackupDatabase.php:76-77`

```php
if (($connection['password'] ?? '') !== '') {
    $command[] = '--password='.$connection['password'];
}
```

**Status:** OK - Uses database configuration from env, not hardcoded.

## Risk Assessment

| Risk Level | Count | Description |
|------------|-------|-------------|
| Critical | 0 | Hardcoded secrets found |
| High | 0 | Weak secret handling |
| Medium | 0 | Potentially sensitive data |
| Low | 0 | Configuration concerns |

## Recommendations

1. **No immediate action required** - All secrets properly use `env()`

2. **Verify .env is in .gitignore:**
   ```bash
   cat .gitignore | grep -E "^\.env"
   ```

3. **Consider pre-commit hooks:**
   ```bash
   # Install git-secrets or similar
   brew install git-secrets
   git-secrets --install
   ```

4. **Regular audits:** Run this scan periodically to catch accidental commits

## Conclusion

**No hardcoded secrets detected.** All sensitive configuration properly uses Laravel's `env()` helper function.
