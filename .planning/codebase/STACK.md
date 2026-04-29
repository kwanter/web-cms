# Tech Stack — web-cms

## Runtimes

| Component | Version | Notes |
|-----------|--------|-------|
| PHP | 8.2+ (platform lock: 8.3.30) | Composer's `platform.php` pins to 8.3.30 |
| Node.js | Not pinned in project files | nvm/Homebrew managed |
| Laravel | 12.x | `laravel/framework: ^12.0` |

## Backend

### Core Framework
- **Laravel 12** (`laravel/framework: ^12.0`) — application framework
- **Filament v4** (`filament/filament: ^4.0`) — admin panel, resource management, widgets
- **Sanctum v4** (`laravel/sanctum: ^4.3`) — SPA authentication (cookie-based, stateful)
- **Livewire v3** (`livewire/livewire: ^3.0`) — Filament's reactive component layer

### Supporting Packages
| Package | Version | Purpose |
|---------|---------|---------|
| `mews/purifier` | `*` | HTML sanitization (XSS prevention for rich-text content) |
| `doctrine/dbal` | `^4.4` | Database schema introspection / migrations |
| `laravel/tinker` | `^2.10.1` | REPL |
| `laravel/sail` | `^1.41` | Testing assertions |
| `laravel/boost` | `^2.3` | Laravel dev tooling |
| `laravel/pint` | `^1.24` | Code formatting |
| `larastan/larastan` | `^3.9` | Static analysis (PHPStan) |
| `fakerphp/faker` | `^1.23` | Test data |
| `mockery/mockery` | `^1.6` | Mocking |
| `nunomaduro/collision` | `^8.6` | Error handling |
| `phpunit/phpunit` | `^11.5.50` | Testing |
| `blade-ui-kit/blade-heroicons` | `2.7.0` | SVG icon set for Blade views |
| `blade-ui-kit/blade-icons` | `1.10.0` | Icon framework for Blade |

### Service Providers
- `AppServiceProvider` — model observers (PostObserver, AuditObserver), Gate policies (MediaFile, GalleryItem), rate limiting (`api: 60/min`), audit event listeners
- `AdminPanelProvider` — Filament panel at `/admin`, NIP-based login, custom widgets (CmsOverviewWidget, IntegrationHealthWidget, RecentAuditLogsWidget), account widget

## Frontend

### Core Framework
- **Next.js 16** (`next: ^16.0.0`) — React framework, App Router
- **React 19** (`react: ^19.0.0`, `react-dom: ^19.0.0`)
- **TypeScript 5.7** (`typescript: ^5.7.0`)

### UI Layer
| Package | Version | Purpose |
|---------|---------|---------|
| `tailwindcss` | `^4.2.2` | CSS framework |
| `@tailwindcss/postcss` | `^4.2.2` | PostCSS integration for Tailwind v4 |
| `shadcn` | `^4.1.2` | Component primitives (via Radix UI) |
| `radix-ui` | `^1.4.3` | Headless UI primitives |
| `class-variance-authority` | `^0.7.1` | Conditional class merging |
| `clsx` | `^2.1.1` | Utility for constructing className strings |
| `tailwind-merge` | `^3.5.0` | Tailwind class merging |
| `lucide-react` | `^1.7.0` | Icon library |
| `sonner` | `^2.0.7` | Toast notifications |
| `tw-animate-css` | `^1.4.0` | CSS animation utilities |

### Rich Text Editing
| Package | Version | Purpose |
|---------|---------|---------|
| `@tiptap/react` | `^3.22.1` | Headless rich-text editor |
| `@tiptap/starter-kit` | `^3.22.1` | Base extensions (bold, italic, etc.) |
| `@tiptap/extension-image` | `^3.22.3` | Image support |
| `@tiptap/extension-link` | `^3.22.1` | Link support |
| `@tiptap/extension-table` + siblings | `^3.22.x` | Table support |
| `@tiptap/extension-task-list` + item | `^3.22.3` | Task/checklist support |
| `@tiptap/extension-youtube` | `^3.22.3` | YouTube embeds |
| `@tiptap/extension-highlight`, `color`, `text-align`, `underline`, `typography`, `subscript`, `superscript` | `^3.22.x` | Formatting extensions |
| `@tiptap/extension-code-block-lowlight` | `^3.22.3` | Syntax-highlighted code blocks |
| `@tiptap/extension-character-count` | `^3.22.3` | Character/word count |
| `lowlight` | `^3.3.0` | Syntax highlighting engine |
| `tiptap-extension-resize-image` | `^1.3.3` | Draggable image resizing |
| `sanitize-html` | `^2.17.3` | Server-side HTML sanitization |
| `isomorphic-dompurify` | `^3.7.1` | Client-side HTML sanitization |

