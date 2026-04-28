# L1 Peer Code Review — Frontend (`frontend/`)

**Reviewer:** Claude Code (L1 peer review)
**Date:** 2026-04-28
**Target:** `frontend/src/` — Next.js 16 + React 19 + TypeScript
**Mode:** review | BLOCKING / NON-BLOCKING / NIT classification

---

## Executive Summary

The codebase is well-structured overall. Auth flow is solid, editors are feature-rich, and API client is robust. Six issues require attention before merge: two are correctness/functional bugs, two are security considerations, and two are missing test coverage.

---

## BLOCKING — Must fix before merge

### B1: `adminShow()` re-fetches raw JSON instead of using `adminRequest()`

**File:** `frontend/src/lib/cms-admin-client.ts` — lines 243–256

```ts
export async function adminShow<T>(resource: string, id: number): Promise<T> {
  const url = `${ADMIN_API_BASE}/${resource}/${id}`;
  console.log(`[adminShow] Fetching: ${url}`);
  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  // ... raw JSON parsing, no CSRF, no 401 redirect
```

`adminShow()` bypasses the `adminRequest()` wrapper entirely. It does not:
- Apply CSRF headers (irrelevant for GET, but pattern inconsistency)
- Emit structured error logs for 5xx
- Follow the same error-handling path (401 redirect, etc.)

This is inconsistent with `adminList`, `adminCreate`, `adminUpdate`, and `adminDelete`, all of which use `adminRequest()`. Every caller that uses `adminShow` (post-editor, page-editor, gallery-editor, application-editor, statistic-editor, survey-editor, menu page, users page, settings page, audit logs) relies on the raw `fetch` path for error handling.

**Risk:** If the error handling in `adminShow` diverges from `adminRequest` (e.g., new 401 redirect logic added to `adminRequest` later), these pages silently fail.

**Fix:** Rewrite `adminShow` to delegate to `adminRequest`:
```ts
export async function adminShow<T>(resource: string, id: number): Promise<T> {
  return adminRequest<T>(`${resource}/${id}`);
}
```
Remove the debug logs (`[adminShow] Fetching:`, `Status:`, `Body:`, `Parsed:`) — they log raw API responses to the console and are a security concern in production.

---

### B2: `application-editor.tsx` CSRF URL is malformed

**File:** `frontend/src/components/cms/application-editor.tsx` — lines 98–106

```ts
const response = await fetch(
  `${process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ?? "http://localhost:8000/api/v1"}/../sanctum/csrf-cookie`,
  { credentials: "include" }
);
```

This constructs a URL like `http://localhost:8000/api/v1/../sanctum/csrf-cookie` which resolves to `http://localhost:8000/api/sanctum/csrf-cookie` — incorrect. The correct CSRF endpoint is `http://localhost:8000/sanctum/csrf-cookie` (root path, not under `/api/v1/`).

**Impact:** Banner uploads fail silently — the CSRF token will be fetched from the wrong URL, likely returning an error page or nothing, causing the banner upload to fail with a generic error.

**Fix:** Use `ensureCsrfToken()` from `cms-admin-client.ts` instead:
```ts
import { adminCreate, adminShow, adminUpdate, resolveAdminAssetUrl, ensureCsrfToken, getCsrfTokenFromCookie } from "@/lib/cms-admin-client";

// In handleSave:
await ensureCsrfToken();
const csrfToken = getCsrfTokenFromCookie();
```
This is already done correctly in `gallery-editor.tsx` lines 179–180 — mirror that pattern.

---

## NON-BLOCKING — Should fix

### N1: `pages/page.tsx` has an inconsistent date parse for `created_at`

**File:** `frontend/src/app/cms/dashboard/posts/page.tsx` — line 263

```ts
new Date(post.created_at ?? "").toLocaleDateString("id-ID", {...})
```

`created_at` is a string (ISO8601 from API). If the API returns `null` or a malformed string, `new Date("")` returns `Invalid Date`, and `.toLocaleDateString()` returns `"Invalid Date"` (the string "Invalid Date"). This renders in the table cell as a visible error.

Other pages handle this with `post.created_at` being defined via type (non-optional in `AdminPost`). But `AdminPost.created_at` is typed `string | undefined` — the optional is inconsistent with the type definition.

**Fix:** Add a guard or use the same pattern as `post-editor.tsx` and `dashboard/page.tsx`:
```ts
post.created_at
  ? new Date(post.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
  : "—"
```

---

### N2: `adminShow` debug logging in production — information disclosure

**File:** `frontend/src/lib/cms-admin-client.ts` — lines 245, 252–254

```ts
console.log(`[adminShow] Fetching: ${url}`);
console.log(`[adminShow] Status: ${response.status}, Body: ${text.substring(0, 500)}`);
console.log(`[adminShow] Parsed:`, result);
```

These log raw API responses and parsed objects. In a production browser, this can:
1. Log sensitive user data (names, NIPs in error responses) to DevTools
2. Log internal API structure (IDs, field names) which could aid an attacker mapping the API

