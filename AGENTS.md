# AGENTS.md - Web CMS

Instructions for agentic coding agents working in this repository.

## Project Structure

```
/backend     Laravel 12 API + Filament admin (PHP 8.2)
/frontend    Next.js 16 public site (TypeScript, React 19)
/ops         Deployment templates and runbooks
```

---

## Backend (Laravel)

### Build/Lint/Test Commands

```bash
cd backend

# Install dependencies
composer install

# Run all tests
php artisan test
# Or
composer test

# Run single test
php artisan test --filter=TestClassName
php artisan test tests/Feature/SpecificTest.php

# Lint code with Laravel Pint
./vendor/bin/pint

# Lint with auto-fix
./vendor/bin/pint --fix

# Run dev server
php artisan serve

# Run migrations
php artisan migrate
php artisan migrate --seed

# Clear caches
php artisan config:clear
php artisan cache:clear
```

### Code Style

- **PHP 8.2+**: Use strict types, typed properties, explicit return types
- **Formatting**: Laravel Pint (PSR-12 style, 4-space indentation)
- **Imports**: Ordered by length, `use` statements at top of file
- **Naming**:
  - Classes: `PascalCase`
  - Methods/Variables: `camelCase`
  - Constants: `SCREAMING_SNAKE_CASE`
  - Database tables: `snake_case`, plural
  - Models: `PascalCase`, singular
- **Error Handling**: Use typed exceptions, log with context, never expose internals to users
- **Architecture**: Thin controllers, Form Request validation, Service classes for business logic

---

## Frontend (Next.js)

### Build/Lint/Test Commands

```bash
cd frontend

# Install dependencies
npm install

# Run dev server
npm run dev

# Build for production
npm run build

# Run linting
npm run lint

# Run all tests
npm run test

# Run single test
npx vitest run --reporter=verbose src/components/Button.test.tsx
npx vitest run --reporter=verbose --testNamePattern="should render"

# Watch mode for development
npx vitest --watch
```

### Code Style

- **TypeScript**: Strict mode enabled, explicit types on exports, avoid `any`
- **Formatting**: ESLint with Next.js config, 2-space indentation
- **Imports**: Use path alias `@/` for `src/` directory
  ```typescript
  import { Button } from '@/components/Button';
  ```
- **Naming**:
  - Components: `PascalCase` (e.g., `UserProfile.tsx`)
  - Hooks: `useCamelCase` (e.g., `useAuth.ts`)
  - Utils/Lib: `camelCase` (e.g., `formatDate.ts`)
- **Components**: Function components with hooks, prefer Server Components unless state/effects needed
- **Error Handling**: Use error boundaries, handle async errors with try/catch

---

## Common Patterns

### Eloquent / Database
- Use `with()` for eager loading to avoid N+1
- Use `foreignId()->constrained()` in migrations
- Keep migrations reversible

### React / Next.js
- Server Components by default
- `use client` only when using state, effects, or browser APIs
- Keep environment variables server-side (use `NEXT_PUBLIC_` only for public values)

### Testing
- Laravel: Feature tests for endpoints, Unit tests for services
- Next.js: Component tests with Testing Library, use `data-testid` for selectors

---

## Environment

- Backend API base: `http://localhost:8000/api/v1/public`
- Frontend dev: `http://localhost:3000`
- Never commit `.env` files or real secrets

---

## MCP Usage

Use these MCP servers for better accuracy:
- **Context7**: Laravel/PHP/Next.js/React docs and APIs
- **jcodemunch**: Navigate codebase structure
- **Serena**: Find references, safe renames, multi-file edits
- **MySQL MCP**: Schema inspection (read-only)

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes` or `query_graph` instead of Grep
- **Understanding impact**: `get_impact_radius` instead of manually tracing imports
- **Code review**: `detect_changes` + `get_review_context` instead of reading entire files
- **Finding relationships**: `query_graph` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview` + `list_communities`

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need.

### Key Tools

| Tool | Use when |
|------|----------|
| `detect_changes` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context` | Need source snippets for review — token-efficient |
| `get_impact_radius` | Understanding blast radius of a change |
| `get_affected_flows` | Finding which execution paths are impacted |
| `query_graph` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes` | Finding functions/classes by name or keyword |
| `get_architecture_overview` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes` for code review.
3. Use `get_affected_flows` to understand impact.
4. Use `query_graph` pattern="tests_for" to check coverage.
