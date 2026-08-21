# Architecture Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute the high-confidence findings from the 2026-08-15 architecture review (report: `/tmp/architecture-review-20260815.html`) — delete the duplicated pagination envelope, flatten the media façade, merge Post/Page controllers, extract the integration-run seam, dedup the admin transport internals, wire the dormant OpenAPI codegen gate — with **zero wire-shape change** on the API.

**Architecture:** Four independently shippable phases ordered by risk (mechanical deletion → structural merge → new seam → CI gating). Every backend phase is verified by the existing contract suites (`backend/tests/Feature/Api/V1/Contract/`), which pin the wire shapes; if a contract test fails, the refactor changed the wire and must be fixed, not the test. Decision-gated findings (batch-auth semantics, response-level cache, FormRequest unification) are explicitly deferred — see "Deferred".

**Tech Stack:** Laravel 12 / PHP 8.3, PHPUnit 11, Pint; Next.js 16 / TypeScript 5, Vitest 3, Bun.

**Out of scope (do not touch):** `packages/updater/` (sealed, ADR-001), WordPress importer, `LegacyInterop`, any public API wire shape.

---

## Verification commands (used throughout)

| What | Command |
|---|---|
| Backend full suite | `cd backend && composer test` (runs preflight + tests; **deletes `bootstrap/cache/*.php` — do not run while a dev server is mid-request**) |
| One backend class | `cd backend && php -d memory_limit=1G vendor/bin/phpunit --filter PostCrudTest` |
| Contract suites | `cd backend && php -d memory_limit=1G vendor/bin/phpunit --filter ContractTest` |
| Style | `cd backend && ./vendor/bin/pint` |
| Frontend tests | `cd frontend && bun run test` (all) or `bun run test -- src/lib/cms-admin/core.test.ts` |
| Frontend types | `cd frontend && bun run typecheck` |
| Frontend lint | `cd frontend && bun run lint` |

**Env caveat (from audit-2026-08-09):** if the full suite shows 1 error + 2 failures around `PUBLIC_DISK_ROOT`, that is the prod-clone `.env` (AUD-05), not a regression — re-run with `PUBLIC_DISK_ROOT=/tmp/qa-storage`. Targeted `--filter` runs are unaffected.

---

## Phase 0 — Baseline

### Task 0: Prove the tree is green before touching anything

**Files:** none (verification only).

- [ ] **Step 0.1:** Run contract suites. `cd backend && php -d memory_limit=1G vendor/bin/phpunit --filter ContractTest`. Expected: PASS (0 failures).
- [ ] **Step 0.2:** Run CRUD suites this plan touches: `--filter 'PostCrudTest|PageCrudTest|PostPolicyAuthorizationTest|MediaFile|Upload|AuditLogCrudTest|SurveyCrudTest'`. Expected: PASS. Record the counts (tests/assertions) — every phase must end at the same counts or better.
- [ ] **Step 0.3:** `cd frontend && bun run test && bun run typecheck`. Expected: PASS, 0 type errors.

---

## Phase 1 — Backend mechanical (pure deletion/flatten, no new modules)

### Task 1: Delete `BuildsPaginationEnvelope` — 7 call sites + trait (finding 2)

