# API Endpoint Catalog

**Generated**: 2026-03-27
**Source**: `backend/routes/api.php`

## Public API (prefix: `/api/v1/public`)

| # | Method | URI | Controller | Validation | Rate Limit | Notes |
|---|--------|-----|------------|------------|------------|-------|
| 1 | GET | `/navigation` | `NavigationController::__invoke` | None | None | Returns menu tree |
| 2 | GET | `/homepage` | `HomepageController::__invoke` | None | None | Aggregated homepage data |
| 3 | GET | `/posts` | `PostController::index` | None | None | Paginated, supports `?page=&per_page=` |
| 4 | GET | `/posts/{post:slug}` | `PostController::show` | Route model binding | None | 404 if not published/post type |
| 5 | GET | `/pages/{post:slug}` | `PageController::__invoke` | Route model binding | None | 404 if not published/page type |
| 6 | GET | `/applications` | `ApplicationController::__invoke` | None | None | Optional `?location=` filter |
| 7 | GET | `/gallery` | `GalleryController::__invoke` | None | None | Active gallery items |
| 8 | GET | `/case-statistics` | `CaseStatisticController::__invoke` | None | None | Optional `?period=&case_type=` |
| 9 | GET | `/surveys/latest` | `SurveyController::__invoke` | None | None | Latest survey data |
| 10 | GET | `/search` | `SearchController::__invoke` | None | None | `?q=` parameter, LIKE search |
| 11 | GET | `/jadwal-sidang` | `JadwalSidangController::__invoke` | None | None | `?keyword=&date=` filters |
| 12 | GET | `/previews/posts/{post}` | `PreviewPostController::__invoke` | Signed URL (403 if invalid) | None | Named route |
| 13 | GET | `/previews/pages/{post}` | `PreviewPageController::__invoke` | Signed URL (403 if invalid) | None | Named route |
| 14 | POST | `/visitors` | `VisitorController::store` | Inline: path (required, max:255), referer (nullable, max:255) | None | Only write endpoint |

## Frontend API

| Method | URI | Handler | Notes |
|--------|-----|---------|-------|
| POST | `/api/visitors` | `frontend/src/app/api/visitors/route.ts` | Proxies to backend |

## Security Concerns

- **No rate limiting on any endpoint** — all 14 routes are unthrottled
- **No CORS middleware** configured at route level
- **No authentication** on any public API endpoint (by design, but worth noting)
- **SearchController** uses `LIKE "%{$term}%"` — Eloquent parameterizes but `%` wildcards are unescaped
- **VisitorController** is the only POST endpoint — primary write attack surface
- **Preview endpoints** use signed URLs (good) but signatures are validated with `hasValidSignature()` only