The logging respects `SHOULD_LOG_ERRORS` (only in dev), but the `[adminShow]` logs are unconditional and appear to be debug leftovers from development. The `adminRequest` path correctly guards its error logs; `adminShow` does not.

**Fix:** Either gate with `SHOULD_LOG_ERRORS` or remove the debug logs entirely (preferred — use structured server-side logging instead).

---

### N3: `collection-selector.tsx` sends `"null"` string to API

**File:** `frontend/src/components/cms/collection-selector.tsx` — line 58

```tsx
<SelectItem value="null">Tanpa Koleksi</SelectItem>
```

The `SelectItem value="null"` sends the string `"null"` to the API. The `onValueChange` handler parses it with `parseInt(val)` — which returns `NaN` for `"null"` — then passes `NaN` to `onChange(null)`. This is technically correct (the `value?.toString() || ""` in the Select trigger would show `null` string, and `parseInt("null")` is `NaN`, which is falsy — so `onChange(null)` is called), but it's fragile.

The cleaner pattern:
```tsx
<SelectItem value="__none__">Tanpa Koleksi</SelectItem>

onValueChange={(val) => onChange(val === "__none__" ? null : parseInt(val))}
```
This avoids the string `"null"` ambiguity entirely.

---

### N4: `post-editor.tsx` — `parseDateTimeLocal` silently returns `""` for malformed input

**File:** `frontend/src/components/cms/post-editor.tsx` — lines 110–122

```ts
function parseDateTimeLocal(localString: string): string {
  try {
    const [datePart, timePart] = localString.split("T");
    const [y, mo, d] = datePart.split("-").map(Number);
    const [h, mi] = timePart.split(":").map(Number);
    // WITA hour → UTC: subtract 8h with wrap-around
    const utcH = ((h - 8) + 24) % 24;
    const utcDate = new Date(Date.UTC(y, mo - 1, d, utcH, mi, 0, 0));
    return utcDate.toISOString();
  } catch {
    return "";
  }
}
```

If `localString` is `"2026-04-28T25:00"` (invalid hour), `Date.UTC` silently produces an invalid date and `.toISOString()` throws — caught by the `catch`, returning `""`. This means a malformed datetime-local input silently becomes `null` in the form state with no user feedback. The form submits with `published_at: null` without the user knowing.

While browsers validate `datetime-local` inputs, programmatic setting (e.g., from paste) bypasses validation.

**Fix (NIT):** Add a validation check:
```ts
if (isNaN(y) || isNaN(mo) || isNaN(d) || isNaN(h) || isNaN(mi)) return "";
const utcDate = new Date(Date.UTC(y, mo - 1, d, h - 8, mi, 0, 0));
if (isNaN(utcDate.getTime())) return "";
```
This is also duplicated in `page-editor.tsx` — same WITA date helpers appear verbatim.

---

## Security Considerations

### S1: `sanitize-html` allows `iframe sandbox` attribute

**File:** `frontend/src/lib/sanitize-html.ts` — line 21

```ts
'iframe': ['src', 'width', 'height', 'style', 'title', 'allow', 'allowfullscreen', 'frameborder', 'sandbox'],
```

`iframe` elements rendered from user/admin content in the RichTextEditor can include a `sandbox` attribute. While `sanitize-html` does not validate the value of the `sandbox` attribute, the configured attribute list is very broad (`allow`, `allowfullscreen`, `frameborder` are all deprecated/risky). In context, this appears acceptable since:

- The editor is admin-only (authenticated users)
- The backend also sanitizes HTML on save
- The comment in `rich-text-editor.tsx` (line 74–76) explicitly notes: "Do NOT add sandbox attribute — Chrome blocks its built-in PDF viewer in sandboxed iframes."

**Assessment:** Acceptable given admin-only access. However, the `sanitize-html` config and the Tiptap iframe extension should be kept in sync — consider adding a comment linking them.

---

## Test Coverage Gaps

### T1: No tests for `cms-admin-client.ts` helpers

The `adminRequest`, `adminList`, `adminShow`, `adminCreate`, `adminUpdate`, `adminDelete`, `login`, `logout`, `getAuthUser`, `resolveAdminAssetUrl` functions have zero unit tests. These are the backbone of every CMS operation.

Key scenarios to cover:
- `adminRequest` throws `AdminApiError` on non-2xx
- `adminRequest` throws `ValidationError` on 422 with errors
- `adminRequest` returns `undefined` on 204
- `login` calls CSRF then POST with correct headers
- `getAuthUser` returns `null` on 401 (not throws)
- `resolveAdminAssetUrl` handles `http://`, `/storage/`, and relative paths
- `logout` resets `csrfPromise` to `null`

---

### T2: No tests for any editor components

`post-editor.tsx`, `page-editor.tsx`, `gallery-editor.tsx`, `application-editor.tsx`, `survey-editor.tsx`, `statistic-editor.tsx` have zero tests. These are the most complex UI components (form state, async API calls, side effects).

