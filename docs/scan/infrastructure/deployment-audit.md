# Deployment Configuration Audit

**Generated:** 2026-03-27  
**Project:** Web CMS (Laravel + Next.js)

---

## 1. Apache Virtual Host Configuration

**File:** `ops/apache/web-cms-vhost.conf.example`

### Architecture Overview

```
HTTPS (443)
    |
    +---> /admin        -> PHP-FPM (Laravel Filament)
    +---> /api          -> PHP-FPM (Laravel API)
    +---> /build        -> PHP-FPM (Laravel assets)
    +---> /css          -> PHP-FPM (Laravel assets)
    +---> /fonts        -> PHP-FPM (Laravel assets)
    +---> /js           -> PHP-FPM (Laravel assets)
    +---> /livewire     -> PHP-FPM (Laravel Livewire)
    +---> /storage      -> PHP-FPM (Laravel storage)
    +---> /up           -> PHP-FPM (Health check)
    +---> /vendor       -> PHP-FPM (Laravel vendor assets)
    +---> /*            -> Proxy to Next.js (localhost:3000)
```

### Key Configuration Details

| Setting | Value |
|---------|-------|
| DocumentRoot | `/var/www/web-cms/backend/current/public` |
| PHP Handler | `proxy:unix:/run/php/php8.3-fpm.sock\|fcgi://localhost/` |
| Proxy Target | `http://127.0.0.1:3000/` |
| Proxy Timeout | 300 seconds |
| Connection Timeout | 5 seconds |

### Security Headers

```apache
RequestHeader set X-Forwarded-Proto "https"
RequestHeader set X-Forwarded-Port "443"
```

### SSL Configuration

- Certificate: Let's Encrypt (`/etc/letsencrypt/live/example.com/`)
- HTTP to HTTPS redirect enabled

---

## 2. Deployment Scripts

### 2.1 Backend Deployment (`deploy-backend.sh`)

**Location:** `ops/scripts/deploy-backend.sh`

```bash
Parameters:
  RELEASE_DIR=${1:-/var/www/web-cms/backend/current}
  PHP_BIN=${PHP_BIN:-/usr/bin/php}
  COMPOSER_BIN=${COMPOSER_BIN:-composer}
```

**Deployment Steps:**

| Step | Command | Purpose |
|------|---------|---------|
| 1 | `composer install --no-dev --prefer-dist --optimize-autoloader` | Install production deps |
| 2 | `php artisan down --retry=60` | Enter maintenance mode |
| 3 | `php artisan migrate --force` | Run database migrations |
| 4 | `php artisan storage:link` | Create storage symlink if missing |
| 5 | `php artisan optimize:clear` | Clear cached configs |
| 6 | `php artisan optimize` | Cache configs/routes/views |
| 7 | `php artisan queue:restart` | Restart queue workers |
| 8 | `php artisan up` | Exit maintenance mode |

**Safety Features:**
- `set -euo pipefail` - Exit on error, undefined vars, pipe failures
- `trap` - Ensures `artisan up` runs even on failure

### 2.2 Frontend Deployment (`deploy-frontend.sh`)

**Location:** `ops/scripts/deploy-frontend.sh`

```bash
Parameters:
  RELEASE_DIR=${1:-/var/www/web-cms/frontend/current}
  BUN_BIN=${BUN_BIN:-/usr/bin/bun}
  SYSTEMCTL_BIN=${SYSTEMCTL_BIN:-/bin/systemctl}
  SERVICE_NAME=${SERVICE_NAME:-web-cms-frontend}
```

**Deployment Steps:**

| Step | Command | Purpose |
|------|---------|---------|
| 1 | `bun install --frozen-lockfile` | Clean install dependencies |
| 2 | `bun run build` | Build Next.js standalone output |
| 3 | Copy public/static to standalone | Prepare static assets |
| 4 | `systemctl restart web-cms-frontend` | Restart frontend service |

**Standalone Build Process:**
```bash
rm -rf .next/standalone/public .next/standalone/.next/static
mkdir -p .next/standalone/.next
cp -R public .next/standalone/public
cp -R .next/static .next/standalone/.next/static
```

### 2.3 Smoke Check Script (`smoke-check.sh`)

**Location:** `ops/scripts/smoke-check.sh`

**Checks Performed:**

| Endpoint | Expected Status | Description |
|----------|-----------------|-------------|
| `/` | < 400 | Homepage |
| `/admin/login` | < 400 | Admin login page |
| `/api/v1/public/navigation` | < 400 | Navigation API |
| `/api/v1/public/homepage` | < 400 | Homepage API |
| `/api/v1/public/jadwal-sidang` | < 400 | Jadwal sidang API |

