# PN Tanah Grogot — Frontend

Next.js 16 public website for Pengadilan Negeri Tanah Grogot.

## Tech Stack

- **Framework**: Next.js 16 (App Router, React 19)
- **Language**: TypeScript 5.x (strict mode)
- **Styling**: Tailwind CSS
- **Charts**: Recharts
- **Testing**: Vitest + Testing Library

## Getting Started

```bash
cd frontend
bun install
bun run dev
```

The dev server runs at `http://localhost:3000`.

The frontend uses two distinct backend API bases, each with a canonical suffix
enforced at the resolver boundary:

- `BACKEND_API_BASE_URL` — server-only signed CMS read base, suffix `/api/v1/public`
- `NEXT_PUBLIC_BACKEND_API_BASE_URL` — browser/admin/auth base, suffix `/api/v1`

`FRONTEND_URL` is the frontend origin only (identity, CORS, sessions, previews)
and is **never** used for backend API discovery.

## Environment Variables

| Variable | Scope | Required | Description |
|----------|-------|----------|-------------|
| `BACKEND_API_BASE_URL` | Server | Yes (prod) | Signed CMS read base, e.g. `https://api.example.com/api/v1/public` |
| `BACKEND_API_SHARED_SECRET` | Server | Yes (prod) | Runtime HMAC credential; must match backend `API_SHARED_SECRET` |
| `NEXT_PUBLIC_BACKEND_API_BASE_URL` | Browser | Yes | Admin/auth/browser base, e.g. `https://api.example.com/api/v1` |
| `FRONTEND_URL` | Server | No | Frontend origin (CORS, sessions, previews). Not API discovery. |
| `SESSION_COOKIE` | Server | No | Laravel session-cookie name (default `web-cms-admin-session`) |
| `CI_ALLOW_EMPTY_CMS_PRERENDER` | CI | No | Set to `1` **only** in validation CI with `CI=true` during `next build` |

### Build modes

| Mode | Empty flag | Result |
|------|-----------|--------|
| Local dev | unset | Reads the configured backend |
| Validation CI | `1` + `CI=true` + build phase | Inert fixtures; output is never deployable |
| Release build | unset | Signed reads against production API; build fails on auth/required-resource failure |
| cPanel runtime | unset | ISR with runtime credential |

Validation fixtures are emitted only when all three conditions hold
(`NEXT_PHASE=phase-production-build`, `CI=true`, `CI_ALLOW_EMPTY_CMS_PRERENDER=1`).
`next build` without a reachable backend (and without the bypass) fails fast
rather than shipping an empty page.

> Deployable builds (`build:cpanel`, `build:release`) run `next build --webpack`. Next 16's
> default Turbopack standalone output externalizes the PostCSS config as a virtual module
> that fails to resolve at runtime, making on-demand `[slug]` detail pages return 500. Webpack
> inlines the CSS pipeline at build time and yields a working standalone tree. `build:validation`
> (CI-only fixtures, never run as a server) also uses `--webpack`.

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server (Turbopack) |
| `bun run build:cpanel` | Deployable live-CMS build for cPanel |
| `bun run build:validation` | Validation-only fixture build; never deploy |
| `bun run build` | Production build (requires reachable CMS) |
| `bun run start` | Start production server |
| `bun run lint` | Run ESLint |
| `bun run test` | Run Vitest (single run) |

## Project Structure

```
src/
  app/
    (public)/          # Public-facing pages
      page.tsx         # Homepage
      berita/          # News listing + detail
      halaman/         # Static pages
      pencarian/       # Search
      galeri/          # Gallery
      jadwal-sidang/   # Court schedule (SIPP)
      ...              # Other public routes
    cms/               # Admin SPA (content management at /cms)
  components/          # Shared React components
  lib/
    cms-client.ts      # API client (fetches from Laravel backend)
    cms-mappers.ts     # Maps API responses to view models
    cms-types.ts       # TypeScript types for API responses
```

## Testing

```bash
bun run test                    # Single run
bunx vitest --watch              # Watch mode
bunx vitest run --reporter=verbose src/path/to/test.tsx  # Single file
```

Tests use `jsdom` environment with mocked `next/image` and `next/link`.

## Build & Deploy

```bash
bun run build
bun run start:standalone        # Standalone server (for production)
```

The build produces a standalone Node.js server in `.next/standalone/`.
See `ops/` directory for Apache reverse proxy configuration.
