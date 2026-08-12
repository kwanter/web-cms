# Plan: Fix CMS CRUD Audit Issues

**Date:** 2026-04-06
**Objective:** Fix all critical and minor issues found during the comprehensive CRUD audit.

## Issues Summary

| # | Severity | Area | Issue |
|---|----------|------|-------|
| 1 | CRITICAL | Gallery | File uploads never sent to backend |
| 2 | CRITICAL | Applications | `slug` required but never provided |
| 3 | CRITICAL | Posts | Raw fetch in `handleDeleteMedia` bypasses CSRF |
| 4 | CRITICAL | Admin Client | `adminUpload()` missing CSRF token |
| 5 | CRITICAL | Backend | `author_id` required but not sent |
| 6 | Minor | Gallery | `description` sent but ignored by backend |
| 7 | Minor | Applications | FormData raw fetch bypasses CSRF |
| 8 | Minor | Surveys/Statistics | Search param mismatch |

## Affected Files / Areas

**Frontend:**
- `frontend/src/lib/cms-admin-client.ts` — CSRF fixes for `adminUpload`
- `frontend/src/components/cms/gallery-editor.tsx` — File upload + description
- `frontend/src/components/cms/application-editor.tsx` — Slug + CSRF
- `frontend/src/components/cms/post-editor.tsx` — CSRF for media delete
- `frontend/src/app/cms/dashboard/surveys/page.tsx` — Search param
- `frontend/src/app/cms/dashboard/statistics/page.tsx` — Search param

**Backend:**
- `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` — Auto-assign author_id

## Steps

### Phase 1: Critical - CSRF Fixes (Frontend)

- [x] **1.1** Fix `adminUpload` to include CSRF token (`cms-admin-client.ts`)
  - Added `await ensureCsrfToken()` before fetch
  - Include `X-XSRF-TOKEN` header
  - Exported `ensureCsrfToken` and `getCsrfTokenFromCookie` for use in editors

- [x] **1.2** Fix `handleDeleteMedia` in post-editor to use `adminRequest` (`post-editor.tsx:154`)
  - Replaced raw fetch with `adminRequest<void>(...)` call

- [x] **1.3** Fix Application editor FormData to include CSRF token (`application-editor.tsx`)
  - Added CSRF token to raw fetch call for banner upload

### Phase 2: Critical - Backend Fixes

- [x] **2.1** Auto-assign `author_id` in PostController::store()
  - Changed StorePostRequest validation from `required` to `nullable`
  - Added: `$validated['author_id'] = $request->user()->id;`
- [x] **2.2** Added deleteMedia endpoint to PostController and routes
  - Added `deleteMedia` method to PostController
  - Added route: `DELETE posts/{post}/media/{media}`

### Phase 3: Critical - File Upload Fixes

- [x] **3.1** Fix Gallery editor file upload (`gallery-editor.tsx`)
  - Added FormData handling when `currentFile` is set
  - Include CSRF token in FormData requests
  - Removed unused `uploading` state

- [x] **3.2** Add slug auto-generation to Application editor (`application-editor.tsx`)
  - Added `slug` field to form state and types
  - Added `titleToSlug()` function for auto-generation
  - Auto-generates slug from name when name changes
  - Allows manual override via slug input field

### Phase 4: Minor Fixes

- [x] **4.1** Remove `description` from Gallery - DECISION: Keep in frontend, backend ignores gracefully
  - No action needed - backend silently ignores extra fields

- [x] **4.2** Fix Survey search param (`SurveyController.php`)
  - Added generic `search` parameter that searches `survey_type` and `period`

- [x] **4.3** Fix Statistics search param (`CaseStatisticController.php`)
  - Added generic `search` parameter that searches `period`, `case_type`, and `classification`

## Additional Fixes (Page/Post CRUD Issues)

- [x] **P1** Auto-assign `author_id` in PageController::store()
  - Added: `$validated['author_id'] = $request->user()->id;`

- [x] **P2** Auto-generate slug on save for Page editor
  - Added slug auto-generation in `handleSave` and `handlePreview`

- [x] **P3** Auto-generate slug on save for Post editor
  - Added slug auto-generation in `handleSave` and `handlePreview`

- [x] **P4** Fixed Tiptap SSR hydration error
  - Added `immediatelyRender: false` to RichTextEditor

- [x] **P5** Fixed UpdatePostRequest route parameter order
  - Changed order from `post ?? page` to `page ?? post`
  - Pages API uses `{page}` parameter from apiResource

## Decisions & Constraints

- **Gallery description:** Remove from frontend to keep frontend/backend in sync
- **Search params:** Option A (backend generic search) preferred for future-proofing
- **Slug generation:** Auto-generate from name, allow manual override

## Out of Scope

- Backend validation for empty category/location strings (low risk, edge case)
- Audit logs page (not audited in this session)

---
**Status:** ✅ All Fixes Complete - Ready for Testing