**Why:** Laravel's `PaginatedResourceResponse` emits the identical `{data, links:{first,last,prev,next}, meta:{current_page,from,last_page,links,path,per_page,to,total}}` envelope; four other controllers already use it. Contract tests pin the wire.

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/PostController.php` (index, ~line 31–70)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/PageController.php` (index)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/UserController.php:34–37`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/SurveyController.php:41–44`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/CaseStatisticController.php:49–52`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/AuditLogController.php:57–60`
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/AdminSippScheduleController.php:123–127`
- Delete: `backend/app/Http/Controllers/Concerns/BuildsPaginationEnvelope.php`

- [ ] **Step 1.1 — the 6 simple sites.** Each has this exact shape (verified):

```php
// BEFORE (e.g. AdminSippScheduleController::index)
return response()->json([
    'data' => SippScheduleResource::collection($schedules->items()),
    ...$this->buildPaginationEnvelope($schedules),
]);
```

```php
// AFTER
return SippScheduleResource::collection($schedules)->response();
```

Apply per file with its own Resource class: User→`UserResource::collection($users)`, Survey→`SurveyResource::collection($paginated)`, CaseStatistic→`CaseStatisticResource::collection($paginated)`, AuditLog→`AuditLogResource::collection($paginated)`, PageController→`PostResource::collection($pages)`. Also delete the `use BuildsPaginationEnvelope;` line and its import from each file.

- [ ] **Step 1.2 — PostController::index** (the one with status counts; counts merge into `meta` via `additional`, `array_merge_recursive` in `ResourceResponse::toResponse` handles it):

```php
// AFTER (replaces the whole response block: $envelope = ... through return)
return PostResource::collection($posts)
    ->additional(['meta' => ['counts' => [
        'published' => (int) ($counts['published'] ?? 0),
        'draft' => (int) ($counts['draft'] ?? 0),
        'scheduled' => (int) ($counts['scheduled'] ?? 0),
    ]]])
    ->response();
```

- [ ] **Step 1.3:** Delete `backend/app/Http/Controllers/Concerns/BuildsPaginationEnvelope.php`.
- [ ] **Step 1.4:** `cd backend && php -d memory_limit=1G vendor/bin/phpunit --filter 'ContractTest|PostCrudTest|PageCrudTest|AuditLogCrudTest|SurveyCrudTest|User|CaseStatistic|Sipp'`. Expected: PASS. **If any contract assertion on links/meta fails, the replacement shape differs — fix the code, never the contract test.**
- [ ] **Step 1.5:** `./vendor/bin/pint`. Expected: no style issues.
- [ ] **Step 1.6:** `git add -A backend/app && git commit -m "refactor(api): drop BuildsPaginationEnvelope — framework Resource::response emits the pinned envelope"`

### Task 2: Flatten the `MediaFileService` façade (finding 7)

**Why:** `store/replace/trash/restore` are one-line delegations to Actions that have no other callers — double interface, zero protected behavior (all media suites run through controllers unchanged).

**Files:**
- Modify: `backend/app/Services/Media/MediaFileService.php` (delete 4 methods + 3 constructor action deps)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php` (constructor + 4 call sites: :55 store, :123 trash, :130 restore, :217 replace)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/UploadController.php` (constructor + 2 call sites: :38, :66)

- [ ] **Step 2.1:** `MediaFileController` — replace constructor and call sites:

```php
// constructor
public function __construct(
    private readonly MediaFileService $service,
    private readonly MediaUsageResolver $usageResolver,
    private readonly Actions\MediaUploadAction $uploadAction,
    private readonly Actions\MediaReplaceAction $replaceAction,
    private readonly Actions\MediaTrashAction $trashAction,
) {}

