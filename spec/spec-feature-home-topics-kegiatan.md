---
title: Add Kegiatan Topic Tab to the Homepage Topik Terkini Surface
version: 1.0
date_created: 2026-09-26
last_updated: 2026-09-26
status: Approved
upstream_brief: User request 2026-09-26 — "add another category to be shown in section.surface; add kegiatan after berita" (PRD bypassed, fast-track)
target_plan: /plan/plan-feature-home-topics-kegiatan.md
relevant_adrs: none (reversible presentation addition; rationale lives in §9)
---

# Technical Specification: Homepage Topik Terkini — Kegiatan Tab

## 1. Purpose & Scope

Add the existing `kegiatan` content category as a fourth topic tab on the
homepage **Topik Terkini** surface (the `SurfaceCard title="Topik Terkini"`
section rendering `latestTopicTabs`), positioned immediately **after Berita**:

    Berita → Kegiatan → Pengumuman → Relaas

The change spans the two existing layers of the homepage topic pipeline:

1. **Backend** — `HomepageService::latestTopicsSection()` gains a `kegiatan`
   entry so the cached homepage payload carries `latest_topics.kegiatan`.
2. **Frontend** — `mapTopicTabsSection()` maps that slice into a `TopicTab`
   with label `Kegiatan`, inserted between Berita and Pengumuman.

No new table, endpoint, route, or component is introduced; both layers already
have the exact machinery for a category tab (`latestPosts('kegiatan')` follows
the same query shape as its three siblings; `mapTopicTab` is category-agnostic;
`/kegiatan` already exists as a public listing page).

### 1.1 Out of Scope

- Any change to the `/kegiatan` listing page itself or its archive behavior.
- Changing item counts per tab (`latestPosts()` keeps its `limit = 5` default).
- Reordering or renaming the existing Berita/Pengumuman/Relaas tabs.
- The sidebar achievement/ucapan lists, hero quick links, or any other
  homepage section.
- Admin-side category management (categories are fixed `type_category` enum
  values; no new category is created — `kegiatan` already exists).

### 1.2 Open Questions & Assumptions

- **ASSUMPTION (verified in code):** "section.surface" refers to the homepage
  `SurfaceCard` section titled "Topik Terkini"
  (`frontend/src/components/public/home-screen.tsx:269-271`), which renders
  `data.latestTopicTabs`. No other section matches the request.
- **ASSUMPTION (verified in code):** `kegiatan` is a valid, already-shipped
  `type_category` value (`backend/app/Http/Requests/Api/V1/Admin/StorePostRequest.php`
  enum includes `kegiatan`; public listing page `/kegiatan` exists), so no
  schema or enum change is required.
- **ASSUMPTION:** Tab label is `Kegiatan` (title-case Indonesian, matching
  sibling labels `Berita` / `Pengumuman` / `Relaas`).
- **ASSUMPTION:** The homepage payload cache is `Cache::remember`-wrapped
  (`HomepageService.php:32`); a stale pre-deploy cache simply lacks the new
  key and is handled by AC-003 — no invalidation change required.
- > [!NOTE] RESOLVED — **DEC-1 (user decision, 2026-09-26, Option A):
  > hide the empty tab.** Absent or empty `kegiatan` data yields **no tab**,
  > not an empty tab. Verified in code: `mapTopicTab` already returns `null`
  > for absent/empty arrays (`shared.ts:346-351`), so this matches the
  > existing Berita/Pengumuman/Relaas behavior with zero filter changes.
- **Verified facts (clarify session 2026-09-26):** contract pin lives at
  `PublicWireShapeSnapshotTest.php:327`
  (`'latest_topics' => ['berita', 'pengumuman', 'relaas']` — must gain
  `kegiatan`); wire pin also in `PublicApiTest.php:32`; builder test seam is
  `HomepageSectionBuildersTest::test_latest_topics_section_returns_published_posts_per_category`.

## 2. Definitions & Domain Model (Aligned with `CONTEXT.md`)