Priority for test coverage:
1. **Post editor** — most complex (media handling, slug auto-gen, WITA date conversion, preview)
2. **Gallery editor** — media library browser integration, blob URL cleanup

---

### T3: No integration tests for protected routes

No tests verify that:
- Unauthenticated users are redirected from `/cms/dashboard/*`
- Authenticated users can access `/cms/dashboard`
- Users with `staff_humas` role cannot access `/cms/dashboard/users` (the UI hides the nav item, but there's no route-level protection)

---

## Style / Convention Notes (NIT)

### NI1: Duplicate WITA date helper functions

`formatDateTimeLocal` and `parseDateTimeLocal` are defined identically in both:
- `frontend/src/components/cms/post-editor.tsx` (lines 89–122)
- `frontend/src/components/cms/page-editor.tsx` (lines 44–75)

Extract to `frontend/src/lib/date-utils.ts`:
```ts
export function formatDateTimeLocal(isoString: string | null | undefined): string { ... }
export function parseDateTimeLocal(localString: string): string { ... }
```

---

### NI2: `application-editor.tsx` — duplicated slug-URL base resolution

Lines 119–121 duplicate the `resolveAdminApiBaseUrl()` logic from `cms-admin-client.ts`:
```ts
const baseUrl =
  process.env.NEXT_PUBLIC_BACKEND_API_BASE_URL?.replace(/\/+$/, "") ??
  "http://localhost:8000/api/v1";
const url = `${baseUrl}/admin/applications${isEditing ? `/${applicationId}` : ""}`;
```

Use `ADMIN_API_BASE` directly from the client module, or export a helper.

---

### NI3: `menus/page.tsx` has a local `cn()` implementation

Line 161 defines `function cn(...classes: ...): string` locally. The shadcn `cn()` utility (`src/lib/utils.ts`) should be used instead. Duplicating it is a maintenance hazard.

---

### NI4: `post-editor.tsx` — debug log for batch media upload error

Line 270: `throw new Error(body.message ?? \`Upload failed (${response.status})\`)` — the console.error on line 210 logs the full HTTP response body, which may contain file metadata. Move to use structured `SHOULD_LOG_ERRORS` guard.

---

### NI5: `page-editor.tsx` — `handleEditorAttachmentUpload` has wrong comment

Lines 206–209:
```ts
// Uses adminUploadPostMedia() when pageId is known
const handleEditorAttachmentUpload = async (file: File, pageId?: number): Promise<string> => {
  if (pageId) {
    const { url } = await adminUploadPostMedia(pageId, file);
    return url;
  }
```

The comment says "when pageId is known" but `pagePostId` prop exists and is never used in this component. The `RichTextEditor` is rendered without `postId` or `pagePostId` (line 327), so attachments always use `adminUploadAttachment()`. The comment is misleading — consider removing or clarifying.

---

## Summary Table

| ID | Severity | Location | Issue |
|----|----------|----------|-------|
| B1 | BLOCKING | `cms-admin-client.ts:243` | `adminShow()` bypasses `adminRequest()`; debug logs leak data |
| B2 | BLOCKING | `application-editor.tsx:100` | CSRF URL malformed (`/../sanctum/csrf-cookie`) — banner uploads fail |
| N1 | NON-BLOCKING | `posts/page.tsx:263` | `new Date("")` renders "Invalid Date" in table |
| N2 | NON-BLOCKING | `cms-admin-client.ts:245,252` | Unconditional `[adminShow]` debug logs in production path |
| N3 | NON-BLOCKING | `collection-selector.tsx:58` | `value="null"` string is fragile; use sentinel value |
| N4 | NON-BLOCKING | `post-editor.tsx:110` | `parseDateTimeLocal` silently returns `""` for bad input |
| S1 | SECURITY | `sanitize-html.ts:21` | iframe sandbox allowed — acceptable given admin-only access |
| T1 | COVERAGE | `cms-admin-client.ts` | No unit tests for core API helpers |
| T2 | COVERAGE | editors | No tests for any editor component |
| T3 | COVERAGE | routes | No integration tests for route protection |
| NI1 | NIT | editors | Duplicate WITA date helpers in post-editor + page-editor |
| NI2 | NIT | `application-editor.tsx` | Duplicated base URL resolution |
| NI3 | NIT | `menus/page.tsx:161` | Local `cn()` duplicates shadcn utility |
| NI4 | NIT | `post-editor.tsx:210` | Debug log in production code path |
| NI5 | NIT | `page-editor.tsx:206` | Misleading comment about `pagePostId` prop |

---

## Recommended Fix Order

1. Fix B1 (`adminShow`) — central API helper; impacts all editor pages
2. Fix B2 (application-editor CSRF) — banner uploads silently fail without this
3. Fix N1, N2 — quick wins, improve robustness
4. Extract WITA date helpers to shared module (NI1) — prevents future divergence
5. Add unit tests for `cms-admin-client` helpers (T1) — foundation for all other tests
6. Address remaining NITs and coverage gaps at leisure