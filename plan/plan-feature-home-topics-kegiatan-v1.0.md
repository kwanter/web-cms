---
goal: Add Kegiatan as the second topic tab on the homepage Topik Terkini surface
version: 1.0
date_created: 2026-09-26
status: Completed
upstream_spec: /spec/spec-feature-home-topics-kegiatan.md
target_executor: /tdd-write-code
tags: ["feature", "tdd", "vertical-slice"]
---

# Implementation Plan: Homepage Topik Terkini — Kegiatan Tab

## 1. Architectural Strategy & Task Graph

```mermaid
graph TD
    T1["Ticket-001: BE — latest_topics.kegiatan payload + contract pin"] --> T2["Ticket-002: FE — mapper + optional wire type (unit)"]
    T2 --> T3["Ticket-003: FE — HomeScreen render pin + full gates"]
```

Strategy: bottom-up. The backend payload must exist before the frontend mapper
can map it (Ticket-002's deploy-skew tests also pass without the backend, but
the end-to-end observable behavior lands with Ticket-003). Each ticket is an
independent RED-GREEN-VERIFY-COMMIT unit at a pre-agreed public seam (Spec §6).

## 2. Requirements & Constraints

- **REQ-001**: `latest_topics.kegiatan` via `latestPosts('kegiatan')` (Spec §3).
- **REQ-002**: `TopicTab { id: "kegiatan", label: "Kegiatan" }` at index 1.
- **REQ-003**: empty/absent tabs filtered out; order Berita → Kegiatan →
  Pengumuman → Relaas.
- **CON-001**: no migration, no new dependencies.
- **CON-002**: homepage wire contract updated on BOTH sides in the same change.
- **CON-003**: `latest_topics` is typed as an open `Record<string, ApiPost[]>`
  (`cms-types.ts:532`) — `kegiatan` requires **no type change**; the mapper
  handles an absent key (deploy-skew safe).

## 3. Risks & Assumptions (Extracted from Spec)

- **DEC-1 (resolved)**: empty Kegiatan tab is hidden — matches existing
  `mapTopicTab` null semantics (`shared.ts:346-351`). (Risk: none | pinned by
  Ticket-002 Step 1)
- **ASSUMPTION-001**: homepage cache is `Cache::remember`-wrapped; a stale
  pre-deploy payload lacks the new key and is handled by the mapper (Spec
  AC-003). (Risk: Low | no task — behavior pinned by Ticket-002)
- **RISK-001**: two wire-contract pins assert the exact `latest_topics` key
  list (`PublicWireShapeSnapshotTest.php:327`, `PublicApiTest.php:32`) — both
  MUST gain `kegiatan` or `composer test` fails. (Risk: Medium | handled in
  Ticket-001 Steps 1–2)
- **CLARIFY-001 (resolved 2026-09-26, user Option A)**: `latest_topics` is
  typed `Record<string, ApiPost[]>` (`cms-types.ts:532`), so Ticket-002 makes
  **no `cms-types.ts` change** — the GREEN step is mapper-insertion only.

## 4. Tracer-Bullet Implementation Slices

### Phase 1: Backend Payload Slice

#### Ticket-001: BE — `latest_topics.kegiatan` payload + wire contract pin
- **Target Seam:** `HomepageService::latestTopicsSection()` + homepage HTTP
  payload
- **Upstream Ref:** Spec §3 REQ-001, §5 AC-001 | §6.1 rows 1–2
- **File Impact:**
  `backend/app/Services/HomepageService.php`;
  `backend/tests/Feature/HomepageSectionBuildersTest.php`;
  `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`;
  `backend/tests/Feature/PublicApiTest.php` (Size S)
- [x] **Step 1 (RED):** In `HomepageSectionBuildersTest`, seed published posts
  for all four categories and assert `latestTopicsSection()` returns keys
  `berita, kegiatan, pengumuman, relaas` with kegiatan items latest-first
  (max 5). Extend the wire pins: `PublicWireShapeSnapshotTest.php:327` gains
  `'kegiatan'` in the `latest_topics` key list; `PublicApiTest.php:32`
  likewise. Run `php artisan test --filter="HomepageSectionBuildersTest|PublicApiTest|PublicWireShapeSnapshotTest"`
  — expect failures for the missing key. (done 2026-09-26)
- [x] **Step 2 (GREEN):** Add `'kegiatan' => $this->latestPosts('kegiatan'),`
  to `latestTopicsSection()` between `berita` and `pengumuman`. (done 2026-09-26)
