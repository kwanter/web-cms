# Round 11 — Spec Repair + Type Codegen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Repair the 6 broken OpenAPI schemas, pin them with a spec-shape test, then generate frontend API types from the spec (round-10 T2 strategy B), retiring hand-maintenance of cms-types.ts / cms-admin-types.ts.

**Architecture:** Root causes verified in-session: (1) CachesPublicResponses::cachePublicly() returns mixed, so Scramble cannot infer through the cache closure — 5 public endpoints (posts, post, page, gallery, jadwal-sidang) collapse to schema {}; (2) SearchController early-returns an empty-array literal so the spec says results: string[] maxItems 0 while the main path returns objects; (3) models lack @property/casts for id, so every resource infers id: string while the wire sends a number. Repair all three, pin with a new contract test, then run the codegen round-10 already specified.

**Tech Stack:** Laravel 12 / Scramble 0.13 / PHPUnit 11 · Next.js 16 / TypeScript 5 / openapi-typescript / Bun.

**Deliberately NOT planned (parked pending a decision or evidence):** Filament panel removal (product call: SPA-only admin?), authorization consolidation into policies (security model change, needs design pass), wp-editor scope trim (needs usage data), build-v1 credential tier removal (needs ADR).

---

## Guardrails

- Same as PR #48: never git add -A; stage exact paths. The tree carries unrelated unstaged .claude/*.original.md deletions and untracked backend/public== — keep them out of every commit.
- Backend commands from backend/; never php artisan serve / optimize:clear. composer test runs preflight (deletes bootstrap/cache/*.php) — expected.
- composer post-autoload-dump runs package:discover + filament:upgrade — expected.
- Frontend commands from frontend/; every package.json edit regenerates bun.lock in the same commit.
- **Contract tests are the wire truth.** If a contract test fails after a change here, the change is wrong — never edit the test to match a new shape.
- Wire-shape changes are FORBIDDEN in this plan: every repair is annotation/typing only. git diff for T3–T5 must show PHPDoc/signature-docblock changes only.

## File Structure

- Modify: backend/app/Http/Controllers/Concerns/CachesPublicResponses.php (T3)
- Modify: backend/app/Http/Controllers/Api/V1/Public/{PostController,PageController,GalleryController,JadwalSidangController}.php (T3), SearchController.php (T4)
- Modify: backend/app/Models/{Post,GalleryItem,SippSchedule}.php (T5)
- Create: backend/tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php (T2)
- Modify: backend/storage/api-specs/openapi.json (T6, regenerated)
- Modify: AGENTS.md (T1)
- Create: frontend/scripts/gen-api-types.mjs, frontend/src/lib/api-types-generated.ts; Modify frontend/package.json, frontend/src/lib/cms-types.ts, frontend/src/lib/cms-admin-types.ts, .github/workflows/frontend.yml (T7)

---

### Task 1: Fix AGENTS.md drift (5 min)

The architecture review found: backend/app/Support/AdminAccess.php is referenced but does not exist (role helper is AdminRole.php, 25 LOC); LegacyInterop is described as "kept by decision" but was removed in commit 55f1ad3.

**Files:** Modify AGENTS.md

- [ ] **Step 1:** In the "Where things live" table, replace the AdminAccess.php row with: | backend/app/Support/AdminRole.php | Role-check helper used across controllers |
- [ ] **Step 2:** Delete the LegacyInterop bullet under "Updater subsystem" (paragraph starting "LegacyInterop (src/V2/LegacyInterop.php + its 5-test suite)").
- [ ] **Step 3:** grep -n 'AdminAccess\|LegacyInterop' AGENTS.md CLAUDE.md → zero matches.
- [ ] **Step 4:** Commit:

~~~bash
git add AGENTS.md
git commit -m "docs: fix AGENTS.md drift — AdminRole not AdminAccess, LegacyInterop removed"
~~~

### Task 2: Write the failing spec-shape test

TDD: pin the 6 repairs BEFORE repairing. Re-exports the spec in-process and asserts the six schemas, so it fails now and guards forever.

**Files:** Create backend/tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php

- [ ] **Step 1:** Create the test:

~~~php
<?php

namespace Tests\Feature\Api\V1\Contract;

use Dedoc\Scramble\Generator;
use Dedoc\Scramble\Scramble;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Pins the OpenAPI schemas round-11 repaired. These five endpoints were {}
 * (un-inferable through CachesPublicResponses::cachePublicly()->mixed),
 * /public/search described results as string[] maxItems 0, and every id
 * inferred as string while the wire sends a number. If this test fails
 * after an edit, the spec regressed — fix the inference, not the test.
 */
class OpenApiSpecShapeTest extends TestCase
{
    private array $spec;

    protected function setUp(): void
    {
        parent::setUp();
        $this->spec = app(Generator::class)->generate(Scramble::resolve('api'));
    }

    private function schemaFor(string $path): array
    {
        $responses = $this->spec['paths'][$path]['get']['responses'] ?? null;
        $this->assertNotNull($responses, "Path {$path} missing from spec.");

        return $responses['200']['content']['application/json']['schema'] ?? [];
    }

    #[Test]
    public function posts_index_schema_has_data_envelope_with_typed_items(): void
    {
        $schema = $this->schemaFor('/api/v1/public/posts');
        $this->assertNotSame([], $schema, 'posts schema collapsed to {}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
        $this->assertSame('integer', $props['data']['items']['properties']['id']['type'] ?? null);
        $this->assertArrayHasKey('meta', $props);
    }

    #[Test]
    public function post_show_schema_has_post_and_related(): void
    {
        $schema = $this->schemaFor('/api/v1/public/posts/{post}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('post', $props);
        $this->assertArrayHasKey('related', $props);
        $this->assertSame('integer', $props['post']['properties']['id']['type'] ?? null);
    }

    #[Test]
    public function page_show_schema_has_page(): void
    {
        $schema = $this->schemaFor('/api/v1/public/pages/{post}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('page', $props);
        $this->assertSame('integer', $props['page']['properties']['id']['type'] ?? null);
    }

    #[Test]
    public function gallery_schema_has_data_envelope(): void
    {
        $schema = $this->schemaFor('/api/v1/public/gallery');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
        $this->assertSame('integer', $props['data']['items']['properties']['id']['type'] ?? null);
    }

    #[Test]
    public function jadwal_sidang_schema_has_data_envelope(): void
    {
        $schema = $this->schemaFor('/api/v1/public/jadwal-sidang');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
    }

    #[Test]
    public function search_schema_results_are_objects_not_strings(): void
    {
        $schema = $this->schemaFor('/api/v1/public/search');
        $branches = $schema['anyOf'] ?? [$schema];
        $withResults = null;
        foreach ($branches as $branch) {
            if (isset($branch['properties']['results'])) {
                $withResults = $branch;
            }
        }
        $this->assertNotNull($withResults, 'search schema has no results property');
        $results = $withResults['properties']['results'];
        $this->assertSame('object', $results['items']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['type']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['title']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['slug']['type'] ?? null);
    }
}
~~~

- [ ] **Step 2:** Run it — expect FAIL (schemas are {} / wrong today):

~~~bash
cd backend && php artisan test --filter=OpenApiSpecShapeTest
~~~

Expected: 6 failing assertions. If the Generator API differs on this Scramble version, adapt the invocation to match how the CI spec-drift step builds the spec (DB_CONNECTION=sqlite DB_DATABASE=":memory:" scramble:export) — same mechanism, in-process.

- [ ] **Step 3:** Commit the failing test:

~~~bash
git add tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php
git commit -m "test: pin the 6 public schemas round-11 repairs (red first)"
~~~

### Task 3: Make cachePublicly inferable + annotate the 4 resource endpoints

**Files:** Modify CachesPublicResponses.php + PostController, PageController, GalleryController, JadwalSidangController (all under Api/V1/Public/)

- [ ] **Step 1:** Trait — replace the cachePublicly docblock and drop the : mixed return type:

~~~php
/**
 * @template T
 *
 * @param  \Closure(): T  $callback
 * @return T
 */
private function cachePublicly(string $resource, \Closure $callback, array $params = [])
~~~

Call sites already pass closures; callable → \Closure narrows for inference, and the generic @return replaces mixed so the closure's payload type propagates.

- [ ] **Step 2:** In each of the 4 controllers, annotate the variable passed to response()->json() with an array-shape @var. Derive item keys from the corresponding Resource toArray() (PublicPostResource, PublicGalleryItemResource, PublicSippScheduleResource) — every key the resource emits must appear. Envelope skeleton (Laravel 12 paginator toArray()):

~~~php
/** @var array{data: array<int, array{id: int, title: string, /* + every resource key */}>, links: array{first: ?string, last: ?string, prev: ?string, next: ?string}, meta: array{current_page: int, from: ?int, last_page: int, links: array<int, array{url: ?string, label: string, active: bool}>, path: string, per_page: int, to: ?int, total: int}} */
~~~

PostController::show is not a paginator — shape is array{post: array{...resource keys}, related: array<int, array{...}>}. PageController is array{page: array{...}}. When unsure about a key, read PublicWireShapeSnapshotTest — it pins the wire.

- [ ] **Step 3:** php artisan test --filter=OpenApiSpecShapeTest — iterate annotations until green. Fallback if a shape stays {}: extract a private buildXxxPayload() method with a @return array-shape and call response()->json($this->buildXxxPayload(...)) — same information at method level.
- [ ] **Step 4:** php artisan test --filter=Contract && composer test — ALL green. git diff must show docblocks only in these files.
- [ ] **Step 5:** Commit:

~~~bash
git add app/Http/Controllers/Concerns/CachesPublicResponses.php app/Http/Controllers/Api/V1/Public
git commit -m "fix(api): make public cache endpoints spec-inferable

Generic-typed cachePublicly closure + array-shape @var on the 4 cached
endpoints' payloads. Docblocks only — wire unchanged, contract tests green."
~~~

### Task 4: Repair the search endpoint schema

**Files:** Modify Api/V1/Public/SearchController.php

- [ ] **Step 1:** Both branches must carry the same shape: array{query: string, results: array<int, array{type: string, title: string, slug: string, excerpt: ?string}>}. Preferred: extract a private emptyResult(): array with that @return, used by the early return; annotate the main-path $data with the same @var.
- [ ] **Step 2:** Verify item keys against the mapping code (type/title/slug/excerpt) and the frontend ApiSearchResult in frontend/src/lib/cms-types.ts (grep ApiSearchResult). excerpt nullable iff a mapping path yields null — read the code, match it.
- [ ] **Step 3:** php artisan test --filter=OpenApiSpecShapeTest → search test green; composer test → green.
- [ ] **Step 4:** Commit:

~~~bash
git add app/Http/Controllers/Api/V1/Public/SearchController.php
git commit -m "fix(api): search spec describes object results, not string[]"
~~~

### Task 5: Deterministic integer ids

**Files:** Modify app/Models/Post.php, GalleryItem.php, SippSchedule.php

- [ ] **Step 1:** Add above each class:

~~~php
/**
 * @property int $id
 */
~~~

Extend with other integer columns the resources emit where the regenerated spec still shows string (author_id and similar) — check T6 output.

- [ ] **Step 2:** php artisan test --filter=OpenApiSpecShapeTest → the integer id assertions green. If @property alone does not flip inference on this Scramble version, add 'id' => 'integer' to each model's casts() as fallback (runtime-safe: PDO int stays int).
- [ ] **Step 3:** composer test → green (casts must not shift any contract snapshot — ids are already numbers on the wire).
- [ ] **Step 4:** Commit:

~~~bash
git add app/Models/Post.php app/Models/GalleryItem.php app/Models/SippSchedule.php
git commit -m "fix(api): declare integer ids so the spec matches the wire"
~~~

### Task 6: Regenerate + verify the committed spec

**Files:** Modify backend/storage/api-specs/openapi.json

- [ ] **Step 1:**

~~~bash
cd backend
DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan migrate --force
DB_CONNECTION=sqlite DB_DATABASE=":memory:" php artisan scramble:export --path=storage/api-specs/openapi.json --no-interaction
git diff --stat -- storage/api-specs/openapi.json
~~~

Review: the 6 paths must gain real properties. If the diff also rewrites hundreds of unrelated paths (generator churn), split into two commits — regenerate on the base first, then the repair — so the reviewable diff is the repair only.

- [ ] **Step 2:** composer test (the new shape test + contract suite run inside; CI's drift check runs this same export).
- [ ] **Step 3:** Commit:

~~~bash
git add storage/api-specs/openapi.json
git commit -m "chore(api): regenerate OpenAPI spec with repaired public schemas"
~~~

### Task 7: Frontend codegen (round-10 T2, strategy B — alias layer)

**Files:** Create frontend/scripts/gen-api-types.mjs, frontend/src/lib/api-types-generated.ts; Modify frontend/package.json, frontend/src/lib/cms-types.ts, frontend/src/lib/cms-admin-types.ts, .github/workflows/frontend.yml

- [x] **Step 1:** cd frontend && bun add -d openapi-typescript
- [x] **Step 2:** Create scripts/gen-api-types.mjs:

~~~js
// Reads the committed backend spec (source of truth, drift-gated in backend CI)
// and writes generated TS types. Run via "bun run gen:api-types".
import { execSync } from "node:child_process";
import { statSync } from "node:fs";

const SPEC = "../backend/storage/api-specs/openapi.json";
const OUT = "src/lib/api-types-generated.ts";

if (!statSync(SPEC).isFile()) {
  console.error("missing spec: " + SPEC + " — export it from backend first");
  process.exit(1);
}
execSync("bunx openapi-typescript " + SPEC + " -o " + OUT, { stdio: "inherit" });
~~~

- [x] **Step 3:** package.json scripts: "gen:api-types": "node scripts/gen-api-types.mjs". Run it; commit the generated file (it becomes drift-gated like the spec).
- [ ] **Step 4:** Strategy-B alias layer — rewrite cms-types.ts and cms-admin-types.ts in place: keep every existing export name as an alias over generated types (components["schemas"]["..."]), deleting hand-written bodies. Where the generated type is wider than the hand type, keep the hand narrowing in the alias with a // ponytail: hand-narrowed, spec is wider comment. ZERO import-site changes: import counts before/after must match (cms-types 54 statements / cms-admin-types 86).
- [x] **Step 5:** Wire the drift gate into .github/workflows/frontend.yml after install:

~~~yaml
      - name: API types drift check
        working-directory: frontend
        run: |
          bun run gen:api-types
          git diff --exit-code -- frontend/src/lib/api-types-generated.ts
~~~

- [ ] **Step 6:** Gates: bun run typecheck && bun run test && bun run lint && bun run build:validation — all green, backend --filter=Contract UNCHANGED. If typecheck fails in an importer, the alias is wrong — fix the alias, never the importer.
- [ ] **Step 7:** Commit:

~~~bash
git add package.json bun.lock scripts/gen-api-types.mjs src/lib/api-types-generated.ts src/lib/cms-types.ts src/lib/cms-admin-types.ts ../.github/workflows/frontend.yml
git commit -m "feat(frontend): generate API types from OpenAPI spec (round-10 T2)

cms-types/cms-admin-types become a thin alias layer over generated types;
zero call-site churn; CI drift gate mirrors the backend spec check."
~~~

### Task 8: Final verification + PR

- [ ] **Step 1:** Backend: composer test && ./vendor/bin/phpstan analyse --memory-limit=1G && ./vendor/bin/pint --test
- [ ] **Step 2:** Frontend: bun run typecheck && bun run lint && bun run test && bun run build:validation
- [ ] **Step 3:** Push branch, open PR (base master), watch both CI legs + gitleaks (permissions already fixed via #48).
- [ ] **Step 4:** After merge: bash ops/scripts/archive-plan.sh plan-round11-spec-repair-codegen-2026-08-20.md

---

## Rollback

Per-task commits; git revert <sha>. T7 (alias layer) reverts independently of T3–T6 (spec repairs) — they interact only through CI gates.

## Risks

- Scramble inference specifics (@var array-shape support) may need the documented fallbacks (T3 step 3, T5 step 2); the shape test is the arbiter either way.
- Generated-file size: a ~496 KB spec yields a large .ts file; tree-shaking handles runtime, but measure typecheck time before/after and note it in the PR.