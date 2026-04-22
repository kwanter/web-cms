# Environment Variable Matrix

**Generated**: 2026-03-27

## Backend (`.env.example` vs `.env` usage)

### .env.example has values, .env is blank (local defaults not loaded)
These variables have defaults in `.env.example` but are empty in the actual `.env`:
- `APP_DEBUG`, `APP_ENV`, `APP_NAME`, `APP_URL`, `APP_LOCALE`, `APP_FALLBACK_LOCALE`, `APP_FAKER_LOCALE`
- `DB_CONNECTION`, `DB_DATABASE`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`
- `CACHE_STORE`, `SESSION_DRIVER`, `QUEUE_CONNECTION`, `BROADCAST_CONNECTION`
- `MAIL_*` (host, port, mailer, username, password, scheme)
- `LOG_CHANNEL`, `LOG_LEVEL`, `LOG_STACK`, `LOG_DEPRECATIONS_CHANNEL`
- `REDIS_*`, `MEMCACHED_HOST`, `AWS_*`
- `BCRYPT_ROUNDS`, `SESSION_LIFETIME`, `SESSION_PATH`, `SESSION_ENCRYPT`, `SESSION_DOMAIN`
- `FILESYSTEM_DISK`, `VITE_APP_NAME`

### .env.example has NO entry but used in code (needs verification)
- `FRONTEND_URL` — in .env.example but not in .env
- `BACKUP_RETENTION_DAYS` — in .env.example but not in .env
- `MYSQLDUMP_BINARY` — in .env.example but not in .env

### Backend-specific vars found in .env
- `DB_CONNECTION=sqlite` (local dev)
- `FRONTEND_URL=http://localhost:3000`

## Frontend (`.env.example` vs actual)

| Variable | In .env.example? | In .env? | Notes |
|----------|------------------|----------|-------|
| `BACKEND_API_BASE_URL` | Yes (with value) | Empty | Points to backend API |
| `FRONTEND_URL` | Yes (with value) | Not present | Legacy/unused? |

## Findings

1. **`.env.example` is incomplete** — many vars used in code have no `.env.example` entry or have empty values
2. **Local `.env` files are gitignored** — no secret exposure risk from git
3. **SQLite used locally** — `DB_CONNECTION=sqlite` with `database.sqlite` file
4. **MySQL targeted in production** — MCP config and ops docs reference MySQL
5. **`FRONTEND_URL` appears in both backend and frontend** — needs verification for cross-origin config
