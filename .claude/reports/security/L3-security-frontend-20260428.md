# Security Scan Report — Frontend CMS

**Target:** `frontend/` (Next.js 16 + React 19 + TypeScript)
**Date:** 2026-04-28
**Mode:** Automated OWASP Top 10 + dependency CVE scan

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Medium | 4 |
| Low | 3 |

---

## Findings

### HIGH — Client-Side Authorization Only (Role-Based Access Control Bypass)

**Location:** `frontend/src/app/cms/dashboard/layout.tsx:67-69`

```typescript
const visibleNavItems = NAV_ITEMS.filter(
  (item) => !item.roles || item.roles.some((r) => hasRole(r)),
);
```

**Description:** Role-based navigation is enforced client-side only. Admin-restricted pages (Users, Audit Logs, Settings) hide their nav links for `staff_humas`, but the page components themselves contain no authorization checks. A `staff_humas` user who manually navigates to `/cms/dashboard/users` or `/cms/dashboard/settings` will render the page. The backend middleware enforces authorization, so requests fail at the API level -- but unauthenticated page shells and partial data exposure may occur.

**Recommendation:** Add a server-side or client-side route guard that checks `isAdminIt` before rendering restricted pages. At minimum, add an early redirect in each restricted page:

```typescript
// At top of each restricted page component
const { isAdminIt } = useAuth();
const router = useRouter();
useEffect(() => {
  if (!isAdminIt) router.push("/cms/dashboard");
}, [isAdminIt, router]);
```

**References:** CWE-285 (Improper Authorization), CWE-862 (Missing Authorization)

---

### HIGH — CSRF Token Not Enforced; Silent Fallback on Missing Token

**Location:** `frontend/src/lib/cms-admin-client.ts:129-135`

```typescript
let csrfHeaders: Record<string, string> = {};
if (method !== "GET" && method !== "HEAD") {
  await ensureCsrfToken();
  const csrfToken = getCsrfTokenFromCookie();
  if (csrfToken) {
    csrfHeaders = { "X-XSRF-TOKEN": csrfToken };
  }
  // NOTE: silently proceeds WITHOUT token if cookie is missing
```

**Description:** The CSRF protection has a silent fallback -- if `getCsrfTokenFromCookie()` returns `null`, the request proceeds without the `X-XSRF-TOKEN` header. This means if the CSRF cookie is not set for any reason (third-party cookie blocking, SameSite cookie restrictions, race condition), the request goes through unprotected. There is no validation that the token was actually received before proceeding.

**Recommendation:**
1. Throw an error or retry CSRF fetch if token is null after `ensureCsrfToken()`.
2. Implement a maximum retry (e.g., 1 retry) before failing the request.
3. Log a warning when a request proceeds without CSRF token in non-production.

**References:** CWE-352 (Cross-Site Request Forgery)

---

### MEDIUM — sanitize-html Allows `data-*` Attributes + All CSS Properties

**Location:** `frontend/src/lib/sanitize-html.ts:23, 26-29`

```typescript
allowedAttributes: {
  // ...
  '*': ['class', 'id', 'title', 'style', 'data-pdf-embed', 'containerstyle', 'wrapperstyle'],
},
allowedStyles: {
  '*': {
    '*': [/.*/],  // Allow ALL CSS properties and values
  },
},
```

**Description:**
1. The `data-*` wildcard in `allowedAttributes` permits all data attributes (e.g., `data-evil="..."`) through sanitization.
2. CSS property whitelisting is set to `[/.*/]` which permits ALL CSS, including `position:fixed`, `z-index:9999`, and `background:url(javascript:...)` (for browsers that respect it). While browsers generally block `javascript:` in CSS `background` URLs, other exfiltration vectors like `behavior` (IE), CSS keyframes with `content:url()`, or numeric CSS injection may be possible.

**Recommendation:**
1. Remove the `*` wildcard in `allowedAttributes`. Explicitly list only required attributes per tag.
2. Restrict CSS properties to a safe allowlist (e.g., `color`, `background-color`, `font-weight`, `text-align`, `padding`, `margin`, `width`, `height`, `max-width`).
3. Add URL validation in CSS values to reject `url(javascript:)`, `url(data:)`.

**References:** CWE-79 (XSS via CSS injection), CWE-83

---

### MEDIUM — Tiptap Link Extension: No `rel` Attribute, Allows `javascript:` URLs

