# SLO Document: Frontend (Next.js)

## Service Overview

Next.js 16 SPA frontend at `localhost:3000`. CMS admin screens with CRUD operations, public pages aggregating content from Laravel backend (`localhost:8000`), media library, session-based auth via Sanctum cookies.

## Dependencies

| Dependency | Type | SLO | Impact if Down |
|------------|------|-----|----------------|
| Laravel Backend (localhost:8000) | Hard | 99.5% | All CMS admin + public pages fail |
| Next.js Dev Server | Soft | 100% | Development only |
| Browser Session/Cookies | Hard | 100% | CMS admin inaccessible |

## SLIs (Service Level Indicators)

| SLI | Definition | Measurement | Current |
|-----|------------|-------------|---------|
| Page Load | Successful route renders / total | Lighthouse, build check | PASS (build clean) |
| API Error Rate | Failed API requests / total | Error state appearance | ~0% (graceful fallbacks) |
| Admin Screen Availability | Dashboard/stats load / total loads | Error boundary catches | PASS |
| Build Reliability | `next build` exit 0 | CI/CD gate | PASS |

## SLOs (Service Level Objectives)

| SLO | Target | Window |
|-----|--------|--------|
| Page Load Success | 100% | Per build |
| API Fallback Coverage | 100% | Every public API function has fallback |
| Error Boundary Coverage | CMS + public routes | Per route group |
| Loading States | Every async data fetch | Per component |

## Error Budget Policy

| Budget Remaining | Action |
|-----------------|--------|
| > 50% | Normal development |
| 25-50% | Increase monitoring on API failure rates |
| < 25% | Feature freeze, reliability focus |
| 0% | All hands on frontend reliability |

## Failure Modes

| Failure | Detection | Impact | Mitigation |
|---------|-----------|--------|------------|
| Backend down | Public pages return null, CMS pages show error | Public homepage blank, CMS shows error cards | Fallback empty arrays, error cards |
| Network timeout | fetch() throws | User sees error card | Retry not implemented; shows error |
| Session expired | 401 from API | CMS redirects to login (in layout) | Manual re-login |
| Image load fail | Broken image icon | Image slot empty | No placeholder pattern |
| Upload failure | Network error / server error | Toast error, user retries manually | No auto-retry |
| Build failure | `next build` exits non-zero | Deployment blocked | Good — blocked |

## Graceful Degradation

- Public pages: all API calls return safe defaults (empty arrays, null). Homepage shows empty sections.
- CMS admin: individual component errors caught per-page. GlobalError.tsx catches uncaught errors.
- Media browser: shows error text if fetch fails.
- Rich text editor: falls back to pulse skeleton until editor initialized.

## Monitoring & Alerting

- Build: `npm run build` must pass before deployment
- No runtime monitoring configured (no Sentry, no log aggregation)
- API health checker exists at `src/lib/scan/api-health-checker.ts` but is not wired into the app
- No client-side error tracking for production

## Recommendations

1. **Add client-side error tracking** (e.g., Sentry) for production runtime errors
2. **Implement retry with exponential backoff** for admin API mutations
3. **Add image placeholder/error fallback** in media browser
4. **Add CMS route-level loading.tsx** for skeleton screens on list pages
5. **Wire api-health-checker into a health endpoint** or scheduled check
6. **Consider React Query** (TanStack Query) for caching, invalidation, and retry