- **Topic Tab**: One selectable category listing inside the homepage Topik
  Terkini surface; composed of a `type_category` slug, an Indonesian display
  label, and up to 5 published posts. (`_Avoid_: category chip, surface tab)
- **Topik Terkini Surface**: The homepage `SurfaceCard` that renders the
  ordered `latestTopicTabs` list via `HomeTabs`. (`_Avoid_: section.surface,
  latest topics widget)
- **Homepage Payload**: The single cached `ApiHomepageResponse` produced by
  `HomepageService::make()`; `latest_topics` is one of its sections.
- Relevance: `posts.type_category` — `kegiatan` is an existing enum value.

## 3. Requirements, Constraints & Guidelines

- **REQ-001**: The homepage payload `latest_topics` object MUST expose a
  `kegiatan` key produced by the same `latestPosts('kegiatan')` query shape as
  the existing three categories (published posts, `with('media')`, latest by
  `published_at`, limit 5).
- **REQ-002**: `mapTopicTabsSection()` MUST map `latest_topics.kegiatan` into
  a `TopicTab` with `id: "kegiatan"`, `label: "Kegiatan"`, positioned at
  index 1 of `latestTopicTabs` (immediately after Berita).
- **REQ-003**: Tabs with a missing or empty backing array MUST be filtered
  out (existing null-filter behavior preserved); rendering order of the
  remaining tabs MUST follow Berita, Kegiatan, Pengumuman, Relaas.
- **CON-001**: No database migration and no new dependencies. `kegiatan` is an
  existing enum value; the payload shape is additive.
- **CON-002**: The wire contract tests pin homepage shapes
  (`PublicWireShapeSnapshotTest`, `PublicApiTest`,
  `HomepageSectionBuildersTest`); adding a key to `latest_topics` requires
  updating BOTH backend contract assertions and the frontend fixture/type side
  in the same change (same discipline as the posts shape contracts).
- **CON-003**: No `cms-types.ts` change: `latest_topics` is typed as an open
  `Record<string, ApiPost[]>` (`cms-types.ts:532`), which already admits
  `kegiatan`; the mapper handles an absent key (deploy-skew safe).

## 4. Interfaces & Data Contracts

### 4.1 API & Service Contracts

```php
// backend/app/Services/HomepageService.php (after the change)
public function latestTopicsSection(): array
{
    return [
        'berita' => $this->latestPosts('berita'),
        'kegiatan' => $this->latestPosts('kegiatan'),
        'pengumuman' => $this->latestPosts('pengumuman'),
        'relaas' => $this->latestPosts('relaas'),
    ];
}
```

```typescript
// frontend/src/lib/cms-types.ts — current wire type (cms-types.ts:532):
// latest_topics: Record<string, ApiPost[]>;
// The open Record already admits `kegiatan` — NO type change is required
// (clarify session 2026-09-26, CLARIFY-001).

// frontend/src/lib/cms-mappers/home-sections.ts (after the change)
export function mapTopicTabsSection(homepage: ApiHomepageResponse | null): TopicTabsSection {
  return {
    latestTopicTabs: [
      mapTopicTab("berita", "Berita", homepage?.latest_topics?.berita),
      mapTopicTab("kegiatan", "Kegiatan", homepage?.latest_topics?.kegiatan),
      mapTopicTab("pengumuman", "Pengumuman", homepage?.latest_topics?.pengumuman),
      mapTopicTab("relaas", "Relaas", homepage?.latest_topics?.relaas),
    ].filter((tab): tab is TopicTab => tab !== null),
  };
}
```

### 4.2 Data Storage Schema

```sql
-- No schema change. latest_topics is composed at read time from posts:
-- SELECT * FROM posts WHERE type_category = 'kegiatan' AND status = 'published'
--   ORDER BY published_at DESC LIMIT 5;
```

## 5. Acceptance Criteria & Testable Behaviors

- **AC-001**: Given ≥1 published post with `type_category = 'kegiatan'`,
  When the homepage payload is built, Then `latest_topics.kegiatan` contains
  those posts (latest first, max 5, with media relation loaded).
- **AC-002**: Given the payload above, When `mapTopicTabsSection()` runs,
  Then `latestTopicTabs` equals
  `[Berita, Kegiatan, Pengumuman, Relaas]` (filtered by population), with the
  Kegiatan tab mapping its items through `mapPostListItem`.
