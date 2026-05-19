# Testing Conventions

## Backend (Laravel 12 + Pest/PHPUnit)

### Framework & Runner

- **PHPUnit 11** — `php artisan test` wraps PHPUnit
- **Parallel execution** — `--parallel` flag in CI
- **Bootstrap**: `vendor/autoload.php`

### Test Suites

| Suite | Directory | Purpose |
|-------|-----------|---------|
| Unit | `tests/Unit/` | Isolated tests: models, policies, services, metadata logic |
| Feature | `tests/Feature/` | HTTP-level: API endpoints, commands, workflows, observers |

### Test File Naming

- `*Test.php` suffix
- Example: `MediaFileEnhancedApiTest.php`, `CollectionPolicyTest.php`

### Environment (phpunit.xml)

- `APP_ENV=testing`
- `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:` (in-memory SQLite for speed)
- Cache, session, queue all set to `array` driver
- Mailer: `array`
- Telescope, Pulse, Nightwatch disabled during tests

### Covered Areas (from existing test files)

- **Feature tests**: Admin API access, MediaFile CRUD, Collection CRUD, User API, Preview API, WordPress import, Integration sync, Scheduled publishing, Post observers, Visitor commands, Backup commands
- **Unit tests**: MediaFile metadata, Collection policies, Policy authorization

### Not Covered (convention: not tested)

- Filament admin panel (integration tests not present)
- Livewire components (no dedicated Livewire tests)
- Third-party integration services (mocked or skipped)

### CI Command

```bash
php artisan test --parallel
```

### Additional Backend Quality Tools

- **Laravel Pint**: code style via `./vendor/bin/pint --test`
- **PHPStan**: static analysis via `./vendor/bin/phpstan analyse --no-progress`
- No explicit coverage threshold enforced.

---

## Frontend (Next.js 16 + Vitest + React Testing Library)

### Framework & Runner

- **Vitest** — `bun run test` runs `vitest run`
- **Environment**: `jsdom`
- **Setup file**: `frontend/vitest.setup.tsx`
- **Timeout**: 10,000ms (test and hook)
- **Pool**: `forks` (parallelization)

### Coverage

- **Provider**: v8
- **Reporters**: text, json, html
- **Excluded from coverage**:
  - `node_modules/`
  - `vitest.setup.tsx`
  - `**/*.d.ts`
  - `**/*.test.{ts,tsx}`
  - Next.js page/layout files (`**/app/**/page.tsx`, `**/app/layout.tsx`)

### Test File Naming & Location

- `*.test.ts` or `*.test.tsx` suffix
- Co-located with source: `src/contexts/auth-context.test.tsx`, `src/components/public-pages.test.tsx`
- Library tests co-located: `src/lib/cms-mappers.test.ts`

### Covered Areas

- Auth context provider
- Public pages rendering
- CMS data mappers / utilities

### Not Covered (convention: not tested)

- App router pages (excluded from coverage)
- UI component library (shadcn/ui components not individually tested)
- API routes (integration-level not present)

### CI Commands

```bash
bun run lint      # ESLint
bunx tsc --noEmit # TypeScript check
bun run test      # Vitest
```

---

## CI/CD Pipeline (GitHub Actions)

### Triggers

- Push to `main`, `development`
- Pull requests to `main`, `development`

### Backend Job

Runs on MySQL service container:
1. `composer install`
2. `pint --test` (style)
3. `phpstan analyse --no-progress` (static)
4. `php artisan test --parallel` (tests, SQLite in-memory)

### Frontend Job

1. `bun install --frozen-lockfile`
2. `bun run lint` (ESLint flat config)
3. `bunx tsc --noEmit` (TypeScript strict)
4. `bun run test` (Vitest)

### Security Audit Job

Present but details truncated.

---

## Overall Quality Gates

| Layer | Tool | Gate |
|-------|------|------|
| Backend style | Laravel Pint | `--test` fails on violations |
| Backend static | PHPStan | 0 errors (baseline suppresses known issues) |
| Backend tests | PHPUnit | parallel run, in-memory SQLite |
| Frontend style | ESLint | fails on rule violations |
| Frontend types | TypeScript | `strict: true`, `tsc --noEmit` |
| Frontend tests | Vitest | jsdom environment, co-located test files |

No formal coverage percentage gate exists in CI. Tests exist for API endpoints, commands, policies, metadata logic, and frontend contexts/utilities.