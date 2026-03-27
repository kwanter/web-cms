# API Client Review

**Scan Date:** 2026-03-27  
**File:** `frontend/src/lib/cms-client.ts`

## Summary

| Aspect | Status | Notes |
|--------|--------|-------|
| Error Handling | Good | Try/catch with graceful fallbacks |
| Timeout Handling | Missing | No explicit timeout configuration |
| Type Safety | Excellent | Full TypeScript coverage |
| Environment Config | Good | Flexible URL resolution |

## Detailed Review

### Architecture

The CMS client is a well-structured module providing:
- 16 exported API functions for content fetching
- Automatic URL resolution with fallback chain
- Environment-based configuration
- Request/response logging in dev mode

### Error Handling

Each API function wraps requests in try/catch:

```typescript
export async function getNavigation(): Promise<ApiNavigationResponse> {
  try {
    return (await requestJson<ApiNavigationResponse>("navigation")) ?? {
      header: [],
      footer: [],
    };
  } catch {
    return { header: [], footer: [] };
  }
}
```

**Strengths:**
- Graceful degradation (returns empty data on failure)
- No unhandled promise rejections
- Dev-only error logging

### Concerns

#### 1. No Request Timeout (Medium Risk)

The `fetch` calls have no timeout, potentially causing hanging requests:

```typescript
// Current - no timeout
response = await fetch(url, { ... });
```

**Recommendation:** Add AbortController timeout:
```typescript
const controller = new AbortController();
const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout
const response = await fetch(url, { signal: controller.signal });
clearTimeout(timeoutId);
```

#### 2. Error Logging Uses console.error

While gated by `SHOULD_LOG_CMS_ERRORS`, it should use a proper logger in production.

#### 3. fetch Error Propagation

Network errors are thrown, not returned as null:

```typescript
catch (error) {
  if (SHOULD_LOG_CMS_ERRORS) {
    console.error("CMS fetch failed", { path, url: url.toString(), error });
  }
  throw error; // <-- Thrown, not returned
}
```

This is caught by the outer try/catch in API functions, but could be more explicit.

### Positive Findings

1. **Revalidation Support:** `CMS_REVALIDATE_SECONDS = 60` for ISR
2. **404 Handling:** `allow404` option for graceful 404s
3. **Type Safety:** All functions have explicit return types
4. **URL Building:** Proper `URL` API usage with query params
5. **Asset Resolution:** `resolveCmsAssetUrl` handles storage paths

### Functions Provided

| Function | Endpoint | Error Fallback |
|----------|----------|----------------|
| getNavigation | GET /navigation | Empty header/footer arrays |
| getHomepage | GET /homepage | null |
| getPosts | GET /posts | Empty paginated response |
| getPost | GET /posts/:slug | null |
| getPreviewPost | GET /previews/posts/:id | null |
| getPage | GET /pages/:slug | null |
| getPreviewPage | GET /previews/pages/:id | null |
| getApplications | GET /applications | Empty array |
| getGallery | GET /gallery | Empty paginated response |
| getJadwalSidang | GET /jadwal-sidang | Empty paginated response |
| getCaseStatistics | GET /case-statistics | Empty array |
| getLatestSurveys | GET /surveys/latest | Empty object |
| searchPublicContent | GET /search | Empty results |
| trackVisitor | POST /visitors | No fallback (fire-and-forget) |

## Recommendations

1. **Add fetch timeout** (priority: medium)
2. **Add retry logic** for transient failures (priority: low)
3. **Consider structured logging** instead of console.error
4. **Add request ID** for distributed tracing

## Conclusion

A well-designed API client with good error handling patterns. The main improvement needed is adding request timeouts to prevent hanging requests.
