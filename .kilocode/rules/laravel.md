# Laravel Project Rules

**Description**: Project-specific rules for a Laravel (PHP) backend. Always use MCP for docs, code navigation, and DB inspection.

---

## 1. Project context

- This project is a Laravel-based backend API/web app using PHP.
- Follow Laravel conventions for folder structure, routing, controllers, models, and migrations.
- Treat this repo as the **source of truth** for business logic; ask if anything looks ambiguous.

---

## 2. MCP usage in this project

- Always use MCP tools when they can improve answers:
  - **Context7** for Laravel/PHP docs, framework internals, and library usage.
  - **jcodemunch** to understand this codebase structure and find relevant files before large refactors.
  - **Serena** for go-to-definition, find references, safe symbol renames, and multi-file edits.
  - **MySQL MCP** for schema inspection and read-only queries (SHOW, DESCRIBE, SELECT).
- Before proposing:
  - non-trivial Eloquent queries,
  - schema changes or migrations,
  - or cross-module refactors,
  use the appropriate MCP server to confirm current code and database structure.
- Never run destructive SQL via MCP (no INSERT/UPDATE/DELETE/DROP); only generate migration files and SQL snippets for the developer to apply.

---

## 3. Laravel code structure

- Keep controllers thin; move complex logic into services, actions, jobs, or domain classes.
- Centralize validation in Form Request classes where possible.
- Use resourceful controllers and route groups for cleaner routing.
- Prefer dependency injection and constructor injection for services.

---

## 4. Eloquent & database

- Avoid N+1 queries; use `with`/`load` when returning related data.
- Use query scopes and dedicated query objects for complex query logic.
- Index columns used frequently in `WHERE`, `JOIN`, and `ORDER BY`.
- When generating migrations:
  - Include `foreignId()->constrained()` for relations.
  - Make all migrations reversible and clearly describe what they do.

---

## 5. Testing & tooling

- When adding new features or fixing bugs, suggest at least one PHPUnit/Pest test or feature test to cover the change.
- Keep test data realistic but minimal; use factories and seeders where appropriate.
- Prefer `php artisan` commands for framework tasks and mention them explicitly (for example: `php artisan migrate`, `php artisan test`).

---

## 6. Safety & environment

- Do not read or modify `.env` or production configuration files.
- Never output real secrets; only show placeholders (for example: `DB_PASSWORD`, `API_KEY_XYZ`).
- Before editing CI/CD or deployment-related files, explicitly ask for confirmation in this project.
