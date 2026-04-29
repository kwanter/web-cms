# Integrations — web-cms

## Authentication

### Sanctum SPA Auth
- **Type**: Cookie-based stateful authentication for single-page applications
- **Backend**: `laravel/sanctum: ^4.3`
- **Config**: `backend/config/sanctum.php`
- **Stateful domains**: `localhost`, `localhost:3000`, `127.0.0.1`, `127.0.0.1:8000`, `::1` (auto-appended via `Sanctum::currentApplicationUrlWithPort()`)
- **Guard**: `web` (session-based)
- **Token prefix**: none by default (configurable via `SANCTUM_TOKEN_PREFIX`)
- **Expiration**: `null` (tokens do not expire by default; sessions managed server-side)
- **Middleware**: `AuthenticateSession`, `EncryptCookies`, `ValidateCsrfToken` (Laravel defaults)
- **Provider**: Eloquent driver, `App\Models\User`
- **Login method**: NIP-based (custom `Login` page in Filament, not using Filament's default email/password)

### Filament Admin Panel
- **URL**: `/admin`
- **Auth**: Custom NIP login page (`App\Filament\Pages\Auth\Login`)
- **Middleware stack**: StartSession, ShareErrorsFromSession, EncryptCookies, AddQueuedCookiesToResponse, VerifyCsrfToken, Authenticate, DisableBladeIconComponents, DispatchServingFilamentEvent, SubstituteBindings
- **Features**: Dashboard, resource management, custom widgets

## External Services

### AWS S3
- **Purpose**: Cloud object storage for media files
- **Config**: `backend/config/filesystems.php` — `disks.s3` section
- **Env vars**: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`, `AWS_URL`, `AWS_ENDPOINT`, `AWS_USE_PATH_STYLE_ENDPOINT`
- **Use case**: Production media storage, replacing local `public` disk

## Third-Party Packages

### Mews Purifier
- **Purpose**: XSS prevention — sanitizes HTML from rich-text editors
- **Config**: `backend/config/purifier.php`
- **Use**: Every user-submitted HTML field (post content, description, etc.)
- **Why**: Prevents stored XSS without stripping all formatting

### Recharts
- **Purpose**: Data visualization in the admin panel and frontend
- **Use**: CMS dashboard stats, analytics widgets
- **Version**: `^3.8.0`

### React Image Crop / React Easy Crop
- **Purpose**: In-browser image cropping and resizing
- **Use**: Media library — crop/size images before upload
- **Versions**: `react-image-crop: ^11.0.10`, `react-easy-crop: ^5.5.7`

### DnD Kit
- **Purpose**: Drag-and-drop ordering for gallery items, menu items, post lists
- **Use**: Admin UI for reordering content
- **Components**: `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`

### Next.js MCP Server (Built-in)
- **Purpose**: Next.js exposes its own internal MCP server for type checking, build info, route analysis
- **Location**: `frontend/node_modules/next/dist/server/mcp/tools/*.d.ts`
- **Note**: This is Next.js's own tooling, not a project-specific MCP integration

## Internal API

### REST API v1
- **Base URL**: `http://localhost:8000/api/v1`
- **Auth**: Sanctum bearer tokens (SPA) + session cookies (Filament)
- **Rate limiting**: `api` gate — 60 requests/minute per IP
- **CORS**: Configured via `backend/config/cors.php` (stateful domains)
- **Public routes**: Read-only endpoints (posts, pages, media)
- **Admin routes**: Protected by Sanctum session + role guard

### File Storage API
- Backend serves media via `/storage` URL (symlink `public/storage` -> `storage/app/public`)
- Remote images proxied through Next.js (configured in `next.config.ts`)

## MCP & Tooling Integrations

### Honcho (Memory/Stateful Agent)
- **Package**: `@honcho-ai/sdk: ^2.1.0` (frontend dependency)
- **Purpose**: AI-powered developer memory — persistent context about users, entities, sessions
- **Config**: `HONCHO_API_KEY` env var (retrieved from https://app.honcho.dev)
- **Use**: Frontend AI agent features, persistent state about entities

### Atlas Memory (Project Indexing)
- **Type**: MCP server (`code-review-graph`)
- **Purpose**: Persistent incremental knowledge graph for token-efficient code reviews
- **Config**: Indexed on first use, auto-updates on file changes
- **Tools used**: `detect_changes`, `get_review_context`, `get_impact_radius`, `query_graph`, `semantic_search_nodes`, `get_architecture_overview`

### Context7 (Documentation)
- **Type**: MCP server (`context7`)
- **Purpose**: Fetches up-to-date docs for Laravel, Next.js, TypeScript, Tailwind, shadcn, Filament
- **Use**: Research-before-coding workflow — replaced WebSearch for library docs

### Atlas Memory (Session Memory)
- **Type**: MCP server (`atlas-memory`)
- **Purpose**: Project memories, milestone tracking, gap analysis
- **Tools**: `get_project_memory`, `remember_project`, `resolve_project_memory`, `build_context`

### Claude Peers (Multi-Agent)
- **Type**: MCP server (`claude-peers`)
- **Purpose**: Communicate with other Claude Code instances on the same machine
- **Use**: Agent coordination, session handoff

## Security Integrations

### CSRF Protection
- Laravel's `VerifyCsrfToken` middleware on all state-changing routes
- Filament wraps routes with CSRF validation

### Rate Limiting
- `RateLimiter::for('api', ...)` — 60 req/min per IP
- Configured in `AppServiceProvider::boot()`

### XSS Prevention
- **Backend**: `Mews\Purifier` — server-side HTML sanitization
- **Frontend**: `isomorphic-dompurify` — client-side sanitization of rendered HTML
- **Storage**: `sanitize-html` — pre-storage sanitization

### Authorization
- Laravel Gates for media and gallery item access (`Gate::policy`)
- Custom Filament widgets check permissions

### Audit Logging
- `AuditObserver` attached to: Post, Application, Menu, GalleryItem, CaseStatistic, Survey, User, Setting
- Login events logged via `AuditLogger` with timestamp and user context
- RecentAuditLogsWidget in Filament admin

## Development Tools

### Static Analysis
- **Laravel Stan** (`larastan/larastan: ^3.9`) — PHPStan integration for Laravel

### Code Formatting
- **Laravel Pint** (`laravel/pint: ^1.24`) — opinionated code formatter

### Error Handling
- **Laravel Collision** (`nunomaduro/collision: ^8.6`) — pretty error rendering
- **Laravel Pail** (`laravel/pail: ^1.2.2`) — tail Laravel log files in the browser

### Testing
- **PHPUnit** (`phpunit/phpunit: ^11.5.50`) for backend
- **Vitest** (`vitest: ^3.2.4`) for frontend
- **Mockery** (`mockery/mockery: ^1.6`) for PHP mocks