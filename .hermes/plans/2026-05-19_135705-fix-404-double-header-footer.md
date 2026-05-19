# Plan: Fix doubled header/footer on 404 page

## Goal

Fix 404 rendering so public header/footer appear exactly once. Current bug: 404 page is wrapped by `PublicChrome` twice → doubled header + doubled footer.

## Root cause evidence

Inspected files:

- `frontend/src/app/(public)/layout.tsx`
  - wraps every public route child with `<PublicChrome {...chrome}>{children}</PublicChrome>`.
- `frontend/src/app/not-found.tsx`
  - also fetches homepage/navigation and wraps `<NotFoundScreen />` with `<PublicChrome {...chrome}>`.
- `frontend/src/components/public-pages.tsx`
  - `NotFoundScreen` itself only renders the card section; it does not render chrome.

Root cause:

`notFound()` from routes under `(public)` resolves to root `app/not-found.tsx`, while the `(public)` segment layout already remains active. Root not-found then adds another `PublicChrome` wrapper. Result: nested chrome → duplicate header/footer.

## Proposed fix

Create a route-group-scoped not-found page under `(public)` that renders only the 404 screen. Keep root `app/not-found.tsx` as either:

1. minimal no-chrome fallback; or
2. chrome-aware fallback only for non-public routes.

Recommended safest fix:

- Add `frontend/src/app/(public)/not-found.tsx`:
  ```tsx
  import { NotFoundScreen } from "@/components/public-pages";

  export default function PublicNotFound() {
    return <NotFoundScreen />;
  }
  ```
- Update `frontend/src/app/not-found.tsx` to avoid `PublicChrome` duplication. Prefer simple fallback:
  ```tsx
  import { NotFoundScreen } from "@/components/public-pages";

  export default function NotFound() {
    return <NotFoundScreen />;
  }
  ```
  Rationale: public pages get chrome from `(public)/layout.tsx`; root fallback must not assume public chrome.

## Implementation steps

1. Add public route-group not-found
   - File: `frontend/src/app/(public)/not-found.tsx`
   - Render only `<NotFoundScreen />`.
   - No API fetch, no `PublicChrome`.

2. Simplify root not-found
   - File: `frontend/src/app/not-found.tsx`
   - Remove imports:
     - `PublicChrome`
     - `getHomepage`
     - `getNavigation`
     - `mapChromeViewModel`
   - Render only `<NotFoundScreen />`.
   - Keep async? No. Make sync component.

3. Add/adjust regression test
   - Best target: component/layout integration if existing test setup supports it.
   - Practical target:
     - Add a focused test around `NotFoundScreen` remains chrome-free: no `banner/navigation/contentinfo` roles inside it.
     - Existing `public-chrome.test.tsx` already covers chrome rendering separately.
   - Optional if Next route-group testing is hard: rely on lint/build + browser smoke.

4. Validate
   ```bash
   cd /Users/macbook/Developer/php/web-cms/frontend
   bunx eslint "src/app/not-found.tsx" "src/app/(public)/not-found.tsx" "src/components/public-pages.tsx"
   bun run test -- public-pages
   bun run build
   ```

5. Browser smoke
   - Start frontend/backend if needed.
   - Visit a definitely missing public URL, e.g. `/halaman/__missing__`.
   - Confirm:
     - exactly one `.site-header`;
     - exactly one `.site-footer`;
     - exactly one `404` card;
     - no nested `main` landmarks.
   - Quick console check:
     ```js
     document.querySelectorAll('.site-header').length
     document.querySelectorAll('.site-footer').length
     document.querySelectorAll('main').length
     ```
     Expected: `1`, `1`, `1` for public 404.

## Files likely to change

- `frontend/src/app/(public)/not-found.tsx` — new
- `frontend/src/app/not-found.tsx` — simplify, remove duplicate chrome wrapper
- Optional: `frontend/src/components/public-pages.test.tsx` — regression assertion

## Interaction with Pengantar Ketua plan

This can be executed before or alongside `/halaman/pengantar-ketua` work.

Order recommended:

1. Fix 404 double chrome first. Small, isolated, prevents visual confusion while testing missing pages.
2. Implement `pengantar-ketua` page.
3. Verify `/halaman/pengantar-ketua` loads normally.
4. Verify `/halaman/__missing__` shows one header/footer only.

## Risks / notes

- If non-public root 404 currently relied on fetching public chrome, simplifying root `not-found.tsx` removes chrome for unmatched non-public routes. That is acceptable because CMS/dashboard routes should have their own layout/fallback, and root fallback should not duplicate public chrome.
- Avoid adding `PublicChrome` to `NotFoundScreen`; screen component must remain chrome-free and reusable.
- Avoid fetching homepage/navigation in 404 itself; public layout already does that.

## Decision

Recommended default: execute exactly this fix. No extra UI redesign needed.
