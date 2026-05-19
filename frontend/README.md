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

By default the frontend calls the backend API at `http://localhost:8000/api/v1/public`.
Override with `BACKEND_API_BASE_URL` or `FRONTEND_URL` in `.env.local`.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `BACKEND_API_BASE_URL` | No | Full URL to backend API (e.g. `https://api.example.com/api/v1/public`) |
| `FRONTEND_URL` | No | Used to derive API base URL if `BACKEND_API_BASE_URL` is not set |

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server (Turbopack) |
| `bun run build` | Production build |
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
    dashboard/         # Admin dashboard (if client-side)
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