**Location:** `frontend/src/components/cms/rich-text-editor.tsx:232-237`

```typescript
Link.configure({
  openOnClick: false,
  HTMLAttributes: {
    class: "text-primary underline cursor-pointer",
  },
}),
```

**Description:**
1. Links inserted via the editor have no `rel` attribute (no `noopener`, `nofollow`, etc.). This enables tabnabbing attacks (opened links can use `window.opener.location` to replace the page).
2. `setLink({ href: linkUrl })` does not validate the URL scheme. A user can insert `javascript:alert(1)` as a link. While modern browsers block `javascript:` links from executing when clicked, search-engine crawlers and feed readers may follow them, creating stored XSS risk.

**Recommendation:**
1. Add `rel="noopener noreferrer"` to all links inserted by the editor.
2. Add URL scheme validation in `handleSetLink()` to reject `javascript:` and other dangerous schemes:

```typescript
const isYoutube = /youtube\.com|youtu\.be/.test(linkUrl);
if (!isYoutube && !/^https?:\/\//.test(linkUrl)) {
  alert("Hanya tautan http/https yang didukung");
  return;
}
editor.chain().focus().extendMarkRange("link").setLink({
  href: linkUrl,
  rel: "noopener noreferrer",
}).run();
```

**References:** CWE-79 (Stored XSS), CWE-1021 (Missing Restriction)

---

### MEDIUM — Rich Text Editor Image Insertion Uses Unvalidated `file.url`

**Location:** `frontend/src/components/cms/media-library-browser.tsx:159, 220`

```typescript
<img src={f.url} alt={f.original_name} ... />
```

**Description:** The media library browser uses `f.url` directly from the API response as the `src` for `<img>` elements. The URL is not validated -- if the API returns an external URL (e.g., a SSRF vulnerability on the backend that allows fetching arbitrary URLs), the browser would load and display content from external sites. This could be used for tracking, phishing, or CSS injection.

**Recommendation:**
1. Validate that all media file URLs are either relative (`/storage/...`) or resolve to the trusted backend domain.
2. Reject absolute external URLs (except for explicitly allowed external sources like YouTube).
3. Alternatively, always proxy media through the Next.js frontend to prevent external URL leakage.

**References:** CWE-918 (SSRF), CWE-79

---

### MEDIUM — CSRF Debug Logging Exposes Tokens to Browser Console

**Location:** `frontend/src/lib/cms-admin-client.ts:43, 53-55, 66, 70-78, 140, 208`

```typescript
console.log("[CSRF] Token extracted:", token.substring(0, 20) + "...");
```

**Description:** CSRF tokens are logged to the browser console with `console.log()`. While the token is truncated to 20 characters, partial tokens in console logs can be combined with other logged data (full URL, headers) to reconstruct the token. Additionally, these logs persist in browser DevTools even after the session ends, creating a disclosure risk on shared workstations.

**Recommendation:**
1. Remove all `console.log` statements that include CSRF tokens or authentication-related data in production builds.
2. Replace with a structured debug flag that is only enabled in development:

```typescript
const DEBUG = process.env.NODE_ENV !== "production";
if (DEBUG && SHOULD_LOG_ERRORS) { console.log("[CSRF] ..."); }
```

**References:** CWE-532 (Information Exposure Through Log Files)

---

### LOW — No File Size Limit Enforced on Client Before Upload

**Location:** `frontend/src/components/cms/file-upload-dropzone.tsx:56`

**Description:** The dropzone UI mentions "Maksimal 50MB per berkas" but there is no client-side enforcement. Large files can be selected and the upload initiated, only to fail at the backend after the full file is transmitted. This creates a DoS vector where a user can repeatedly upload large files to exhaust server bandwidth.

**Recommendation:**
1. Add client-side file size validation before initiating upload:

```typescript
const MAX_SIZE = 50 * 1024 * 1024; // 50MB
const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (file && file.size > MAX_SIZE) {
    alert("File terlalu besar. Maksimal 50MB.");
    e.target.value = "";
    return;
  }
  // ...
};
```

2. Apply this check in all upload handlers (`gallery-editor.tsx`, `post-editor.tsx`, `rich-text-editor.tsx`).

**References:** CWE-400 (Resource Exhaustion)

---

### LOW — `poweredByHeader: false` Set in next.config.ts but Verify Server-Level

**Location:** `frontend/next.config.ts:19`

