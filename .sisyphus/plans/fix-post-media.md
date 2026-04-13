# Fix: Post Editor Media Not Visible

## TL;DR

> **Quick Summary**: Fix two backend controllers to return API resources directly (instead of wrapping in `response()->json()`), so Laravel auto-wraps responses in `{ data: ... }` matching the already-updated frontend's expected shape.
>
> **Deliverables**:
> - `PostController::show()` returns `PostResource` directly
> - `PageController::show()` returns `PostResource` directly
> - Post editor shows existing media in gallery when editing
> - Page editor loads data without errors
>
> **Estimated Effort**: Quick (2 small backend changes + verification)
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Task 1 + Task 2 (parallel) → Final Verification

---

## Context

### Original Request
User reported that already-uploaded media does not appear in the post editor's "Galeri Gambar" (Image Gallery) section when editing an existing post.

### Interview Summary
**Key Discussions**:
- Root cause: `PostController::show()` uses `response()->json(PostResource::make(...))` which produces flat JSON without a `data` wrapper
- Frontend was already updated to use `AdminResourceResponse<T>` wrapper + `.data` access, but backend wasn't updated to match
- `GalleryController::show()` returns resources directly and works correctly — it is the reference pattern

**Research Findings**:
- `PostController::show()` at line 88: `return response()->json(PostResource::make($post->load(['author', 'media'])))` — produces `{ id, title, media: [...] }` (NO `data` wrapper)
- `GalleryController::show()` at line 86: `return GalleryItemResource::make($gallery_item)` — Laravel auto-wraps to `{ data: { ... } }`
- Frontend `adminShow<AdminResourceResponse<AdminPost>>()` expects `{ data: { ... } }` shape
- `PageController::show()` has the same `response()->json()` issue but does NOT load `media` (pages don't have media)

### Metis Review
**Identified Gaps** (addressed):
- **Guardrail**: Do NOT change `adminShow<T>` in `cms-admin-client.ts`
- **Guardrail**: Do NOT change `AdminResourceResponse<T>` type definition
- **Guardrail**: Do NOT touch `PostResource.php` or `PostMediaResource.php`
- **Guardrail**: Do NOT add media handling to `PageController` or `page-editor.tsx` (pages don't have media)
- **Guardrail**: Do change return type hints from `JsonResponse` to the Resource class
- **Note**: `PageController::show()` loads only `author`, not `media` — this is correct, pages don't use media

---

## Work Objectives

### Core Objective
Make the backend API response shape match what the already-updated frontend expects, so that existing post media appears in the editor gallery.

### Concrete Deliverables
- `PostController::show()` returns `PostResource` directly with type hint `PostResource`
- `PageController::show()` returns `PostResource` directly with type hint `PostResource`

### Definition of Done
- [ ] `GET /api/v1/admin/posts/{id}` returns `{ "data": { "id": ..., "media": [...] } }`
- [ ] `GET /api/v1/admin/pages/{id}` returns `{ "data": { "id": ..., "title": ... } }`
- [ ] Post editor shows existing uploaded media in the gallery section
- [ ] Page editor loads existing page data without "Data berita tidak ditemukan" error

### Must Have
- Both `show()` methods return resources directly (matching `GalleryController::show()` pattern)
- Return type hints changed from `JsonResponse` to the correct Resource class
- All other controller methods remain untouched

### Must NOT Have (Guardrails)
- Do NOT modify `cms-admin-client.ts` or `cms-admin-types.ts`
- Do NOT modify `PostResource.php` or `PostMediaResource.php`
- Do NOT add `->load(['media'])` to `PageController::show()` (pages don't have media)
- Do NOT modify any frontend files (already updated)
- Do NOT change `update()`, `store()`, `destroy()`, or any other controller methods

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** - ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES (PHPUnit via `php artisan test`)
- **Automated tests**: None (2-line backend change, verified via curl)
- **Framework**: PHPUnit / Laravel test suite
- **Agent-Executed QA**: ALWAYS (mandatory for all tasks)

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **API/Backend**: Use Bash (curl) - Send requests, assert status + response fields

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately - backend fixes):
├── Task 1: Fix PostController::show() [quick]
└── Task 2: Fix PageController::show() [quick]

Wave FINAL (After ALL tasks — 2 parallel reviews):
├── Task F1: Plan compliance audit (oracle)
└── Task F2: Real manual QA with curl (unspecified-high)
-> Present results -> Get explicit user okay

Critical Path: Task 1 → F1/F2 → user okay
Parallel Speedup: Tasks 1+2 run in parallel
Max Concurrent: 2
```

### Dependency Matrix

| Task | Depends On | Blocks |
|------|-----------|--------|
| 1    | -         | F1, F2 |
| 2    | -         | F1, F2 |
| F1   | 1, 2      | user   |
| F2   | 1, 2      | user   |

### Agent Dispatch Summary

- **Wave 1**: **2** - T1 → `quick`, T2 → `quick`
- **FINAL**: **2** - F1 → `oracle`, F2 → `unspecified-high`

---

## TODOs

- [x] 1. Fix PostController::show() to return resource directly

  **What to do**:
  - In `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`, change the `show()` method (lines 84-91)
  - Change return type hint from `JsonResponse` to `PostResource`
  - Change the return statement from `response()->json(PostResource::make($post->load(['author', 'media'])))` to `return PostResource::make($post->load(['author', 'media']));`
  - Ensure `PostResource` import exists at top of file (it already does)

  **Must NOT do**:
  - Do NOT change any other method in the controller
  - Do NOT modify the `load(['author', 'media'])` eager loading
  - Do NOT add or remove any imports besides possibly the return type

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single-line change in one method, straightforward pattern match
  - **Skills**: [`php-coding-standards`]
    - `php-coding-standards`: Ensures PSR-12 compliance for the method signature change

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 2)
  - **Blocks**: F1, F2
  - **Blocked By**: None

  **References**:

  **Pattern References** (existing code to follow):
  - `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php:84-87` — The EXACT pattern to copy. Returns resource directly with resource return type. This is the gold standard.

  **API/Type References**:
  - `backend/app/Http/Resources/Api/V1/Admin/PostResource.php` — The resource class to use as return type. Already imported in PostController.

  **WHY Each Reference Matters**:
  - `GalleryController:84-87`: Shows the correct pattern — `public function show(Model $var): ResourceClass { return ResourceClass::make($var); }`. Copy this structure exactly, just substitute the model and resource class names.

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Post API returns data in correct wrapper shape
    Tool: Bash (curl)
    Preconditions: Backend server running, at least one post with media exists in database
    Steps:
      1. Run: curl -s http://localhost:8000/api/v1/admin/posts/1 -H "Accept: application/json" -H "Authorization: Bearer {token}" | python3 -m json.tool
      2. Assert response top-level key "data" exists
      3. Assert response["data"]["id"] is an integer
      4. Assert response["data"]["media"] is present (array, may be empty if no media)
    Expected Result: JSON with structure { "data": { "id": N, "title": "...", "media": [...] } }
    Failure Indicators: "data" key missing, or response is flat like { "id": N, "title": "..." }
    Evidence: .sisyphus/evidence/task-1-post-api-response.json

  Scenario: Post API returns 404 for non-existent post
    Tool: Bash (curl)
    Preconditions: Backend server running
    Steps:
      1. Run: curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/api/v1/admin/posts/999999 -H "Accept: application/json"
    Expected Result: HTTP 404
    Failure Indicators: HTTP 200 or HTTP 500
    Evidence: .sisyphus/evidence/task-1-post-404.txt
  ```

  **Commit**: YES
  - Message: `fix(admin-api): return PostResource directly in PostController::show()`
  - Files: `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`
  - Pre-commit: `cd backend && ./vendor/bin/pint --test`

---

- [x] 2. Fix PageController::show() to return resource directly

  **What to do**:
  - In `backend/app/Http/Controllers/Api/V1/Admin/PageController.php`, change the `show()` method (lines 75-82)
  - Change return type hint from `JsonResponse` to `PostResource` (PageController uses `PostResource`, not a separate PageResource)
  - Change the return statement from `response()->json(PostResource::make($page->load('author')))` to `return PostResource::make($page->load('author'));`
  - Ensure `PostResource` import exists at top of file (it already does)

  **Must NOT do**:
  - Do NOT change any other method in the controller
  - Do NOT add `->load(['media'])` — pages don't have media
  - Do NOT modify the `load('author')` eager loading

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single-line change in one method, identical pattern to Task 1
  - **Skills**: [`php-coding-standards`]
    - `php-coding-standards`: Ensures PSR-12 compliance for the method signature change

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 1)
  - **Blocks**: F1, F2
  - **Blocked By**: None

  **References**:

  **Pattern References** (existing code to follow):
  - `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php:84-87` — The EXACT pattern to copy. Returns resource directly with resource return type.

  **API/Type References**:
  - `backend/app/Http/Resources/Api/V1/Admin/PostResource.php` — The resource class used by PageController. Already imported.

  **WHY Each Reference Matters**:
  - `GalleryController:84-87`: Shows the correct return pattern. PageController uses `PostResource` (not a separate PageResource), so the return type should be `PostResource`.
  - `PageController.php:75-82`: Current broken code uses `response()->json()` — change to direct return like GalleryController.

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Page API returns data in correct wrapper shape
    Tool: Bash (curl)
    Preconditions: Backend server running, at least one page exists in database
    Steps:
      1. Run: curl -s http://localhost:8000/api/v1/admin/pages/1 -H "Accept: application/json" -H "Authorization: Bearer {token}" | python3 -m json.tool
      2. Assert response top-level key "data" exists
      3. Assert response["data"]["id"] is an integer
      4. Assert response["data"]["title"] is a string
    Expected Result: JSON with structure { "data": { "id": N, "title": "...", "author": {...} } }
    Failure Indicators: "data" key missing, or response is flat like { "id": N, "title": "..." }
    Evidence: .sisyphus/evidence/task-2-page-api-response.json

  Scenario: Page API returns 404 for non-existent page
    Tool: Bash (curl)
    Preconditions: Backend server running
    Steps:
      1. Run: curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/api/v1/admin/pages/999999 -H "Accept: application/json"
    Expected Result: HTTP 404
    Failure Indicators: HTTP 200 or HTTP 500
    Evidence: .sisyphus/evidence/task-2-page-404.txt
  ```

  **Commit**: YES (group with Task 1)
  - Message: `fix(admin-api): return PostResource directly in PageController::show()`
  - Files: `backend/app/Http/Controllers/Api/V1/Admin/PageController.php`
  - Pre-commit: `cd backend && ./vendor/bin/pint --test`

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 2 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [x] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, curl endpoint). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check that only the two `show()` methods were changed, no other methods touched. Verify return type hints changed correctly.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [x] F2. **Real Manual QA** — `unspecified-high`
  Start dev servers if not running. Use curl to test both endpoints. Verify: (1) Post API returns `{ data: { ..., media: [...] } }` with actual media items, (2) Page API returns `{ data: { ..., title: "..." } }`, (3) Both return 404 for non-existent IDs, (4) No PHP errors in `storage/logs/laravel.log`. Save all curl output to `.sisyphus/evidence/final-qa/`.
  Output: `Endpoints [2/2 pass] | Error Log [CLEAN/N issues] | VERDICT`

---

## Commit Strategy

| Commit | Message | Files | Pre-commit |
|--------|---------|-------|------------|
| 1 | `fix(admin-api): return PostResource directly in PostController::show()` | `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` | `cd backend && ./vendor/bin/pint --test` |
| 2 | `fix(admin-api): return PostResource directly in PageController::show()` | `backend/app/Http/Controllers/Api/V1/Admin/PageController.php` | `cd backend && ./vendor/bin/pint --test` |

---

## Success Criteria

### Verification Commands
```bash
# Post API should return { "data": { "id": ..., "media": [...] } }
curl -s http://localhost:8000/api/v1/admin/posts/1 | python3 -c "import sys,json; d=json.load(sys.stdin); assert 'data' in d; assert 'media' in d['data']; print('PASS')"

# Page API should return { "data": { "id": ..., "title": ... } }
curl -s http://localhost:8000/api/v1/admin/pages/1 | python3 -c "import sys,json; d=json.load(sys.stdin); assert 'data' in d; assert 'title' in d['data']; print('PASS')"

# Lint check
cd backend && ./vendor/bin/pint --test
```

### Final Checklist
- [ ] All "Must Have" present — both `show()` methods return resources directly
- [ ] All "Must NOT Have" absent — no changes to frontend, resources, or other methods
- [ ] Post editor shows existing media in gallery
- [ ] Page editor loads without "Data berita tidak ditemukan" error
