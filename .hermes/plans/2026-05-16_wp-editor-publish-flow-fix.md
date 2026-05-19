# WP Editor Publish Flow Fix Plan

## Scope
Post + Page WP editor publish behavior across:
- new post: `/cms/dashboard/posts/new-wp`
- edit post: `/cms/dashboard/posts/[id]/edit-wp`
- new page: `/cms/dashboard/pages/new-wp`
- edit page: `/cms/dashboard/pages/[id]/edit-wp`

Classic editors stay untouched.

## Initial evidence

Frontend publish/save flow:
- `use-wp-editor-document.ts` `save(nextStatus)` sends `{ ...document, status: nextStatus ?? document.status }` to `saveWpEditorDocument()`.
- `wp-editor-api.ts` maps payload with:
  - `status: doc.status`
  - `published_at: doc.status === "scheduled" ? doc.publishedAt : null`
- Topbar always shows `Publish`, even after already published.
- New-doc save redirects to `/edit-wp` after create.

Backend flow:
- `PostController::store/update` and `PageController::store/update` persist validated request directly.
- Store/update requests accept `status` and `published_at` but do not normalize published timestamps.
- `Post::scopePublished()` treats `status=published` with `published_at=null` as public, so null timestamp is not fatal, but UX/admin ordering/audit may be weird.

Likely root-cause cluster:
1. Publish action is just Save(status="published") with no first-published timestamp.
2. UI keeps showing Publish after published; should become Update / Unpublish-to-draft maybe.
3. Scheduled vs published semantics unclear: current mapper clears `published_at` for published.
4. No regression tests for admin API create/update publish semantics for post + page.

## Desired behavior contract

1. Publish new post/page:
   - creates row with `status=published`
   - sets `published_at` to now if no date supplied
   - redirects to corresponding `edit-wp`
   - editor state shows saved + published

2. Publish existing draft post/page:
   - updates `status=published`
   - sets `published_at` to now if current `published_at` is null
   - preserves existing `published_at` if already set

3. Update existing published post/page:
   - keeps `status=published`
   - does not reset/clear original `published_at`
   - button label should be `Update`, not `Publish`

4. Schedule post/page:
   - keeps `status=scheduled`
   - requires/selects `published_at` future timestamp eventually; current fix should not break existing scheduled flow

5. Draft save:
   - keeps `status=draft`
   - clears `published_at` unless user intentionally schedules later

## Implementation plan after approval

### Phase 1 — Reproduce + tests first

Backend tests in `backend/tests/Feature/WpEditorContentPersistenceTest.php` or new `WpEditorPublishFlowTest.php`:
- admin can create published post via API; assert status published + `published_at` not null
- admin can create published page via API; assert status published + `published_at` not null
- admin can update draft post to published; assert status published + `published_at` not null
- admin can update draft page to published; assert status published + `published_at` not null
- admin update published post/page without `published_at` preserves existing `published_at`

Run targeted tests and confirm RED where expected.

### Phase 2 — Backend normalization

Add one shared normalization point, preferred options:
- small private helper in controllers, or
- FormRequest `passedValidation()` / DTO-ish helper, or
- model mutator/observer if already pattern exists

Preferred minimal helper:
- if `status === published` and `published_at` missing/null:
  - on create: `published_at = now()`
  - on update: keep existing value if present, else `now()`
- if `status === draft`: `published_at = null`
- if `status === scheduled`: preserve validated `published_at`

Apply to both `PostController` and `PageController` store/update.

### Phase 3 — Frontend payload semantics

In `wp-editor-api.ts`:
- When mapping doc to payload:
  - `published_at` for scheduled = doc.publishedAt
  - `published_at` for published = doc.publishedAt ?? undefined (let backend set now)
  - `published_at` for draft = null
- Add small Vitest/unit test if existing test setup supports it; otherwise rely on backend + build/ESLint.

In `use-wp-editor-document.ts`:
- After save, always use returned saved doc.
- For new doc redirect, ensure current screen state has saved `status/publishedAt` before route replace.

### Phase 4 — Topbar UX

In `wp-editor-topbar.tsx`:
- If `document.status === "published"`: primary button label `Update`, calls `onSave("published")`.
- If not published: primary button label `Publish`, calls `onSave("published")`.
- Secondary button: `Save draft` or `Save` depending status.
- Disable primary + secondary while saving/loading.
- Keep preview separate.

### Phase 5 — Manual route matrix

Use browser/Chrome DevTools if auth session available:
- post new draft save
- post new publish
- post edit draft→publish
- post edit published update
- page new publish
- page edit draft→publish

If auth blocked, verify API via backend tests + frontend build.

## Verification commands

Backend:
```bash
cd /Users/macbook/Developer/php/web-cms/backend
php artisan test --filter=WpEditorPublishFlowTest
php artisan test --filter=WpEditorContentPersistenceTest
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Admin/PostController.php app/Http/Controllers/Api/V1/Admin/PageController.php tests/Feature/WpEditorPublishFlowTest.php
```

Frontend:
```bash
cd /Users/macbook/Developer/php/web-cms/frontend
pbun exec eslint 'src/components/cms/wp-editor/**/*.{ts,tsx}'
pbun build
```

Repo:
```bash
cd /Users/macbook/Developer/php/web-cms
git diff --check
git status --short
```

## Non-goals
- No classic editor changes.
- No public route redesign.
- No full scheduling UI redesign unless needed for publish fix.
- No DB migration unless tests prove schema issue.
