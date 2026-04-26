# Quick Start Commands

**Essential commands for this project**

---

## Backend (Laravel)

```bash
# Start Laravel dev server
php artisan serve

# Run migrations
php artisan migrate

# Reset + seed (after migration cleanup)
php artisan migrate:fresh --seed

# Run tests
php artisan test

# Clear + rebuild cache
php artisan optimize:clear
```

## Frontend (Next.js)

```bash
# Start Next.js dev server
npm run dev

# Run tests
npm test

# Lint + fix
npm run lint

# Build for production
npm run build
```

## Database

```bash
# Migrations (single table per file — check for duplicates!)
php artisan migrate

# Seed data
php artisan db:seed

# Full reset (clean slate)
php artisan migrate:fresh --seed
```

## Common Workflows

1. **Starting work on feature**:
   - `git checkout -b feature/your-feature`
   - Review architecture in `.claude/ARCHITECTURE_MAP.md`

2. **Running tests**:
   - Backend: `php artisan test`
   - Frontend: `npm test`

3. **Deploying** (after PR merge):
   - `git checkout master && git pull`
   - `php artisan migrate`
   - `cd frontend && npm run build`

---

**Last Updated**: 2026-04-25