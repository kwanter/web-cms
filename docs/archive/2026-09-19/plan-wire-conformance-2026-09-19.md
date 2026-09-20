# Wire-Type Conformance Expansion — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Grow the TICKET-06 conformance harness from 2 asserted wire types to 9 — every additional public/admin type that the generated OpenAPI schema can genuinely verify today — plus a pinning test so assertions cannot silently disappear.

**Architecture:** `frontend/src/lib/generated/api-conformance.ts` is a compile-time-only proof file: `AssertAssignable<Wire extends Hand, Hand>` fails `tsc --noEmit` when a consumed field is renamed, removed, or retyped on the wire. This plan adds assertions against the **named component schemas** (`components["schemas"][...]`) for resources embedded in the homepage/admin responses, documents the one truly unassertable type (`ApiSurvey`, denormalized `edu_*` columns vs the spec's single `education` string), and adds a source-reading vitest that pins the asserted set.

**Tech Stack:** TypeScript 5, Next.js 16, Vitest 5 (jsdom, default include pattern), openapi-typescript generated schema.

**Sources:** Audit 2026-09-19 (P3 deep-dive: drift map, minimal conformance set, per-type feasibility).

## Global Constraints

- No new dependencies. Frontend commands run from `frontend/`.
- This plan branches from `master` as `feature/wire-conformance-2026-09-19`. The three existing unmerged branches are independent — do not touch them.
- Contract direction is fixed: **wire must be assignable to hand** (`AssertAssignable<Wire, Hand>`). Extra wire fields are fine; the hand type is a deliberate subset. Never widen a hand type in this plan — if an assertion fails, the correct action is to *document the gap*, not to change runtime-facing types (widening consumer types is a separate decision).
- The generated schema is committed and never edited by hand; regeneration is `npm run sync:api-spec`.
- Conventional commits; stage specific files only.

## Pre-flight facts (verified 2026-09-19)

- Existing assertions: `_Gallery`, `_PostMedia`; documented gaps section for the `unknown[]` endpoints.
- Component schemas verified present with compatible shapes (subset direction): `Application` (14 props), `CaseStatistic` (12), `RssItem` (11), `YoutubeItem` (13), `IntegrationRun` (11), `SippSchedule` (15), `RssItemResource` (7). All candidate hand types are strict subsets with matching field types — expected to compile as-is.
- `ApiSurvey` is NOT assertable: the hand type declares 11 `edu_*` fields; the public `Survey` schema has a single `education: string | null` (plus `score`/`max_score` as `string | number | null`). Document as a known shape gap.
- Consumer counts (blast radius if a hand type were ever wrong): ApiApplication 5 files, ApiCaseStatistic 4, ApiSurvey 2, ApiSippSchedule 2, ApiRssItem/ApiYoutubeItem/ApiIntegrationRun 0. Nothing in this plan changes those types.
- `components` is exported from `api-schema.ts` (`export interface components` at line 1647).
- Vitest: default include (`**/*.test.ts`), jsdom, setup `vitest.setup.tsx`; scripts `test` (vitest run), `typecheck` (tsc --noEmit), `lint` (eslint).

## File Structure

- Modify: `frontend/src/lib/generated/api-conformance.ts` — 7 new assertions + exception note + proof tuple.
- Create: `frontend/src/lib/generated/api-conformance.test.ts` — pinning test.

---

### Task 0: Branch + baseline

- [ ] **Step 1: Create the branch**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout master
git checkout -b feature/wire-conformance-2026-09-19
git branch --show-current   # expected: feature/wire-conformance-2026-09-19
```

- [ ] **Step 2: Baseline**

```bash
cd frontend
npm run typecheck        # expected: clean
npm run test             # expected: all pass — record the test count
```

---

### Task 1: Extend the conformance harness

**Files:**
- Modify: `frontend/src/lib/generated/api-conformance.ts`

**Interfaces:**
- Produces: `Schema<K extends keyof components["schemas"]>` helper; assertion aliases `_Application`, `_CaseStatistic`, `_RssItem`, `_YoutubeItem`, `_IntegrationRun`, `_SippSchedule`, `_AdminRssItem`; expanded `__ConformanceProof`.

- [ ] **Step 1: Update imports**

Replace the import block (lines 22-26) with:

```ts
import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiGalleryItem,
  ApiIntegrationRun,
  ApiPostMedia,
  ApiRssItem,
  ApiSippSchedule,
  ApiYoutubeItem,
} from "@/lib/cms-types";
import type { AdminRssItem } from "@/lib/cms-admin-types";
import type { components, paths } from "@/lib/generated/api-schema";
```

- [ ] **Step 2: Add the assertions**

After the `_PostMedia` block (line 64) and before the "Known inference gaps" section, insert:

```ts
// ── Homepage-embedded public components ─────────────────────────────────────
// These resources surface on /public/homepage; asserting against the named
// component schemas is the stable equivalent of the path-based extraction
// above (the homepage response nests them under partially `unknown` slices).
type Schema<K extends keyof components["schemas"]> = components["schemas"][K];

