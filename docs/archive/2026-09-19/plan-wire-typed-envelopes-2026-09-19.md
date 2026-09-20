# Wire Typed Envelopes (P3 follow-up) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Finish the P3 story the conformance plan could not: make the two bare-array public endpoints (`/public/applications`, `/public/case-statistics`) return typed `{data: [...]}` envelopes so Scramble can introspect them, and type the admin media-stats endpoint via a resource — then assert all three in `api-conformance.ts` against their real paths.

**Architecture:** Both public controllers carry an explicit upgrade note ("`->resolve()` returns the bare array … upgrade path: switch to `response()` and document the envelope change in Task 7 codegen"). This plan executes that upgrade atomically: backend returns `Resource::collection(...)` directly (Laravel wraps in `{data: [...]}`), the wire-shape snapshot tests move one level down, the frontend `cms-client` unwraps `.data`, the spec is regenerated, and the conformance file asserts the typed paths. The admin stats endpoint gets a `MediaFileStatsResource` (wire-preserving: single-resource JSON is byte-identical to today's array object).

**Tech Stack:** Laravel 12 + Scramble (spec export), openapi-typescript (frontend codegen), Next.js client, Vitest, PHPUnit.

**Sources:** Audit 2026-09-19 P3 deep-dive (`unknown[]` endpoints, minimal conformance set, blocked-now list); plan-wire-conformance known-gaps note (archived on the parent branch).

## Global Constraints

- **Atomic wire change:** backend controllers + snapshot tests + regenerated spec + regenerated frontend schema + client unwrap land in ONE commit — the frontend and backend deploy together in this repo, but a split commit would leave one side broken.
- `api-schema.ts` is generated — never hand-edit; regenerate via `npm run sync:api-spec` (frontend) after exporting the backend spec.
- Spec regen sequence (matches CI): `cd backend && DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan migrate --force && DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan scramble:export --path=storage/api-specs/openapi.json --no-interaction`.
- `php`/`composer` not on PATH: `export PATH="/opt/homebrew/bin:$PATH"`. No `optimize:clear`.
- Branch: `feature/wire-typed-envelopes-2026-09-19` **stacked on** `feature/wire-conformance-2026-09-19` (unmerged parent — integration order: parent merges first).
- Do NOT touch the surveys endpoint (`/public/surveys/latest` remains a documented gap: the hand type models `edu_*` columns the public shape collapses) or the `ApiSurvey` assertion.
- Conventional commits; stage specific files only; never touch `.opencode.json`.

## Pre-flight facts (verified 2026-09-19)

- `ApplicationController::__invoke` and `CaseStatisticController::__invoke`: `return response()->json(Public*Resource::collection($x)->resolve());` with the ponytail upgrade-note comments.
- Snapshot pins: `PublicWireShapeSnapshotTest::test_applications_shape` / `test_case_statistics_shape` assert `['*' => [...]]` (bare).
- Frontend fetchers: `cms-client.ts:170` `readCms<ApiApplication[]>("applications", …)`, `:194` `readCms<ApiCaseStatistic[]>("case-statistics", …)`. Mappers (`mapApplicationListItem`, `mapCaseStatItem`) take arrays — only the client unwraps.
- Conformance file (on parent branch): component-based `_Application` / `_CaseStatistic` asserts + `Get200<P>` helper — ready to switch to path-based.
- Admin stats: `MediaFileController::stats()` returns the service's stats array via `response()->json(...)`; the spec currently types it as a MediaFile object. Hand type `AdminMediaFileStats` exists.

## File Structure

- Modify: `backend/app/Http/Controllers/Api/V1/Public/{ApplicationController,CaseStatisticController}.php`
- Modify: `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`
- Modify: `backend/storage/api-specs/openapi.json` (regenerated)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/MediaFileController.php` + create `backend/app/Http/Resources/Api/V1/Admin/MediaFileStatsResource.php`
- Modify: `frontend/src/lib/cms-client.ts`
- Modify: `frontend/src/lib/generated/api-schema.ts` (regenerated) + `api-conformance.ts`
- (Any other test asserting the bare shape — grep step.)

---

### Task 0: Stacked branch + baseline

- [ ] **Step 1:**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout feature/wire-conformance-2026-09-19
git checkout -b feature/wire-typed-envelopes-2026-09-19
cd backend && /opt/homebrew/bin/php artisan test --filter=PublicWireShapeSnapshotTest
cd ../frontend && npm run typecheck && npm run test -- cms-client
```

Expected: green baseline.

---

### Task 1: `{data}` envelopes for the two public endpoints

**Files:** two controllers, snapshot test, regenerated spec + frontend schema, `cms-client.ts`, `api-conformance.ts`

- [ ] **Step 1: Grep for every bare-shape assertion**

```bash
cd backend && grep -rn "public/applications\|public/case-statistics" tests/ | grep -v PublicWireShapeSnapshotTest
cd ../frontend && grep -rn "applications\|case-statistics" src/lib/*.test.ts src/lib/cms-mappers/*.test.ts 2>/dev/null | head
```

Update any additional hit in the same commit.

- [ ] **Step 2: Backend controllers**

`ApplicationController::__invoke` → return type `AnonymousResourceCollection`, body ends:

```php
        // Typed envelope: {data: [...]} — Scramble can introspect the
        // collection, closing the unknown[] spec gap (audit P3 follow-up).
        return PublicApplicationResource::collection($applications);
```

Same pattern for `CaseStatisticController::__invoke` with `PublicCaseStatisticResource::collection($statistics)`. Remove the superseded ponytail comments and now-unused imports (`JsonResponse`).

- [ ] **Step 3: Snapshot tests**

Both shapes move one level down:

```php
        $response->assertJsonStructure([
            'data' => [
                '*' => [ /* existing field list unchanged */ ],
            ],
        ]);
```

- [ ] **Step 4: Regenerate the spec**

```bash
cd backend
export PATH="/opt/homebrew/bin:$PATH"
DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan migrate --force
DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan scramble:export --path=storage/api-specs/openapi.json --no-interaction
git diff --stat storage/api-specs/openapi.json
```

- [ ] **Step 5: Backend tests green**

`cd backend && /opt/homebrew/bin/php artisan test --filter=PublicWireShapeSnapshotTest && /opt/homebrew/bin/php artisan test --filter=PublicApi`

- [ ] **Step 6: Frontend — regenerate schema + unwrap**

```bash
cd frontend
npm run sync:api-spec        # regenerates src/lib/generated/api-schema.ts
```

In `cms-client.ts`, change the two fetchers to unwrap the envelope, e.g.:

```ts
    const response = await readCms<{ data: ApiApplication[] }>("applications", {
      // `v` versions the shared-cache key past the bare-array wire shape
      // (s-maxage=300): a pre-deploy cached array must never be unwrapped
      // as {data}.
      query: { location, v: 2 },
    });

    // Validation-CI fixture mode yields a null payload (no backend); a
    // response whose envelope lacks `data` is wire drift and must fail
    // downstream, not masquerade as an empty list.
    return response === null ? [] : response.data;
```

(keep the existing query-param plumbing verbatim; same for `case-statistics` — its `readCms` result is `T | null`, so a bare `(...).data` access fails strict null checking and `?.data ?? []` would silently mask envelope drift as an empty list). Adjust the function's declared return type only if it is inferred from the fetch.

- [ ] **Step 7: Conformance — path-based asserts replace component asserts**

In `api-conformance.ts`, replace the `_Application` / `_CaseStatistic` component assertions with:

```ts
type _Application = AssertAssignable<ItemOf<Get200<"/public/applications">["data"]>, ApiApplication>;
type _CaseStatistic = AssertAssignable<ItemOf<Get200<"/public/case-statistics">["data"]>, ApiCaseStatistic>;
```

(keep them in the proof tuple; the `Schema<…>` asserts for the other five types stay).

- [ ] **Step 8: Full verification**

```bash
cd frontend && npm run typecheck && npm run test
cd ../backend && /opt/homebrew/bin/php artisan test --filter=Public
```

- [ ] **Step 9: Atomic commit**

```bash
cd /Users/macbook/Developer/php/web-cms
git add backend/app/Http/Controllers/Api/V1/Public/ApplicationController.php \
        backend/app/Http/Controllers/Api/V1/Public/CaseStatisticController.php \
        backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php \
        backend/storage/api-specs/openapi.json \
        frontend/openapi.json \
        frontend/src/lib/generated/api-schema.ts frontend/src/lib/cms-client.ts \
        frontend/src/lib/generated/api-conformance.ts
# plus any file from Step 1. frontend/openapi.json is a codegen input: it is
# rewritten by `npm run sync:api-spec` and MUST be staged together with the
# generated schema, or future code generation drifts from the committed spec.
git commit -m "feat(api): typed {data} envelopes for public applications + case-statistics"
```

---

### Task 2: Typed admin media-stats endpoint

**Files:** `MediaFileController::stats`, new `MediaFileStatsResource`, regenerated spec/schema, `api-conformance.ts`

- [ ] **Step 1: Read the current shapes** — `MediaFileController::stats()` and `MediaFileService::stats()` (keys: total, total_size, images, videos, pdfs, documents, trash_count, expiring_soon).
- [ ] **Step 2: Create `MediaFileStatsResource`**

`backend/app/Http/Resources/Api/V1/Admin/MediaFileStatsResource.php` — a plain `JsonResource` whose `toArray()` returns the eight stats keys with explicit types (so Scramble generates a concrete schema), e.g.:

```php
/**
 * @property array{total:int,total_size:int|null,images:int,videos:int,pdfs:int,documents:int,trash_count:int,expiring_soon:int} $resource
 */
final class MediaFileStatsResource extends JsonResource
{
    /**
     * This endpoint has always returned the bare stats object (no `data`
     * envelope); the admin SPA consumes it directly. Keep the wire unchanged
     * while letting Scramble derive a typed schema from this resource.
     *
     * @var string|null
     */
    public static $wrap = null;

    public function toArray(Request $request): array
    {
        return [
            'total' => (int) ($this->resource['total'] ?? 0),
            'total_size' => $this->resource['total_size'] !== null ? (int) $this->resource['total_size'] : null,
            'images' => (int) ($this->resource['images'] ?? 0),
            'videos' => (int) ($this->resource['videos'] ?? 0),
            'pdfs' => (int) ($this->resource['pdfs'] ?? 0),
            'documents' => (int) ($this->resource['documents'] ?? 0),
            'trash_count' => (int) ($this->resource['trash_count'] ?? 0),
            'expiring_soon' => (int) ($this->resource['expiring_soon'] ?? 0),
        ];
    }
}
```

- [ ] **Step 3: Controller** — `MediaFileController::stats()` returns `MediaFileStatsResource::make($this->service->stats());` (wire-preserving: `public static $wrap = null;` from Step 2 keeps the bare-object JSON, since Laravel would otherwise wrap the outermost resource in a `data` key).
- [ ] **Step 4: Regenerate spec + frontend schema** (same commands as Task 1 Steps 4/6). Confirm the new component name (expected `MediaFileStatsResource`).
- [ ] **Step 5: Conformance** — add to `api-conformance.ts`:

```ts
import type { AdminMediaFileStats } from "@/lib/cms-admin-types";
type _MediaFileStats = AssertAssignable<Schema<"MediaFileStatsResource">, AdminMediaFileStats>;
```

(add to the proof tuple; if the generated component name differs, use the actual name and note it).

- [ ] **Step 6: Verify** — backend `--filter=MediaFile` green; a stats-shape assertion if one exists (else add one asserting the eight keys); frontend `npm run typecheck && npm run test`.
- [ ] **Step 7: Commit** — `feat(api): type the admin media-stats endpoint via a resource`.

---

### Task 3: Full gates + archive

- [ ] **Step 1:** `cd backend && export PATH="/opt/homebrew/bin:$PATH" && composer test` (expect master-baseline + prior-branch deltas — record actual) + `/opt/homebrew/bin/php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress` → `[OK]`.
- [ ] **Step 2:** `cd frontend && npm run typecheck && npm run test && npm run lint` → all green.
- [ ] **Step 3: Regenerate check:** `cd backend && git diff --exit-code -- storage/api-specs/openapi.json && cd ../frontend && git diff --exit-code -- openapi.json src/lib/generated/api-schema.ts` (all three committed — `openapi.json` is the codegen input regenerated by `npm run sync:api-spec`; nothing may drift).
- [ ] **Step 4:** Archive: `ops/scripts/archive-plan.sh plan-wire-typed-envelopes-2026-09-19.md` + commit `docs: archive completed typed-envelopes plan`.

## Out of scope

- `/public/surveys/latest` envelope/typing (the `ApiSurvey` hand type's `edu_*` denormalization remains the blocker — documented gap stays).
- Homepage/payload shapes and pagination envelopes (already typed).
- P2 follow-up work (separate plan/branch).

## Self-review

- **Coverage:** both `unknown[]` public endpoints fixed atomically (backend shape + snapshots + spec + frontend unwrap + path-based conformance); admin stats typed via resource with hand type asserted; surveys gap explicitly kept. Gates/archive in T3.
- **Placeholders:** none — exact snippets; the two empirical steps (grep extras in T1, schema component name in T2) include their decision rules and reporting requirements.
- **Type consistency:** `ItemOf<Get200<"/public/applications">["data"]>` matches the new `{data:[...]}` wire; `readCms<{data: T[]}>` unwrap matches the client's generic; `Schema<"MediaFileStatsResource">` matches the resource-class-derived component name.
