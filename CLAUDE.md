# CLAUDE.md

Canonical repo guidance lives in `AGENTS.md`. Read it first.

Stack: Laravel 12 (PHP 8.3+) + Next.js 16. SQLite local / MySQL prod.

Quick start:
- `cd backend && composer dev` — full local dev (app :8000, admin /admin, frontend :3000)
- `cd backend && composer test` — preflight + full suite
- `cd frontend && npm run dev` — Next.js only

Do not run `php artisan serve` or `php artisan optimize:clear` (see AGENTS.md "Gotchas").

Last Updated: 2026-08-15