type _Application = AssertAssignable<Schema<"Application">, ApiApplication>;
type _CaseStatistic = AssertAssignable<Schema<"CaseStatistic">, ApiCaseStatistic>;
type _RssItem = AssertAssignable<Schema<"RssItem">, ApiRssItem>;
type _YoutubeItem = AssertAssignable<Schema<"YoutubeItem">, ApiYoutubeItem>;
type _IntegrationRun = AssertAssignable<Schema<"IntegrationRun">, ApiIntegrationRun>;

// ── Schedule ────────────────────────────────────────────────────────────────
type _SippSchedule = AssertAssignable<Schema<"SippSchedule">, ApiSippSchedule>;

// ── Admin: integration feeds ────────────────────────────────────────────────
type _AdminRssItem = AssertAssignable<Schema<"RssItemResource">, AdminRssItem>;
```

- [ ] **Step 3: Document the ApiSurvey gap**

In the "Known inference gaps" section (after the existing `/public/applications` paragraph, before the footer comment), add:

```ts
// /public/surveys/latest is also not asserted: the hand type models the
// denormalized survey education columns (edu_*) that the public spec collapses
// into a single `education: string | null`, so there is no field-level
// correspondence to check. The runtime shape stays pinned by the backend
// PublicWireShapeSnapshotTest.
```

- [ ] **Step 4: Expand the proof tuple**

Replace:

```ts
export type __ConformanceProof = [_Gallery, _PostMedia];
```

with:

```ts
export type __ConformanceProof = [
  _Gallery,
  _PostMedia,
  _Application,
  _CaseStatistic,
  _RssItem,
  _YoutubeItem,
  _IntegrationRun,
  _SippSchedule,
  _AdminRssItem,
];
```

- [ ] **Step 5: Verify typecheck passes**

Run: `npm run typecheck`
Expected: clean. If an assertion fails, the correct fix is to move that type into the documented-gaps section with the concrete mismatch noted — do NOT widen hand types (Global Constraints).

- [ ] **Step 6: Prove the new assertions bite (negative test, temporary)**

```bash
cd /Users/macbook/Developer/php/web-cms/frontend
# Temporarily retype one consumed field the assertions now guard:
# src/lib/cms-types.ts → ApiRssItem.source_name: string → number
npm run typecheck   # expected: FAIL pointing at api-conformance.ts (_RssItem only;
  # _AdminRssItem asserts Schema<"RssItemResource"> against the independent
  # AdminRssItem literal in cms-admin-types.ts, which never references ApiRssItem)
