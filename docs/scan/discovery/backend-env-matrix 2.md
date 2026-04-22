# Backend Environment Variables Matrix

**Source**: `backend/.env.example`  
**Generated**: 2026-03-27T17:32:00+08:00  
**Framework**: Laravel 12 (PHP 8.2)

---

## Application Settings

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `APP_NAME` | ✅ Yes | `Laravel` | Application name displayed in UI/mails |
| `APP_ENV` | ✅ Yes | `local` | Environment: local, production, testing |
| `APP_KEY` | ✅ Yes | *(empty)* | Encryption key (generate with `php artisan key:generate`) |
| `APP_DEBUG` | ✅ Yes | `true` | Debug mode (disable in production) |
| `APP_URL` | ✅ Yes | `http://localhost` | Application base URL |
| `FRONTEND_URL` | ✅ Yes | `http://localhost:3000` | Frontend app URL for CORS/redirects |
| `APP_LOCALE` | Optional | `en` | Default locale |
| `APP_FALLBACK_LOCALE` | Optional | `en` | Fallback locale |
| `APP_FAKER_LOCALE` | Optional | `en_US` | Faker locale for seeding |
| `APP_MAINTENANCE_DRIVER` | Optional | `file` | Maintenance mode driver (file/database) |
| `BCRYPT_ROUNDS` | Optional | `12` | Password hashing rounds |

## Database Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DB_CONNECTION` | ✅ Yes | `sqlite` | Database driver: sqlite, mysql |
| `DB_HOST` | MySQL only | `127.0.0.1` | Database server host |
| `DB_PORT` | MySQL only | `3306` | Database server port |
| `DB_DATABASE` | MySQL only | `web_cms` | Database name |
| `DB_USERNAME` | MySQL only | `web_cms_user` | Database username |
| `DB_PASSWORD` | MySQL only | *(empty)* | Database password |
| `DB_POOL_MIN` | Optional | `2` | Connection pool min size |
| `DB_POOL_MAX` | Optional | `10` | Connection pool max size |
| `DB_POOL_IDLE_TIMEOUT` | Optional | `60000` | Pool idle timeout (ms) |
| `DB_POOL_QUEUE_LIMIT` | Optional | `0` | Pool queue limit |

## Session Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SESSION_DRIVER` | Optional | `database` | Session storage driver |
| `SESSION_LIFETIME` | Optional | `120` | Session lifetime (minutes) |
| `SESSION_ENCRYPT` | Optional | `false` | Encrypt session data |
| `SESSION_PATH` | Optional | `/` | Session cookie path |
| `SESSION_DOMAIN` | Optional | `null` | Session cookie domain |

## Cache & Queue

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CACHE_STORE` | Optional | `database` | Cache driver |
| `QUEUE_CONNECTION` | Optional | `database` | Queue driver |
| `BROADCAST_CONNECTION` | Optional | `log` | Broadcast driver |
| `FILESYSTEM_DISK` | Optional | `public` | Default filesystem disk |

## Redis Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `REDIS_CLIENT` | Optional | `phpredis` | Redis client type |
| `REDIS_HOST` | Optional | `127.0.0.1` | Redis server host |
| `REDIS_PASSWORD` | Optional | `null` | Redis password |
| `REDIS_PORT` | Optional | `6379` | Redis server port |

## Mail Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MAIL_MAILER` | Optional | `log` | Mail driver (log, smtp, ses) |
| `MAIL_SCHEME` | Optional | `null` | Mail encryption scheme |
| `MAIL_HOST` | Optional | `127.0.0.1` | SMTP host |
| `MAIL_PORT` | Optional | `2525` | SMTP port |
| `MAIL_USERNAME` | Optional | `null` | SMTP username |
| `MAIL_PASSWORD` | Optional | `null` | SMTP password |
| `MAIL_FROM_ADDRESS` | Optional | `hello@example.com` | Default from email |
| `MAIL_FROM_NAME` | Optional | `${APP_NAME}` | Default from name |

## Logging

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LOG_CHANNEL` | Optional | `stack` | Default log channel |
| `LOG_STACK` | Optional | `single` | Stack channels |
| `LOG_DEPRECATIONS_CHANNEL` | Optional | `null` | Deprecation log channel |
| `LOG_LEVEL` | Optional | `debug` | Minimum log level |

## Backup Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MYSQLDUMP_BINARY` | Optional | `mysqldump` | mysqldump binary path |
| `BACKUP_RETENTION_DAYS` | Optional | `7` | Backup retention period |

## AWS S3 Configuration

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `AWS_ACCESS_KEY_ID` | Optional | *(empty)* | AWS access key |
| `AWS_SECRET_ACCESS_KEY` | Optional | *(empty)* | AWS secret key |
| `AWS_DEFAULT_REGION` | Optional | `us-east-1` | AWS region |
| `AWS_BUCKET` | Optional | *(empty)* | S3 bucket name |
| `AWS_USE_PATH_STYLE_ENDPOINT` | Optional | `false` | Use path-style S3 URLs |

## Frontend Build

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_APP_NAME` | Optional | `${APP_NAME}` | App name passed to Vite build |

---

## Quick Setup Commands

```bash
cd backend

# Copy environment file
cp .env.example .env

# Generate app key
php artisan key:generate

# For SQLite (default)
touch database/database.sqlite

# For MySQL (production)
# Edit .env and uncomment MySQL section, set credentials

# Run migrations
php artisan migrate
```

## Security Notes

- ⚠️ **APP_KEY must be kept secret** - Used for encryption
- ⚠️ **APP_DEBUG must be false in production** - Exposes stack traces
- ⚠️ **DB_PASSWORD** - Use strong, unique passwords
- ⚠️ **AWS credentials** - Never commit to version control
- ⚠️ **Mail credentials** - Use app-specific passwords
