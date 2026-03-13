# Environment Matrix

The production target is one HTTPS origin served by Apache:

- Public site: `https://example.com/`
- Laravel admin: `https://example.com/admin`
- Public API: `https://example.com/api/v1/public/*`

## Shared URL Contract

| Variable | App | Required | Example | Notes |
| --- | --- | --- | --- | --- |
| `APP_URL` | backend | yes | `https://example.com` | Used for Laravel-generated URLs and public storage URLs. |
| `FRONTEND_URL` | backend, frontend | yes | `https://example.com` | Shared public origin. The backend uses this for Filament preview links. The frontend uses it as the same-origin API fallback. |
| `BACKEND_API_BASE_URL` | frontend | recommended | `https://example.com/api/v1/public` | Overrides `FRONTEND_URL` when the API lives on a different origin. Leave aligned to the public origin for the Apache single-domain deployment. |

## Backend Variables

| Variable | Example | Notes |
| --- | --- | --- |
| `APP_ENV` | `production` | Required in production. |
| `APP_DEBUG` | `false` | Must be `false` on the VPS. |
| `DB_CONNECTION` | `mysql` | Production default. |
| `DB_HOST` | `127.0.0.1` | Use the VPS MySQL host. |
| `DB_PORT` | `3306` | Standard MySQL port. |
| `DB_DATABASE` | `web_cms` | Production database name. |
| `DB_USERNAME` | `web_cms` | Production database user. |
| `DB_PASSWORD` | `change-me` | Production database password. |
| `SESSION_DRIVER` | `database` | Matches the current app defaults. |
| `CACHE_STORE` | `database` | Matches the current app defaults. |
| `QUEUE_CONNECTION` | `database` | Required for scheduled jobs and background work. |
| `FILESYSTEM_DISK` | `public` | Required for uploaded media exposed through `/storage`. |
| `MAIL_MAILER` | `smtp` | Use real SMTP in production. |
| `MAIL_HOST` | `smtp.example.com` | SMTP host. |
| `MAIL_PORT` | `587` | SMTP port. |
| `MAIL_USERNAME` | `notifications@example.com` | SMTP username. |
| `MAIL_PASSWORD` | `change-me` | SMTP password. |
| `MAIL_FROM_ADDRESS` | `notifications@example.com` | Sender address. |
| `MAIL_FROM_NAME` | `PN Tanah Grogot CMS` | Sender name. |
| `MYSQLDUMP_BINARY` | `/usr/bin/mysqldump` | Used by `php artisan database:backup`. |
| `BACKUP_RETENTION_DAYS` | `7` | Removes old backup artifacts automatically. |

## Frontend Variables

| Variable | Example | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Required by the standalone Node process. |
| `PORT` | `3000` | The Apache reverse proxy targets `127.0.0.1:3000`. |
| `HOSTNAME` | `127.0.0.1` | Keep the standalone server bound to localhost. |
| `FRONTEND_URL` | `https://example.com` | Same public origin used by Apache. |
| `BACKEND_API_BASE_URL` | `https://example.com/api/v1/public` | Set explicitly for clarity even though the frontend can derive it from `FRONTEND_URL`. |

## Placement

- Backend env file: `/var/www/web-cms/backend/current/.env`
- Frontend env file: `/etc/web-cms/frontend.env`
- Apache vhost template: [ops/apache/web-cms-vhost.conf.example](/Users/macbook/Documents/Developer/php/web-cms/ops/apache/web-cms-vhost.conf.example)
- systemd service template: [ops/systemd/web-cms-frontend.service.example](/Users/macbook/Documents/Developer/php/web-cms/ops/systemd/web-cms-frontend.service.example)