// :55  $this->service->store(  → $this->uploadAction->execute(
// :123 $this->service->trash(  → $this->trashAction->trash(
// :130 $this->service->restore(→ $this->trashAction->restore(
// :217 $this->service->replace(→ $this->replaceAction->execute(
```

Add `use App\Services\Media\Actions\{MediaReplaceAction, MediaTrashAction, MediaUploadAction};` (follow existing import style).

- [ ] **Step 2.2:** `UploadController` — same: constructor takes `MediaUploadAction $uploadAction` instead of `MediaFileService`; both `$this->mediaFileService->store(` → `$this->uploadAction->execute(`. Remove the now-unused `MediaFileService` import.
- [ ] **Step 2.3:** `MediaFileService` — delete `store()`, `replace()`, `trash()`, `restore()` and the three `Actions\*` constructor parameters. Keep `applyFilters/rename/destroy/emptyTrash/bulk*/usage/stats` (real depth).
- [ ] **Step 2.4:** `cd backend && php -d memory_limit=1G vendor/bin/phpunit --filter 'MediaFile|Upload|Gallery'`. Expected: PASS, same counts as Phase 0.
- [ ] **Step 2.5:** `./vendor/bin/pint && git add -A backend/app && git commit -m "refactor(media): controllers use upload/replace/trash actions directly — drop the pass-through layer"`

---

## Phase 2 — Backend structural

### Task 3: Merge PageController into PostController behind a route-group `postType` (finding 1)

**Why:** Same module twice — shared Requests/Resource/traits; `preview()` byte-identical except two strings. Route-level tests (`PostCrudTest`, `PageCrudTest`, `PostPolicyAuthorizationTest`) hit URIs, not classes: they must stay green with **zero edits**.

**Files:**
- Create: `backend/app/Support/PreviewUrl.php`
- Modify: `backend/routes/api.php` (posts block :53–57, pages block :62–64)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/PostController.php`
- Delete: `backend/app/Http/Controllers/Api/V1/Admin/PageController.php`

- [ ] **Step 3.1 — routes.** Binding note: controller signatures use `Post $post`, so the pages URIs must keep the `{post}` wildcard (`->parameters(['pages' => 'post'])`); implicit binding matches wildcard name to method param name.

```php
Route::defaults(['postType' => 'post'])->group(function () {
    Route::apiResource('posts', PostController::class)->except(['destroy']);
    Route::delete('posts/{post}', [PostController::class, 'destroy']);
    Route::post('posts/{post}/restore', [PostController::class, 'restore'])
        ->middleware('admin.role:admin_staff'); // keep whatever middleware :55 has today — copy verbatim
    Route::get('posts/{post}/preview', [PostController::class, 'preview']);
});

Route::defaults(['postType' => 'page'])->parameters(['pages' => 'post'])->group(function () {
    Route::apiResource('pages', PostController::class)->except(['destroy']);
    Route::delete('pages/{post}', [PostController::class, 'destroy']);
    Route::get('pages/{post}/preview', [PostController::class, 'preview']);
});
```

(Use the fully-qualified `App\Http\Controllers\Api\V1\Admin\PostController::class` if the file doesn't import it.) Public routes at :192–207 are untouched.

- [ ] **Step 3.2 — PreviewUrl support class** (deletes the inlined signed-URL hack from both copies):

```php
<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\Post;
use Illuminate\Support\Facades\URL;

final class PreviewUrl
{
    /**
     * Frontend preview URL carrying the API signature params, valid 15 min.
     * $plural is 'posts' or 'pages'.
     */
    public static function for(Post $post, string $plural): string
    {
        $frontendBase = rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');

        $apiSignedUrl = URL::temporarySignedRoute(
            'api.v1.public.previews.'.$plural,
            now()->addMinutes(15)->timestamp,
            ['post' => $post->id],
        );

        parse_str(parse_url($apiSignedUrl, PHP_URL_QUERY) ?? '', $params);

        return $frontendBase.'/preview/'.$plural.'/'.$post->id
            .'?expires='.($params['expires'] ?? '')
            .'&signature='.($params['signature'] ?? '');
    }
}
```

- [ ] **Step 3.3 — merged controller.** Rewrite PostController (keep constructor, both traits — `NormalizesPublicationData` only now). Key shape:

```php
private function postType(Request $request): string
{
    return (string) $request->route('postType', 'post');
}

public function index(Request $request): JsonResponse
{
    $type = $this->postType($request);

    $posts = Post::query()
        ->where('post_type', $type)
        ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')->value()))
        // type_category filter is post-only (pages force it to null)
        ->when($type === 'post' && $request->filled('type_category'),
            fn ($q) => $q->where('type_category', $request->string('type_category')->value()))
        ->when($request->filled('search'),
            fn ($q) => $q->where('title', 'like', LikePattern::contains($request->string('search')->value())))
        ->when($request->filled('author_id'), fn ($q) => $q->where('author_id', $request->integer('author_id')))
        ->with($type === 'post' ? ['author', 'categories', 'tags'] : ['author'])
        ->latest('published_at')->latest('created_at')
        ->paginate(15);

    if ($type !== 'post') {
        return PostResource::collection($posts)->response();
    }

    $counts = Post::query()->where('post_type', 'post')->groupBy('status')
        ->pluck(DB::raw('COUNT(*)'), 'status');

    return PostResource::collection($posts)
        ->additional(['meta' => ['counts' => [
            'published' => (int) ($counts['published'] ?? 0),
            'draft' => (int) ($counts['draft'] ?? 0),
            'scheduled' => (int) ($counts['scheduled'] ?? 0),
        ]]])
        ->response();
}

public function store(StorePostRequest $request): JsonResponse
{
    $type = $this->postType($request);
    $validated = $request->validated();
    $validated['post_type'] = $type;
    if ($type === 'page') { $validated['type_category'] = null; }
    $validated['author_id'] = $request->user()->id;
    $validated = $this->normalizePublicationData($validated);

    $post = Post::query()->create($validated);

    if ($type === 'post' && (array_key_exists('categories', $validated) || array_key_exists('tags', $validated))) {
        $post->syncTaxonomy($validated['categories'] ?? [], $validated['tags'] ?? []);
    }

    return PostResource::make($post->load($type === 'post' ? ['author', 'categories', 'tags'] : ['author']))
        ->response()->setStatusCode(Response::HTTP_CREATED);
}
```

`show/update/destroy/restore`: identical to today's PostController bodies, with the guard `abort_unless($post->post_type === $this->postType($request), Response::HTTP_NOT_FOUND);` (preserves the cross-type 404). `update` keeps taxonomy sync + `type_category = null` for pages exactly as in the two originals. `preview`:

```php
public function preview(Request $request, Post $post): JsonResponse
{
    abort_unless($post->post_type === $this->postType($request), Response::HTTP_NOT_FOUND);

    $plural = $post->post_type === 'page' ? 'pages' : 'posts';

    return response()->json(['preview_url' => PreviewUrl::for($post, $plural)]);
}
```

- [ ] **Step 3.4:** Delete `PageController.php`. `grep -rn 'PageController' backend/app backend/routes backend/tests` — expected: only route-file hits already replaced in 3.1.
- [ ] **Step 3.5:** `php -d memory_limit=1G vendor/bin/phpunit --filter 'PostCrudTest|PageCrudTest|PostPolicyAuthorizationTest|ContractTest'`. Expected: PASS **with zero test-file edits** — this is the proof the merge is behavior-preserving.
- [ ] **Step 3.6:** `./vendor/bin/pint && git add -A backend && git commit -m "refactor(api): merge PageController into PostController behind route-group postType; extract PreviewUrl"`

### Task 4: Extract `IntegrationRunCoordinator` (finding 3) — staged, RSS first

**Why:** Run-record creation, the try/fail bookkeeping, and cache invalidation are duplicated across 3 sync services (5 `IntegrationRun::create` sites); the error contract is re-mapped in 2 controllers.

**Files:**
- Create: `backend/app/Services/Integrations/IntegrationRunCoordinator.php`
- Modify: `backend/app/Services/Integrations/RssSyncService.php` (this task)
- Modify later tasks: `YoutubeSyncService.php`, then `SippSyncService.php` + `AdminSippScheduleController`/`AdminRssController` error mapping

- [ ] **Step 4.1 — the coordinator** (minimal interface; partial-success status arrives with SIPP in Task 6, via `markPartial()` — add it then, not now):

```php
<?php

declare(strict_types=1);

namespace App\Services\Integrations;

use App\Models\IntegrationRun;
use App\Services\Cache\PublicCacheInvalidator;
use Closure;
use Throwable;

/**
 * Owns the integration-run lifecycle: create the running row, run the work,
 * record success/failure with finished_at, and invalidate the public cache.
 * Sync services supply only their sync logic.
 */
final class IntegrationRunCoordinator
{
    public function __construct(
        private readonly PublicCacheInvalidator $cache,
    ) {}

    /**
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T  the work's return value; rethrows after recording the failure
     */
    public function run(string $source, Closure $work): mixed
    {
        $run = IntegrationRun::query()->create([
            'source' => $source,
            'status' => 'running',
        ]);

        try {
            $result = $work();
            $run->update(['status' => 'success', 'finished_at' => now()]);
            $this->cache->invalidate();

            return $result;
        } catch (Throwable $e) {
            $run->update([
                'status' => 'failed',
                'error_message' => $e->getMessage(),
                'finished_at' => now(),
            ]);

            throw $e;
        }
    }
}
```

(Verify the actual `IntegrationRun` fillable columns first: `php artisan tinker --execute="print_r((new App\\Models\\IntegrationRun)->getFillable());"` — copy the exact keys the current services pass at `RssSyncService:23` etc. Adjust the two `create`/`update` arrays to match; do not invent columns.)

- [ ] **Step 4.2 — migrate RssSyncService.** Constructor-inject the coordinator; its `sync()` body becomes:

```php
$this->runCoordinator->run('rss', function () use ($feed): void {
    // existing fetch (SafeOutboundUrl + no-redirect), parse, and item
    // upsert logic, unchanged — minus the IntegrationRun::create line,
    // the success/failed update blocks, and the cache invalidation call
});
```

Keep the existing controller contract: `AdminRssController::sync` still receives the same exceptions/responses (the coordinator rethrows). Also delete RssSyncService's now-unused `PublicCacheInvalidator` dependency if nothing else in the class calls it.
- [ ] **Step 4.3:** `php -d memory_limit=1G vendor/bin/phpunit --filter 'Rss|IntegrationRun'`. Expected: PASS. Then full: `composer test`.
- [ ] **Step 4.4:** `./vendor/bin/pint && git add -A backend && git commit -m "refactor(integrations): IntegrationRunCoordinator owns run lifecycle; migrate RssSyncService"`

### Task 5: Migrate `YoutubeSyncService` to the coordinator

Same transformation as 4.2; also delete its duplicated `normalizeDate()` and import the one kept in `RssSyncService` (or hoist both into `App\Support\NormalizeDate::invoke()` if the class import is cleaner — pick one, delete the other copy).

- [ ] Tests: `--filter 'Youtube|IntegrationRun'` → PASS. `./vendor/bin/pint`. Commit: `refactor(integrations): migrate YoutubeSyncService to coordinator; dedupe normalizeDate`.

### Task 6: Migrate SIPP (staged, most delicate)

SIPP has three `IntegrationRun::create` sites (SippSyncService:75/190/347), a `PARTIAL` status, and duplicate status constants in `SippSyncCoordinator:16–22`. Steps:

- [ ] 6.1 Add `markPartial(string $message): void` to `IntegrationRunCoordinator` (updates the current run row to `status: 'partial'` with `finished_at`) — the coordinator's interface grows exactly once, driven by a real second adapter behavior.
- [ ] 6.2 Consolidate the status constants to ONE declaration (`SippSyncService:29–34` or `SippSyncCoordinator:16–22` — keep the one with more internal callers, make the other reference it).
- [ ] 6.3 Migrate the three create-sites to the coordinator; keep SIPP's own try/catch only where it converts partial results (not failures) into responses.
- [ ] 6.4 Replace the controller-side `Throwable → 500` duplication: `AdminSippScheduleController::sync` (:62–76) and `AdminRssController::sync` (:52–58) both hand-map — after migration both simply `catch (Throwable $e)` → `report($e)` → the same 500 JSON shape they emit today (copy the existing Indonesian message verbatim; wire shape unchanged).
- [ ] 6.5 `--filter 'Sipp|ContractTest'` → PASS; full `composer test`; pint; commit `refactor(integrations): migrate SIPP to coordinator; single status-constant declaration`.

---

## Phase 3 — Frontend mechanical

### Task 7: Dedup URL/CSRF internals in `cms-admin/core.ts` (finding 9)

**Files:**
- Modify: `frontend/src/lib/cms-admin/core.ts` (416)
- Test: `frontend/src/lib/cms-admin/core.test.ts` (422, existing)

- [ ] **Step 7.1:** Add module-private helpers after `getCsrfTokenFromCookie`:

```ts
function buildAdminUrl(
  path: string,
  searchParams?: Record<string, string | number | undefined>,
): URL {
  const baseUrl = ADMIN_API_BASE.endsWith("/")
    ? ADMIN_API_BASE
    : `${ADMIN_API_BASE}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);
  Object.entries(searchParams ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });
  return url;
}

