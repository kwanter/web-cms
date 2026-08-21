# Architecture Map

**File locations and project structure** — structural, not enumerative.
Per-endpoint truth: `backend/routes/api.php`. Per-command truth: `AGENTS.md`.

---

## Repository layout

```
web-cms/
├── backend/                          # Laravel 12 (PHP 8.3+) — API + Filament admin
│   ├── app/
│   │   ├── Http/Controllers/Api/V1/
│   │   │   ├── Public/               # Signed read-only public endpoints
│   │   │   ├── Admin/                # Sanctum + role-gated CRUD
│   │   │   └── Auth/                 # login / logout / me (stateful SPA session)
│   │   ├── Filament/                 # Pages (SiteSettings, CutoverControl) + Resources
│   │   ├── Models/ · Policies/ · Observers/
│   │   ├── Services/                 # Domain services (Integrations/, Scan/, …)
│   │   └── Support/                  # AdminRole, SafeOutboundUrl, Imports/WordPress/
│   ├── routes/api.php                # ALL API routes; role middleware declared per-route
│   └── packages → ../packages        # via composer path repos
├── packages/updater/                 # Sealed self-deploy subsystem (ADR-001), UPDATER_ENABLED-gated
├── frontend/                         # Next.js 16 (React 19, TS, Tailwind v4)
│   └── src/
│       ├── app/                      # public site + app/cms/dashboard/* (admin SPA)
│       ├── components/               # components/cms/* (admin UI) + public components
│       ├── contexts/auth-context.tsx # Auth provider (login/logout via admin client)
│       └── lib/                      # API clients + transport (see below)
├── ops/                              # Runbooks + cpanel-{preflight,package,deploy,split-packages}.sh
└── .github/workflows/                # backend, frontend, build-bootstrap, release (gitleaks runs inside backend.yml)
```

## Frontend API layer (`frontend/src/lib/`)

Three clients, one transport — do not fetch directly:

- `cms-client.ts` — server-side signed reads (`BACKEND_API_SHARED_SECRET`) → `/api/v1/public/*`
- `cms-browser-client.ts` — browser public reads (unsigned)
- `cms-admin-client.ts` — barrel over `cms-admin/*`; cookie-session admin calls → `/api/v1/admin/*`
- `cms-transport.ts` — shared request/signing/error core used by the above
- `cms-types.ts` + `cms-admin-types.ts` — hand-maintained API wire types,
  pinned by contract tests in `backend/tests/Feature/Api/V1/Contract/`.
  If a contract test fails, the API changed — update BOTH sides.

## Auth pattern (admin SPA)

1. `POST /sanctum/csrf-cookie` (stateful `web` middleware) → sets `XSRF-TOKEN` cookie
2. `POST /api/v1/auth/login` with `X-XSRF-TOKEN` header → server session cookie
3. Every `adminRequest()` call sends credentials + `X-XSRF-TOKEN` (see `cms-admin/core.ts`)

No bearer tokens. Public server-to-server reads are HMAC-signed (`api.signature` middleware).

---

**Last Updated**: 2026-08-21
