# Code Conventions

## Backend (Laravel 12 + PHP 8.2+)

### Editor & Formatting

`.editorconfig` at `backend/`:
- charset: utf-8
- end_of_line: lf
- indent_size: 4, indent_style: space
- trim_trailing_whitespace: true
- Markdown files exempt from trailing whitespace trim
- YAML: indent_size 2

### Formatter

**Laravel Pint** — `./vendor/bin/pint --test` (CI runs without `--test` to auto-fix)
- PSR-12 style enforced automatically by Pint
- No manual php-cs-fixer config; Pint is the sole formatter

### Static Analysis

**PHPStan** — level not explicitly set, uses `larastan` extension
- Config: `backend/phpstan.neon` includes `vendor/larastan/larastan/extension.neon`
- Baseline: `backend/phpstan-baseline.neon` suppresses known issues
- CI: `./vendor/bin/phpstan analyse --no-progress`

### Naming Conventions

| Item | Convention | Example |
|------|-----------|---------|
| PHP files | kebab-case | `media-file-controller.php` |
| Classes | PascalCase | `MediaFileController` |
| Methods / variables | snake_case | `getMediaFile()`, `$file_path` |
| DB columns / env vars | snake_case | `created_at`, `DB_HOST` |
| Routes | kebab-case URI | `/api/v1/media-files` |
| Test classes | `*Test.php` suffix | `MediaFileApiTest.php` |

### Directory Structure

```
app/
├── Actions/          # Laravel Actions (single-action classes)
├── Console/Commands/ # Artisan commands
├── Exceptions/      # Custom exceptions
├── Filament/
│   ├── Resources/    # Filament resource classes
│   ├── Pages/       # Custom Filament pages
│   ├── Widgets/     # Filament widgets
│   └── Support/      # Filament helpers
├── Http/
│   ├── Controllers/  # API controllers (Api\V1 namespace)
│   ├── Middleware/
│   ├── Requests/     # Form request classes
│   └── Resources/    # API resource / collection classes
├── Models/          # Eloquent models
├── Observers/       # Model observers
├── Policies/        # Authorization policies
├── Providers/
├── Services/        # Business logic
│   └── Scan/        # Domain-specific services
└── Support/
    ├── Imports/     # Data import handlers
    └── Integrations/ # Third-party integrations
database/
├── factories/        # Model factories
├── migrations/      # Schema migrations
└── seeders/         # Database seeders
routes/
├── api.php
└── web.php
tests/
├── Feature/         # HTTP-level tests (API, commands, workflows)
└── Unit/            # Isolated unit tests (policies, models, services)
```

### API Conventions

- Base: `/api/v1`
- Controllers under `App\Http\Controllers\Api\V1\`
- Form Request classes in `Http\Requests` for validation
- API Resources in `Http\Resources` for response transformation
- Sanctum SPA auth on `/admin` routes

### Git Conventions (from project CI)

- Branches: `main`, `development`
- Commits: no explicit conventional commit config found; project uses standard commit messages

---

## Frontend (Next.js 16 + React 19 + TypeScript)

### Editor & Formatting

ESLint flat config (`frontend/eslint.config.mjs`):
- Extends `eslint-config-next/core-web-vitals`
- Custom rules: `import/order` (groups: builtin, external, internal, parent/sibling, index, object, type) with newline between groups, alphabetize ascending
- `import/no-duplicates: error`

Prettier not found as standalone config (likely handled by ESLint).

### TypeScript Config

`frontend/tsconfig.json`:
- `strict: true`
- `jsx: react-jsx`
- `moduleResolution: bundler`
- `allowJs: false`
- Path alias: `@/*` maps to `./src/*`

### Naming Conventions

| Item | Convention | Example |
|------|-----------|---------|
| Components | PascalCase, .tsx | `MediaGallery.tsx` |
| Hooks | camelCase, `use` prefix | `useAuthContext.ts` |
| Utilities / lib | camelCase, .ts | `cms-mappers.ts` |
| Types / interfaces | PascalCase | `MediaFileResponse` |
| CSS / tailwind classes | kebab-case | `media-gallery-container` |
| Test files | `*.test.ts` / `*.test.tsx` | `auth-context.test.tsx` |

### Directory Structure

```
src/
├── app/             # Next.js App Router pages
│   ├── (public)/   # Public-facing route group
│   ├── cms/        # CMS authenticated pages
│   └── api/        # API route handlers
├── components/
│   ├── ui/         # shadcn/ui base components
│   ├── cms/        # CMS-specific components
│   └── *.tsx       # Page-level or feature components
├── contexts/        # React contexts (auth, theme)
├── hooks/           # Custom React hooks
├── lib/              # Utilities, API clients, mappers
│   └── scan/        # Scan-related utilities
└── types/           # Shared TypeScript types
```

### Import Ordering (enforced by ESLint)

Groups must be declared in order, with newlines between:
1. builtin
2. external
3. internal (includes `@/*` path aliases)
4. parent / sibling
5. index
6. object
7. type

Alphabetize within each group, case-insensitive.

---

## CI/CD (GitHub Actions)

`.github/workflows/` at project root. Two active jobs:

**backend job** (PHP 8.3, Ubuntu):
1. Install dependencies (`composer install`)
2. `pint --test` (lint check)
3. `phpstan analyse --no-progress` (static analysis)
4. `php artisan test --parallel` (SQLite in-memory)

**frontend job** (Node 20, Ubuntu):
1. `bun install --frozen-lockfile`
2. `bun run lint` (ESLint)
3. `bunx tsc --noEmit` (TypeScript check)
4. `bun run test` (Vitest)

Triggers: push to `main`, `development`; PRs to `main`, `development`.

Security audit job also present (truncated in output).