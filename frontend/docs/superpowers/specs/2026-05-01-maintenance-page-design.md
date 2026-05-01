# Maintenance Page Design Spec

**Date**: 2026-05-01
**Status**: Approved
**Scope**: Frontend + Backend (Laravel/Filament + Next.js)

---

## Objective

Display a branded maintenance page when:
1. Admin enables maintenance mode via CMS settings toggle
2. Laravel `artisan down` is active (API returns 503)
3. Frontend cannot reach the backend at all

---

## Architecture

```
Browser Request
  → Next.js middleware.ts
    → GET /api/v1/health (lightweight, cached 30s)
      ├─ { maintenance: true } → rewrite to /maintenance
      ├─ HTTP 503 → rewrite to /maintenance
      ├─ Network error → rewrite to /maintenance
      └─ OK → continue to requested page
```

---

## Backend Changes

### Migration

Add to `site_settings` table:
- `maintenance_enabled` — boolean, default false
- `maintenance_message` — text, nullable (custom message shown on page)

### SiteSettings Model

Add `maintenance_enabled` and `maintenance_message` to `$fillable`.

### Filament Settings Form

Add to existing settings page:
- Toggle: "Mode Pemeliharaan" (`maintenance_enabled`)
- Textarea: "Pesan Pemeliharaan" (`maintenance_message`) — shown when toggle is on

### Health Endpoint

New `GET /api/v1/health`:
- Returns JSON: `{ status: "ok" | "maintenance", maintenance: bool, message: string|null }`
- When `artisan down` is active: returns HTTP 503 with `{ status: "maintenance", maintenance: true, message: "..." }`
- When CMS toggle is on: returns HTTP 200 with `{ status: "maintenance", maintenance: true, message: "..." }`
- When all good: returns HTTP 200 with `{ status: "ok", maintenance: false, message: null }`

### DatabaseSeeder

Default: `maintenance_enabled: false`, `maintenance_message: null`

---

## Frontend Changes

### `src/middleware.ts` (new)

- Edge Runtime compatible
- Intercepts all requests except `/maintenance`, `/_next/*`, static assets
- Calls `/api/v1/health` with 30s in-memory cache
- On maintenance/error: `NextResponse.rewrite(new URL('/maintenance', request.url))`
- Cache invalidation: timestamp-based, no external dependencies

### `src/app/maintenance/page.tsx` (new)

Branded standalone page — no CMS data dependency:
- Court logo (static asset or inline SVG)
- "Situs Dalam Pemeliharaan" heading
- Custom message from CMS (passed via URL search param or localStorage fallback)
- Fallback message: "Kami sedang melakukan pemeliharaan. Silakan coba beberapa saat lagi."
- Contact info: phone + email (hardcoded from court identity)
- "Coba Lagi" button — re-checks health endpoint, redirects to `/` if OK
- Court branding colors: `#7a1e09`, `#fca311`, dark background

### `src/lib/cms-types.ts`

Add to `SiteSettingsView`:
```ts
maintenanceEnabled: boolean;
maintenanceMessage: string | null;
```

### `src/lib/cms-mappers.ts`

Map new `maintenance_enabled` / `maintenance_message` fields.

---

## Design Decisions

| Decision | Choice | Reason |
|---|---|---|
| Detection layer | Middleware | Catches all routes before rendering; no flash of content |
| Health endpoint | Separate from full settings | Lightweight, fast, no auth needed |
| Cache duration | 30s in-memory | Balances responsiveness with API load |
| Page dependencies | None (static) | Must work even when CMS is down |
| CMS toggle + artisan down | Both | CMS for planned, artisan for emergencies |

---

## Out of Scope

- Admin panel (Filament) is never blocked by maintenance mode
- Scheduled maintenance with auto-enable/disable
- Email/SMS notification when maintenance starts
- Maintenance mode analytics/logging