async function csrfHeadersFor(method: string): Promise<Record<string, string>> {
  if (method === "GET" || method === "HEAD") return {};
  await ensureCsrfToken();
  const token = getCsrfTokenFromCookie();
  return token ? { "X-XSRF-TOKEN": token } : {};
}
```

- [ ] **Step 7.2:** In `adminRequest`, `adminBlobRequest`, `adminFormRequest`: replace the three inline baseUrl/URL/searchParams blocks with `const url = buildAdminUrl(path, options?.searchParams);` and the three CSRF blocks with `const csrfHeaders = await csrfHeadersFor(method);` (`adminFormRequest` always POSTs → `csrfHeadersFor("POST")`). External interface unchanged — these are internal seams.
- [ ] **Step 7.3:** `cd frontend && bun run test -- src/lib/cms-admin/core.test.ts` → PASS (the 422-LOC suite pins the one URL/CSRF path). `bun run typecheck` → 0 errors.
- [ ] **Step 7.4:** Commit: `refactor(admin-client): single buildAdminUrl/csrfHeadersFor across the three request modes`.

### Task 8: `media.ts` uses the `searchParams` option (finding 9b)

- [ ] Replace `listMediaFiles`/`getTrashedMediaFiles` hand-built `?${query}` paths with `adminRequest(path, { searchParams })` (option exists and skips empty/undefined values — same wire).
- [ ] `bun run test -- src/lib/cms-admin/core.test.ts && bun run typecheck` → PASS. Commit: `refactor(admin-client): media list reads go through searchParams option`.

### Task 9: Delete the dead `refresh` alias (finding 10, partial)

**Files:** `frontend/src/hooks/use-admin-resource.ts`, consumers (none — verified: `grep -rn '\.refresh(' frontend/src/app frontend/src/components` finds no callers).

- [ ] Remove `refresh` from the return object + interface + the `@deprecated` docblock line. `bun run test && bun run typecheck` → PASS. Commit: `chore(hooks): drop dead refresh alias from useAdminResource`.

### Task 10: `rss-sidebar-widget` mapper leak (finding 5-small)

**Files:**
- Create: `frontend/src/lib/cms-mappers/rss.ts`
- Create: `frontend/src/lib/cms-mappers/rss.test.ts`
- Modify: `frontend/src/components/rss-sidebar-widget.tsx` (174)

- [ ] **Step 10.1:** New mapper (imports `ApiRssFeedResponse` from `@/lib/cms-types`, reuses `formatDate` from `./shared`):

```ts
export interface RssSidebarItem {
  title: string;
  url: string;
  sourceLabel: string;
  sourceColor: string;
  formattedDate: string;
}