git checkout -- src/lib/cms-types.ts
npm run typecheck   # expected: clean again
```

- [ ] **Step 7: Commit**

```bash
git add src/lib/generated/api-conformance.ts
git commit -m "test(types): assert 7 more wire types against the generated schema"
```

---

### Task 2: Pinning test

**Files:**
- Create: `frontend/src/lib/generated/api-conformance.test.ts`

- [ ] **Step 1: Create the test**

Create `frontend/src/lib/generated/api-conformance.test.ts`:

```ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const sourcePath = fileURLToPath(new URL("./api-conformance.ts", import.meta.url));
const source = readFileSync(sourcePath, "utf8");

const PINNED_ASSERTIONS = [
  "_Gallery",
  "_PostMedia",
  "_Application",
  "_CaseStatistic",
  "_RssItem",
  "_YoutubeItem",
  "_IntegrationRun",
  "_SippSchedule",
  "_AdminRssItem",
] as const;

describe("api-conformance pinning", () => {
  const proofTuple =
    source.match(/export type __ConformanceProof = \[([\s\S]*?)\]\s*;/)?.[1] ?? "";

  it("declares every pinned assertion as an AssertAssignable alias", () => {
    for (const name of PINNED_ASSERTIONS) {
      expect(source, `${name} alias missing`).toContain(`type ${name} = AssertAssignable`);
    }
  });

  it("references every pinned assertion in the proof tuple", () => {
    for (const name of PINNED_ASSERTIONS) {
      expect(proofTuple, `${name} not referenced by __ConformanceProof`).toContain(name);
    }
  });
});
```

- [ ] **Step 2: Run it**

Run: `cd frontend && npm run test -- api-conformance`
Expected: 2 tests pass.

- [ ] **Step 3: Commit**

```bash
git add src/lib/generated/api-conformance.test.ts
git commit -m "test(types): pin the asserted wire-type set against silent removal"
```

---

### Task 3: Frontend gates + archive

- [ ] **Step 1: Full frontend gates**

```bash
cd frontend
npm run typecheck
npm run test
npm run lint
```

Expected: all clean; test count = baseline + 2.

- [ ] **Step 2: Archive the plan**

```bash
cd /Users/macbook/Developer/php/web-cms
ops/scripts/archive-plan.sh plan-wire-conformance-2026-09-19.md
git status --short    # expect the rename staged
git commit -m "docs: archive completed wire-conformance plan"
```

## Out of scope (deferred)

- **Spec-side fixes** for endpoints that erase typed resources (`/public/applications`, `/public/case-statistics` return bare arrays via `Resource::collection()->resolve()`, typed `unknown[]`): requires backend Scramble work to switch to typed envelopes — separate plan; the deep-dive lists `MEDIA-FILES stats` as a fourth case.
- **`/public/surveys/latest` keyed-object shape**: returns a `survey_type`-keyed object of resolved `PublicSurveyResource` entries (`response()->json($grouped)`), not a bare array — future schema work must target its actual keyed shape, not array envelopes.
- **Widening blocked admin types** (`AdminPaginationMeta` `from/to` nullability, `AdminPost`/`AdminMediaFile`/`AdminGalleryItem` scalar mismatches) — each is a consumer-facing type decision, not a conformance-mechanics task.
- **P2 admin UI extraction, P6 updater seams** — separate plans.

## Self-review

- **Coverage:** the deep-dive's minimal set is implemented as far as the schema genuinely allows: 7 new assertions (1 of them admin), 1 documented exception with the concrete mismatch, negative-proof that the new guards bite, pinning test against silent removal, full gates + archive. Deferred spec repairs listed explicitly.
- **Placeholders:** none — exact code, exact commands, expected outcomes. The one conditional (assertion unexpectedly failing) has a concrete alternative: move to the documented-gaps section; never widen hand types.
- **Type consistency:** `Schema<K>` uses the exported `components` type; every asserted key (`Application`, `CaseStatistic`, `RssItem`, `YoutubeItem`, `IntegrationRun`, `SippSchedule`, `RssItemResource`) verified present in `api-schema.ts`; `__ConformanceProof` unchanged in kind, only expanded; the pinning test's name list matches the aliases created in Task 1.