**Payload Validation:**
- Checks for `"integrations"` field in homepage API response

---

## 3. Process Management

### 3.1 Queue Worker Supervisor Configuration

**File:** `ops/supervisor/backend-queue.conf.example`

```ini
[program:web-cms-backend-queue]
command=/usr/bin/php artisan queue:work --queue=default --sleep=3 --tries=3 --max-time=3600
user=www-data
numprocs=2                      # 2 worker processes
autostart=true
autorestart=true
stopwaitsecs=3600               # 1 hour graceful shutdown
stdout_logfile=/var/log/web-cms/backend-queue.log
stdout_logfile_maxbytes=20MB
stdout_logfile_backups=10
environment=APP_ENV="production"
```

**Worker Settings:**
- Queue: `default`
- Sleep between jobs: 3 seconds
- Max tries per job: 3
- Max runtime per worker: 3600 seconds (1 hour)
- Log rotation: 20MB max, 10 backups

### 3.2 Frontend Systemd Service

**File:** `ops/systemd/web-cms-frontend.service.example`

```ini
[Unit]
Description=PN Tanah Grogot Next.js frontend
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/var/www/web-cms/frontend/current
Environment=NODE_ENV=production
Environment=HOSTNAME=127.0.0.1
Environment=PORT=3000
EnvironmentFile=-/etc/web-cms/frontend.env
ExecStart=/usr/bin/node .next/standalone/server.js
Restart=always
RestartSec=5
StandardOutput=append:/var/log/web-cms/frontend.log
StandardError=append:/var/log/web-cms/frontend-error.log

[Install]
WantedBy=multi-user.target
```

**Service Settings:**
- User: `www-data`
- Bind address: `127.0.0.1:3000` (localhost only)
- Restart policy: Always, 5 second delay
- Environment file: `/etc/web-cms/frontend.env`

---

## 4. Scheduled Tasks

### 4.1 Laravel Scheduler Cron

**File:** `ops/cron/web-cms-scheduler.cron.example`

```cron
* * * * * www-data cd /var/www/web-cms/backend/current && /usr/bin/php artisan schedule:run >> /var/log/web-cms/scheduler.log 2>&1
```

**Configuration:**
- Runs every minute
- User: `www-data`
- Logs to: `/var/log/web-cms/scheduler.log`

---

## 5. Backup & Restore

**File:** `ops/BACKUP-RESTORE.md`

### Backup Command

```bash
cd /var/www/web-cms/backend/current
php artisan database:backup
```

**Backup Location:**
- Path: `/var/www/web-cms/backend/current/storage/app/backups`
- MySQL: `database-YYYYmmdd-His.sql`
- SQLite: `database-YYYYmmdd-His.sqlite`

**Retention:** Controlled by `BACKUP_RETENTION_DAYS` (default: 7 days)

### Required Backup Moments

1. Before every production deploy with migrations
2. Before WordPress import rehearsals
3. Before manual restore drills

### MySQL Restore Procedure

1. Enter maintenance mode: `php artisan down`
2. Restore dump: `mysql --host=127.0.0.1 --user=web_cms --password web_cms < dump.sql`
3. Clear caches: `php artisan optimize:clear`
4. Re-optimize: `php artisan optimize`
5. Restart workers: `php artisan queue:restart`
6. Exit maintenance: `php artisan up`
7. Run smoke check

---

## 6. Deployment Readiness Assessment

| Component | Status | Notes |
|-----------|--------|-------|
| Apache Virtual Host | Ready | Example config provided, needs customization |
| Backend Deploy Script | Ready | Includes maintenance mode, migrations, optimization |
| Frontend Deploy Script | Ready | Builds standalone, restarts service |
| Smoke Check | Ready | Validates 5 endpoints + payload |
| Queue Workers | Ready | Supervisor config with 2 workers |
| Frontend Service | Ready | Systemd service with auto-restart |
| Scheduler | Ready | Cron entry for Laravel scheduler |
| Backup/Restore | Ready | Documented procedures with artisan command |

### Production Deployment Checklist

- [ ] Customize Apache vhost with actual domain
- [ ] Install SSL certificates (Let's Encrypt)
- [ ] Create `/var/www/web-cms/` directory structure
- [ ] Set up `www-data` user permissions
- [ ] Configure `/etc/web-cms/frontend.env`
- [ ] Install Supervisor and configure queue workers
- [ ] Install and enable systemd frontend service
- [ ] Add cron entry for scheduler
- [ ] Create log directory: `/var/log/web-cms/`
- [ ] Test backup/restore procedure
- [ ] Run smoke check after deployment