export function mapRssSidebarItems(response: ApiRssFeedResponse): RssSidebarItem[] {
  // move SOURCE_LABELS / SOURCE_COLORS / the per-item mapping from the
  // widget verbatim — the widget keeps only rendering
}
```

- [ ] **Step 10.2:** Vitest test pins source-label fallback + date formatting for one synthetic feed item.
- [ ] **Step 10.3:** Widget renders `RssSidebarItem[]` — no wire types, no `formatDate`. `bun run test && bun run typecheck && bun run lint` → PASS.
- [ ] Commit: `refactor(public): rss sidebar widget renders mapped items; mapping lives in cms-mappers`.

---

## Phase 4 — Wire the dormant codegen seam (finding 8, the cheap 80%)

**Why:** `api-types-generated.ts` (6,566 LOC, 87 paths) has zero importers and no CI reference. The spec is committed at `backend/storage/api-specs/openapi.json` and already drift-gated in backend CI; the frontend script reads it from disk — no live backend needed.

**Files:**
- Modify: `.github/workflows/frontend.yml` (after the install step, before lint)

- [ ] **Step 11.1:** Add:

```yaml
      - name: OpenAPI types drift gate
        run: |
          bun run gen:api-types
          git diff --exit-code -- src/lib/api-types-generated.ts