**Description:** The `poweredByHeader: false` option in `next.config.ts` removes the `X-Powered-By: Next.js` header from responses. However, this only applies to Next.js-generated responses. Proxied requests, static files, or edge deployments may still expose the header.

**Recommendation:** Verify server-level configuration to disable `X-Powered-By` at the hosting layer (Vercel/Node.js). Also add security headers via `headers()` in `next.config.ts`:

```typescript
headers() {
  return [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-XSS-Protection', value: '1; mode=block' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
  ];
}
```

**References:** CWE-16 (Configuration)

---

### LOW — Cookie Security Configuration Not Verified

**Location:** `frontend/src/lib/cms-admin-client.ts`

**Description:** The CMS relies on Sanctum session cookies for authentication. The security of these cookies depends entirely on backend configuration (`httpOnly`, `secure`, `sameSite` flags). No frontend code validates these attributes. If the backend sets cookies without `httpOnly: true`, JavaScript can read the session cookie. If `secure` is not set, cookies transmit over HTTP.

**Recommendation:**
1. Verify the backend sets `httpOnly: true`, `secure: true` (in production), and `sameSite: 'strict'` or `sameSite: 'lax'` on the Sanctum session cookie.
2. Add a frontend check that verifies the cookie attributes (cannot modify but can read via `document.cookie` in dev tools).

**References:** CWE-614 (Session Cookie Without Secure Flag), CWE-127 (Session Cookie HttpOnly)

---

### INFORMATION — NPM Dependency Vulnerabilities

**Location:** `frontend/package.json` (3 moderate CVEs)

| Package | Severity | CVE | Fixed Version |
|---------|----------|-----|---------------|
| `hono` | Moderate | GHSA-458j-xx4x-4375 | < 4.12.14 |
| `postcss` | Moderate | GHSA-qx2v-qp2m-jg93 | < 8.5.10 |

**Details:**
- `hono`: Improperly handles JSX attribute names allowing HTML injection in Hono JSX SSR. Affects Next.js bundling of `honcho` SDK. Fix: `npm audit fix`.
- `postcss`: XSS via unescaped `</style>` in CSS stringify output. Affects Next.js bundling. Fix requires `npm audit fix --force` which will update Next.js (potential breaking change -- test before applying).

**Recommendation:**
1. Test `npm audit fix` in a staging environment first.
2. If `postcss` fix requires Next.js upgrade, schedule it as a separate task.
3. Monitor for new versions of `@honcho-ai/sdk` that may include the `hono` security fix.

---

## Exploitable Vulnerabilities Summary

| # | Severity | Category | File | Status |
|---|----------|----------|------|--------|
| 1 | HIGH | Authorization | `dashboard/layout.tsx` | Client-side nav only; backend validates but page renders |
| 2 | HIGH | CSRF | `cms-admin-client.ts` | Silent fallback when token missing |
| 3 | MEDIUM | XSS/CSS | `sanitize-html.ts` | All CSS allowed, data-* wildcards |
| 4 | MEDIUM | XSS | `rich-text-editor.tsx` | No rel=, no javascript: validation |
| 5 | MEDIUM | SSRF | `media-library-browser.tsx` | External URL in img src |
| 6 | MEDIUM | Info Disclosure | `cms-admin-client.ts` | CSRF token in console.log |
| 7 | LOW | DoS | `file-upload-dropzone.tsx` | No client-side size limit |
| 8 | LOW | Config | `next.config.ts` | Missing security headers |
| 9 | LOW | Cookie | Backend-dependent | Cannot verify from frontend |

**Exploitable in practice:** None are trivially exploitable without an authenticated session. HIGH #1 and #2 require an authenticated attacker with `staff_humas` role to attempt privilege escalation or CSRF attacks. The MEDIA vulnerabilities (#3-5) require the attacker to also have admin CMS write access to inject malicious content.

---

## Positive Security Observations

- React's default escaping prevents most XSS vectors in rendered content.
- Tiptap editor content flows through `sanitize-html()` on preview, reducing stored XSS risk.
- Sanctum SPA auth with CSRF token provides defense-in-depth.
- Backend role middleware correctly enforces authorization on API requests.
- `poweredByHeader: false` removes information disclosure.
- Auth state stored in React state (not localStorage/sessionStorage), reducing token theft risk.
- `adminShow()` makes raw `fetch()` calls bypassing `adminRequest()` for GET -- consistent with how it handles the response body, but may miss CSRF token on future modifications.