### Drag-and-Drop
| Package | Version | Purpose |
|---------|---------|---------|
| `@dnd-kit/core` | `^6.3.1` | Drag-and-drop primitives |
| `@dnd-kit/sortable` | `^10.0.0` | Sortable list utilities |
| `@dnd-kit/utilities` | `^3.2.2` | Shared DnD utilities |

### Image Handling
| Package | Version | Purpose |
|---------|---------|---------|
| `react-image-crop` | `^11.0.10` | Image cropping UI |
| `react-easy-crop` | `^5.5.7` | Canvas-based cropping |

### Charts
| Package | Version | Purpose |
|---------|---------|---------|
| `recharts` | `^3.8.0` | React charting library |

### Theming
| Package | Version | Purpose |
|---------|---------|---------|
| `next-themes` | `^0.4.6` | Dark/light mode persistence |

### Testing
| Package | Version | Purpose |
|---------|---------|---------|
| `vitest` | `^3.2.4` | Test runner |
| `@testing-library/react` | `^16.3.0` | Component testing |
| `@testing-library/jest-dom` | `^6.7.0` | DOM matchers |
| `@testing-library/user-event` | `^14.6.1` | User interaction simulation |
| `jsdom` | `^26.1.0` | DOM environment for tests |

### Linting
| Package | Version | Purpose |
|---------|---------|---------|
| `eslint` | `^9.0.0` | Linter |
| `eslint-config-next` | `^16.0.0` | Next.js ESLint rules |

### Memory Integration
| Package | Version | Purpose |
|---------|---------|---------|
| `@honcho-ai/sdk` | `^2.1.0` | AI-powered developer memory (Honcho API) |

## Build Tools & Asset Pipeline

### Backend
- Vite (via Laravel Vite plugin) — backend asset bundling
- Composer — PHP dependency management

### Frontend
- **Turbopack** — enabled in `next.config.ts` for fast dev builds
- **PostCSS** — via `@tailwindcss/postcss: ^4.2.2` for Tailwind v4 CSS processing
- **ESLint** — `frontend/eslint.config.mjs` (flat config)
- **TypeScript** — strict mode via `tsconfig.json`
- **Output: standalone** — Next.js standalone output for containerized deploys

### Configuration Files
| File | Purpose |
|------|---------|
| `frontend/eslint.config.mjs` | Flat ESLint config |
| `frontend/postcss.config.mjs` | PostCSS (Tailwind v4) |
| `frontend/vitest.config.ts` | Vitest test runner config |
| `frontend/next.config.ts` | Next.js config (standalone output, image optimization, Turbopack) |

## Database

### Connections Configured
| Driver | Config | Use |
|--------|--------|-----|
| `sqlite` | `database/database.sqlite` | Local development (default) |
| `mysql` | `127.0.0.1:3306` (env-driven) | Production |
| `mariadb` | env-driven | Production alternative |
| `pgsql` | env-driven | Not actively configured |

### Configuration Details
- Default connection: `sqlite` (env `DB_CONNECTION`)
- MySQL collation: `utf8mb4_unicode_ci`
- MySQL strict mode: enabled
- Connection pooling (production MySQL): `DB_POOL_MIN=2`, `DB_POOL_MAX=10`, `DB_POOL_IDLE_TIMEOUT=60000`
- SSL CA support: `MYSQL_ATTR_SSL_CA` env var (PHP 8.05+ uses `Mysql::ATTR_SSL_CA`, older uses `PDO::MYSQL_ATTR_SSL_CA`)

### Storage Disks
| Disk | Driver | Purpose |
|------|--------|---------|
| `local` | local | Private app storage (`storage/app/private`) |
| `public` | local | Public storage (`storage/app/public`), served via `/storage` URL |
| `s3` | s3 | Cloud storage (env-driven AWS credentials) |

## Session & Cache
- Cache driver: `database` (env `CACHE_STORE`)
- Session driver: `database` or `file` (env `SESSION_DRIVER`)
- Maintenance store: `database`
- Queue: `database` (env `QUEUE_CONNECTION`)