```

- [ ] **Step 11.2:** Verify locally first: `cd frontend && bun run gen:api-types && git diff --stat -- src/lib/api-types-generated.ts` → empty (spec and file are in sync at HEAD). If not empty, commit the regenerated file separately BEFORE adding the CI step.
- [ ] **Step 11.3:** Commit: `ci(frontend): gate generated api types against the committed spec`.
- [ ] Explicitly NOT in this task: migrating `cms-types.ts`/`cms-admin-types.ts` to re-export from `components["schemas"]`. That is a separate plan once the gate has run green for a release cycle.

---

## Deferred — decision needed before code (do not implement from this plan)

| Finding | Blocking decision | Proposed direction once decided |
|---|---|---|
| 4 — batch auth semantics ×3 in `MediaFileController` | Product: is reject-any vs skip-unauthorized intentional per endpoint? The comments claim yes; only the owner can confirm. | If intentional: `MediaFileBatch::fromIds($ids, $ability)` with named policy enum — semantics leave comments and become assertable. If accidental: unify on reject-any. |
| 5 — response-level public cache middleware | Worth it only if the 3 uncached controllers (`Application`/`CaseStatistic`/`Survey`) actually see traffic that hurts; they sit behind CDN `s-maxage=300`. | Middleware owns key = version + path + canonical query; delete per-controller `cachePublicly`; `PublicCacheInvalidator` keeps only `invalidate()`. |
| 6 — FormRequest unification | Scope call: 4 controllers × ~10 endpoints of mechanical moves; no behavior change, pure consistency. | One FormRequest per endpoint; `CaseStatistic` store/update share one class; delete `MediaFileFormRequestWiringTest` (its reason for existing disappears). |
| 10 — full hook fold | Only if the two hooks drift again after Task 9. | Shared internal fetch-state primitive; both hooks keep their small interfaces. |

---

## Self-review

1. **Coverage:** Findings 1, 2, 3, 7, 8, 9, 10(partial), 5(small) have tasks; 4, 5(cache), 6, 10(full), 8(full migration) are in Deferred with the decision each needs — matches the review's recommendation strength.
2. **Placeholders:** Task 4.1 flags the one genuinely unverified input (`IntegrationRun` fillable columns) with the exact command to resolve it rather than an invented shape. Task 6 stages SIPP explicitly. No other TBDs.
3. **Type consistency:** `postType` route default ↔ `postType()` helper ↔ `{post}` wildcard ↔ `->parameters(['pages' => 'post'])` all align; `buildAdminUrl`/`csrfHeadersFor` signatures match all three call sites; coordinator method names (`run`, later `markPartial`) stable across tasks 4–6.
4. **Wire-shape invariant:** Phases 1–2 end every task with the contract suites; the plan's contract is that no test file in `backend/tests/Feature/Api/V1/Contract/` is edited during Phases 1–3.