- [x] **Step 3 (VERIFY):** Focused filter green, then
  `composer test && ./vendor/bin/pint --test && ./vendor/bin/phpstan analyse
  --no-progress --memory-limit=1G`. (done 2026-09-26 — 37 focused / 1187 full)
- [x] **Step 4 (COMMIT):** `feat(homepage): expose kegiatan in latest topics payload (REQ-001)` (b6162606)

- [x] **VERIFY PHASE 1:** Full backend suite green (`composer test`). (1187 passed)
- [x] **APPROVAL PHASE 1:** 🛑 Stop and wait for user confirmation before Phase 2. (approved 2026-09-26 — "lanjut fase2")

### Phase 2: Frontend Slice (Mapper → Screen)

#### Ticket-002: FE — mapper tab (unit)
- **Target Seam:** `mapTopicTabsSection()` (`home-sections.ts`)
- **Upstream Ref:** Spec §3 REQ-002/003, CON-003 | §5 AC-002, AC-003, AC-005
- **File Impact:** `frontend/src/lib/cms-mappers/home-sections.ts`,
  `frontend/src/lib/cms-mappers/home-sections.test.ts` (Size S)
  *(no `cms-types.ts` change — `latest_topics` is already an open
  `Record<string, ApiPost[]>`, `cms-types.ts:532`)*
- [x] **Step 1 (RED):** In `home-sections.test.ts`, add cases: four populated
  slices map to `[Berita, Kegiatan, Pengumuman, Relaas]` in order (this is the
  RED case); absent `kegiatan` and empty `kegiatan` array keep/gain no tab
  (regression pins — green immediately). Run vitest on the file — expect only
  the populated four-tab case to fail. (done 2026-09-26 — 1 failed as predicted)
- [x] **Step 2 (GREEN):** Insert
  `mapTopicTab("kegiatan", "Kegiatan", homepage?.latest_topics?.kegiatan)`
  between Berita and Pengumuman in `mapTopicTabsSection()`. Do **not** touch
  `cms-types.ts` (CLARIFY-001). (done 2026-09-26)
- [x] **Step 3 (VERIFY):** `npx vitest run src/lib/cms-mappers/home-sections.test.ts
  && npm run typecheck && npm run lint`. (done — 15/15, typecheck + lint clean)
- [x] **Step 4 (COMMIT):** `feat(home): map kegiatan topic tab after berita (REQ-002, REQ-003)` (6478c884)

#### Ticket-003: FE — HomeScreen render pin (component)
- **Target Seam:** `HomeScreen` Topik Terkini surface (`public-pages.test.tsx`)
- **Upstream Ref:** Spec §5 AC-004 | §6.1 row 4
- **File Impact:** `frontend/src/components/public-pages.test.tsx` (Size S)
- [x] **Step 1 (RED):** Extend the homepage fixture's `latestTopicTabs` with a
  populated Kegiatan tab (id `kegiatan`, label `Kegiatan`) and assert the
  rendered surface lists Kegiatan after Berita with its items. Run vitest —
  expect failure (fixture lacks the tab / assertion missing). (done 2026-09-26
  — note: native `element.click()` does not fire React's synthetic handler in
  this setup; canonical `fireEvent.click` used)
- [x] **Step 2 (GREEN):** Fix the fixture and assertions (component itself
  needs no change — it renders `tabs` order as given). (done 2026-09-26)
- [x] **Step 3 (VERIFY):** `npm run test && npm run typecheck && npm run lint`
  (full frontend gates). (done — 94 files / 836 tests)
- [x] **Step 4 (COMMIT):** `test(home): pin kegiatan tab on the topik terkini surface (AC-004)` (15e16a2d)

- [x] **VERIFY PHASE 2:** Full frontend suite + typecheck + lint green. (836 passed)
- [x] **APPROVAL PHASE 2:** 🛑 Stop and wait for user confirmation (final gate). (approved 2026-09-26)

## 5. Rollback / Recovery Plan

- **RBCK-001:** Each ticket is a single revertible commit; no migration, no
  data change — `git revert` restores prior behavior with zero payload risk.
- **RBCK-002:** If the payload ships before the frontend (impossible per task
  order, but as a safety): the mapper ignores unknown/absent `latest_topics`
  keys, so an early backend deploy is invisible to old frontends.

## 6. Final Floor-Guard Gate

- [x] All backend and frontend tests pass with 0 failures (no new skips).
- [x] Zero suppressions (`@ts-ignore`, `eslint-disable`) added.
- [x] Tab order pinned exactly: Berita → Kegiatan → Pengumuman → Relaas.
- [x] Both wire-contract pins updated in the same commit as the payload.