- **AC-003**: Given `latest_topics.kegiatan` absent (stale cache / older
  backend), When mapped, Then no Kegiatan tab renders and the remaining tabs
  keep their current order.
- **AC-004**: Given a published Kegiatan post, When `HomeScreen` renders, Then
  the Topik Terkini surface shows a `Kegiatan` tab positioned after `Berita`,
  and selecting it lists the Kegiatan items.
- **AC-005**: Given zero published Kegiatan posts, When mapped, Then the
  Kegiatan tab is absent (no empty tab).

## 6. Test Automation Strategy & Pre-Agreed Test Seams (TDD Blueprint)

### 6.1 Pre-Agreed Test Seams Matrix

| Requirement | Test Seam (Public Boundary) | Test Level | Mocking Rules |
|---|---|---|---|
| REQ-001 / AC-001 | `HomepageSectionBuildersTest` → `latestTopicsSection()` | Feature (SQLite, real Eloquent) | Real DB; no mocks |
| REQ-001 (wire) | `PublicApiTest` / `PublicWireShapeSnapshotTest` homepage payload | Feature (HTTP) | Real DB; signed reads |
| REQ-002/003 / AC-002, AC-003, AC-005 | `home-sections.test.ts` → `mapTopicTabsSection()` | Unit (pure mapper) | Zero mocks allowed |
| REQ-002 / AC-004 | `public-pages.test.tsx` → `HomeScreen` render | Component (jsdom) | CMS fetch mocked at client boundary |

### 6.2 Mocking & Isolation Boundaries

- **Real Implementation:** Eloquent homepage queries (Feature tests on SQLite);
  mapper composition; `HomeTabs` rendering.
- **Allowed Mocks:** In component tests, the CMS client fetch is mocked at the
  `cms-client` boundary (existing `public-pages.test.tsx` pattern).
- **Prohibited:** Mocking Eloquent internals in Feature tests; asserting on
  private section internals — assert through the public payload/mapper/screen
  output only.

## 7. Project Structure & Executable Commands

- **Target files:**
  `backend/app/Services/HomepageService.php`;
  `backend/tests/Feature/HomepageSectionBuildersTest.php`;
  `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php` (or
  `PublicApiTest`) — contract pin;
  `frontend/src/lib/cms-mappers/home-sections.ts` (+ `.test.ts`);
  `frontend/src/components/public-pages.test.tsx`.
  *(No `cms-types.ts` change — see CON-003.)*
- **Backend verify:** `cd backend && php artisan test
  --filter="HomepageSectionBuildersTest|PublicApiTest|PublicWireShapeSnapshotTest"
  && composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse
  --no-progress --memory-limit=1G`
- **Frontend verify:** `cd frontend && npx vitest run
  src/lib/cms-mappers/home-sections.test.ts src/components/public-pages.test.tsx
  && npm run test && npm run typecheck && npm run lint`

## 8. Implementation Guardrails (Three-Tier System)

- **Always do:** strict RED-GREEN-VERIFY per task; keep the four tabs in the
  exact order Berita → Kegiatan → Pengumuman → Relaas; keep the
  null-filter tab behavior; update backend + frontend contract sides together.
- **Ask first:** touching the homepage cache TTL or invalidation strategy;
  changing item counts per tab.
- **Never do:** introduce `@ts-ignore`/`eslint-disable`; render an empty
  Kegiatan tab; reorder existing tabs.

## 9. Rationale, Context & Architecture Decisions (ADRs)

- No ADR: the addition is reversible, unsurprising (fourth identical tab), and
  carries no real trade-off — the Triple Gate for an ADR is not met.
- Rationale for mapper-level ordering (not CSS/ordering in `HomeTabs`): tab
  order is a data concern; keeping it in `mapTopicTabsSection()` preserves the
  single source of truth and makes AC-002/AC-003 pure-function testable.
- Rationale for additive-optional wire typing: stale cached homepage payloads
  (pre-deploy) must not break the mapper — same deploy-skew policy as
  `pdf_viewer_enabled` (plan v1.1 REQ-002 precedent).
