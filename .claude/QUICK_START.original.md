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
bun run dev

# Run tests
bun run test

# Lint + fix
bun run lint

# Build for production
bun run build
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
   - Frontend: `bun run test`

3. **Deploying** (after PR merge):
   - `git checkout master && git pull`
   - `php artisan migrate`
   - `cd frontend && bun run build`

---

**Last Updated**: 2026-04-25