# Media Gallery & Hero Image Overhaul

## TL;DR

> **Quick Summary**: Change the post detail view hero image to use the first uploaded media item instead of `featured_image_path`, make hero conditional (hide when no images), and replace the text-only media gallery with actual image/video thumbnails including play button overlays for videos.
>
> **Deliverables**:
> - New `MediaGalleryItem` discriminated union type in `cms-types.ts`
> - Updated `PostDetailScreenData` with optional hero image and media-aware gallery items
> - Updated `mapPostDetailScreenData()` mapper with new hero + media logic
> - New `MediaGallery` component with image thumbnails, video play overlays, and dialog playback
> - Conditional hero rendering in `NewsDetailScreen`
>
> **Estimated Effort**: Medium
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Task 1 → Task 2 → Task 3 → Task 4 → verify

---

## Context

### Original Request
"now i want the featured image is not hero image. but the uploaded image in the first order. also the galeri media terkait i want the user see the image or video. if there is no image uploaded then dont show the featured image."

### Interview Summary
**Key Discussions**:
- Hero image source: First uploaded media image (not `featured_image_path`) — confirmed
- Hero conditional: Hide entirely when no image media exists — confirmed
- Media gallery: Show actual thumbnails (not text cards) — confirmed
- Video display: User chose "Thumbnail with play button" — clicking opens the video

**Research Findings**:
- Backend `Post.php` line 64: `media()` relationship uses `orderBy('sort_order')` — `media[0]` is the first by sort order ✅
- `ApiPostMedia` has `file_path`, `embed_url`, `media_type: "image" | "video_upload" | "video_embed"`
- `MediaGrid` component exists in `public-pages.tsx` — renders `MediaCard[]` with `<Image>` — good pattern reference
- `Dialog` component exists at `components/ui/dialog.tsx` — reuse for video playback
- `Play` icon from `lucide-react` already used in `youtube-carousel.tsx` — consistent pattern
- `VideoCard` type already exists in `cms-types.ts` — may be reusable reference
- `resolveCmsAssetUrl` in `cms-client.ts` handles URL resolution

### Metis Review
**Identified Gaps** (addressed):
- Media ordering: **Validated** — `Post::media()` uses `orderBy('sort_order')`, `media[0]` is correct first item
- `file_path: null` handling: **Guardrailed** — filter out null file_path items, never pass null to `Image src`
- Video playback differences (`video_upload` vs `video_embed`): **Decision** — `video_upload` uses `<video>` tag in dialog, `video_embed` uses `<iframe>` in dialog
- No YouTube thumbnail extraction: **Locked down** — use generic placeholder for `video_embed` thumbnails
- No lightbox for images: **Locked down** — static grid only, clicking images does nothing (same as current MediaGrid)

---

## Work Objectives

### Core Objective
Replace the text-only media gallery and static featured_image hero with a media-aware system that uses actual uploaded media for the hero image and shows visual thumbnails in the gallery.

### Concrete Deliverables
- `frontend/src/lib/cms-types.ts` — new `MediaGalleryItem` type, updated `PostDetailScreenData`
- `frontend/src/lib/cms-mappers.ts` — updated `mapPostDetailScreenData()` hero + media logic
- `frontend/src/components/public-pages.tsx` — new `MediaGallery` component, updated `NewsDetailScreen`

### Definition of Done
- [ ] `npm run build` passes with zero errors
- [ ] Hero image comes from first `media_type === "image"` item's `file_path`
- [ ] Hero section hidden when no image media exists
- [ ] Media gallery shows image thumbnails (not text cards)
- [ ] Videos show thumbnail with play button overlay
- [ ] Clicking video opens dialog with playback (`<video>` or `<iframe>`)
- [ ] No TypeScript errors (`npx tsc --noEmit`)

### Must Have
- Hero from first image media item (filtered by `media_type === "image"`, null-safe)
- Conditional hero rendering (hidden when no images)
- Image thumbnails in gallery
- Video thumbnails with play overlay
- Video playback in dialog (upload = `<video>`, embed = `<iframe>`)
- Null-safe filtering of media items (skip items with null required fields)
- Build passes clean

### Must NOT Have (Guardrails)
- No backend API changes
- No lightbox/carousel for images — static grid only
- No YouTube thumbnail URL parsing — use generic placeholder
- No new CSS files — use Tailwind + existing classes
- No modification to existing `MediaGrid`, `LinkList`, `YoutubeCarousel` components
- No download/share buttons on gallery items
- No lazy-loading beyond Next.js `Image` built-in
- No new npm dependencies

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** — ALL verification is agent-executed. No exceptions.

### Test Decision
- **Infrastructure exists**: YES (vitest configured)
- **Automated tests**: Tests-after (mapper tests after implementation)
- **Framework**: vitest

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Frontend/UI**: Use Playwright — Navigate, interact, assert DOM, screenshot
- **Build**: Use Bash — `npm run build`, `npx tsc --noEmit`, `npm run lint`
- **Mapper logic**: Use Bash — verify mapper output with test or manual check

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Foundation - types + mapper + component, sequential dependency):
├── Task 1: Update types in cms-types.ts [quick]
├── Task 2: Update mapper in cms-mappers.ts (depends: 1) [quick]
└── Task 3: Update component in public-pages.tsx (depends: 1, 2) [unspecified-high]

Wave 2 (Verification):
├── Task 4: Build + lint verification [quick]

Wave FINAL (Parallel reviews):
├── F1: Plan compliance audit (oracle)
├── F2: Code quality review (unspecified-high)
├── F3: Real manual QA (unspecified-high)
└── F4: Scope fidelity check (deep)
-> Present results -> Get explicit user okay

Critical Path: Task 1 → Task 2 → Task 3 → Task 4 → F1-F4 → user okay
```

### Dependency Matrix

| Task | Depends On | Blocks | Wave |
|------|-----------|--------|------|
| 1 | - | 2, 3 | 1 |
| 2 | 1 | 3 | 1 |
| 3 | 1, 2 | 4 | 1 |
| 4 | 3 | F1-F4 | 2 |

### Agent Dispatch Summary

- **Wave 1**: Task 1 → `quick`, Task 2 → `quick`, Task 3 → `unspecified-high` (sequential)
- **Wave 2**: Task 4 → `quick`
- **FINAL**: F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

- [ ] 1. Add MediaGalleryItem type and update PostDetailScreenData in cms-types.ts

  **What to do**:
  - Add a new `MediaGalleryItem` discriminated union type to `frontend/src/lib/cms-types.ts`:
    ```typescript
    export type MediaGalleryItem =
      | { type: "image"; src: string; alt: string }
      | { type: "video_upload"; src: string; alt: string }
      | { type: "video_embed"; embedUrl: string; alt: string };
    ```
  - Update `PostDetailScreenData` (currently at lines 144-153):
    - Change `heroImage: string` to `heroImage: string | null`
    - Change `mediaItems: ListItem[]` to `mediaItems: MediaGalleryItem[]`
  - Add `type` field is the discriminant for rendering logic
  - `src` is the resolved full URL for images and video uploads
  - `embedUrl` is the iframe source for embedded videos (YouTube etc)
  - `alt` uses `item.title ?? item.caption ?? "Media"` for accessibility

  **Must NOT do**:
  - Do NOT modify any existing types (ListItem, MediaCard, VideoCard, ApiPostMedia, etc.)
  - Do NOT add fields beyond src/embedUrl/alt/type
  - Do NOT make heroImage `undefined` — use `null` for explicit "no image"

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single type definition file, 2 type changes + 1 new type
  - **Skills**: [`laravel-patterns`]
    - Not needed — this is frontend TypeScript only
  - **Skills Evaluated but Omitted**:
    - `typescript-expert`: Overkill for adding 2 types
    - `frontend-dev-guidelines`: Not creating components

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 1 (sequential, Task 1 first)
  - **Blocks**: Tasks 2, 3
  - **Blocked By**: None

  **References**:

  **Pattern References**:
  - `frontend/src/lib/cms-types.ts:43-48` — Existing `MediaCard` type — follow same naming pattern (simple, flat object)
  - `frontend/src/lib/cms-types.ts:23-29` — Existing `ListItem` type — this is what `mediaItems` currently uses
  - `frontend/src/lib/cms-types.ts:248-254` — `ApiPostMedia` — the backend shape we're mapping FROM

  **API/Type References**:
  - `frontend/src/lib/cms-types.ts:144-153` — `PostDetailScreenData` — the type being modified

  **WHY Each Reference Matters**:
  - `MediaCard` shows how media types are structured in this codebase (flat, simple fields)
  - `ListItem` shows what we're replacing (text-only) — new type must carry visual data
  - `ApiPostMedia` shows what fields come from the backend — new type must be mappable from these

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Type definitions compile without errors
    Tool: Bash
    Preconditions: frontend/src/lib/cms-types.ts saved with new types
    Steps:
      1. cd frontend && npx tsc --noEmit 2>&1 | head -20
      2. Grep output for "cms-types.ts" errors
    Expected Result: Zero errors referencing cms-types.ts
    Failure Indicators: Any "Type error" or "Cannot find name" in cms-types.ts
    Evidence: .sisyphus/evidence/task-1-typecheck.txt
  ```

  **Commit**: YES (groups with Tasks 2-3)
  - Message: `feat(frontend): use first media image as hero and add media gallery with video support`
  - Files: `frontend/src/lib/cms-types.ts`

- [ ] 2. Update mapPostDetailScreenData mapper for new hero + media logic

  **What to do**:
  - In `frontend/src/lib/cms-mappers.ts`, update `mapPostDetailScreenData()` (lines 557-595):

  **Hero image logic** (replace line 593):
  - Find first media item where `media_type === "image"` AND `file_path !== null`
  - If found: `heroImage = resolveCmsAssetUrl(item.file_path)`
  - If not found: `heroImage = null`
  - Remove the fallback to `/assets/hero-cleaner.jpg`

  **Media items mapping** (replace lines 587-591):
  - Filter out items with null required fields:
    - `image`: skip if `file_path === null`
    - `video_upload`: skip if `file_path === null`
    - `video_embed`: skip if `embed_url === null`
  - Map remaining items to `MediaGalleryItem`:
    ```typescript
    mediaItems: media
      .filter((item) => {
        if (item.media_type === "image" || item.media_type === "video_upload") return item.file_path !== null;
        if (item.media_type === "video_embed") return item.embed_url !== null;
        return false;
      })
      .map((item): MediaGalleryItem => {
        const alt = item.title ?? item.caption ?? "Media";
        if (item.media_type === "image") {
          return { type: "image", src: resolveCmsAssetUrl(item.file_path!)!, alt };
        }
        if (item.media_type === "video_upload") {
          return { type: "video_upload", src: resolveCmsAssetUrl(item.file_path!)!, alt };
        }
        return { type: "video_embed", embedUrl: item.embed_url!, alt };
      }),
    ```

  **Must NOT do**:
  - Do NOT use `featured_image_path` for hero anymore
  - Do NOT add any fallback image path
  - Do NOT use videos for hero image (only `media_type === "image"`)
  - Do NOT modify any other mapper functions
  - Do NOT add unnecessary comments

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: ~20 lines of mapper changes, well-defined logic
  - **Skills**: []
  - **Skills Evaluated but Omitted**:
    - `typescript-expert`: Simple type narrowing, not complex
    - `clean-code`: Already constrained by guardrails

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 1 (after Task 1)
  - **Blocks**: Task 3
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `frontend/src/lib/cms-mappers.ts:161-163` — `resolvePublicMedia` helper — uses `resolveCmsAssetUrl`
  - `frontend/src/lib/cms-mappers.ts:557-595` — `mapPostDetailScreenData` — the function being modified
  - `frontend/src/lib/cms-mappers.ts:587-591` — Current media mapping (text-only) — being replaced
  - `frontend/src/lib/cms-mappers.ts:593` — Current hero image logic (`featured_image_path` with fallback) — being replaced

  **API/Type References**:
  - `frontend/src/lib/cms-types.ts:248-254` — `ApiPostMedia` — source shape with `file_path`, `embed_url`, `media_type`
  - `frontend/src/lib/cms-client.ts` — `resolveCmsAssetUrl` — URL resolver for backend paths

  **WHY Each Reference Matters**:
  - `resolveCmsAssetUrl` converts relative backend paths (like `/uploads/media/...`) to full URLs — must use this, NOT raw `file_path`
  - The current hero line 593 is the exact line to replace
  - The current media mapping lines 587-591 is the exact block to replace
  - `ApiPostMedia.media_type` discriminant determines the mapping output type

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Mapper produces correct hero image from first image media
    Tool: Bash
    Preconditions: Mapper updated with new hero logic
    Steps:
      1. cd frontend && npx tsc --noEmit 2>&1 | head -20
    Expected Result: No type errors in cms-mappers.ts
    Failure Indicators: "Type error" or "is not assignable" in cms-mappers.ts
    Evidence: .sisyphus/evidence/task-2-mapper-typecheck.txt

  Scenario: Mapper returns null heroImage when no image media exists
    Tool: Bash (grep)
    Preconditions: Mapper code updated
    Steps:
      1. Verify the mapper code path: when no media_type==="image" with non-null file_path, heroImage is null
      2. grep -n "heroImage" frontend/src/lib/cms-mappers.ts — verify null assignment path exists
    Expected Result: heroImage = null path exists in the mapper
    Failure Indicators: No null assignment path, or fallback still present
    Evidence: .sisyphus/evidence/task-2-hero-null-path.txt
  ```

  **Commit**: YES (groups with Tasks 1, 3)
  - Message: `feat(frontend): use first media image as hero and add media gallery with video support`
  - Files: `frontend/src/lib/cms-mappers.ts`

- [ ] 3. Create MediaGallery component and update NewsDetailScreen

  **What to do**:
  - In `frontend/src/components/public-pages.tsx`:

  **A. Create `MediaGallery` component** (add near existing `MediaGrid` around line 530):
  - Client component (needs state for dialog open/close) — use `"use client"` directive on the component only, or inline state
  - Props: `{ items: MediaGalleryItem[] }`
  - Render each item based on discriminant `type`:
    - **image**: `<Image>` in a card (same pattern as existing `MediaGrid` at lines 515-530)
    - **video_upload**: `<Image>` or `<video>` thumbnail + `Play` icon overlay from `lucide-react`
    - **video_embed**: Generic video placeholder div + `Play` icon overlay
  - Use `Dialog` from `@/components/ui/dialog.tsx` for video playback:
    - `video_upload`: render `<video src={item.src} controls autoPlay />` in dialog content
    - `video_embed`: render `<iframe src={item.embedUrl} allowFullScreen />` in dialog content
  - Use `Play` icon from `lucide-react` for overlay (same pattern as `youtube-carousel.tsx`)
  - Style with existing CSS classes: `media-grid media-grid--large`, `gallery-card`

  **B. Update `NewsDetailScreen`** (lines 743-787):
  - Make hero `SurfaceCard` conditional: only render when `data.heroImage !== null`
  - Replace `<LinkList items={data.mediaItems} variant="grid" />` with `<MediaGallery items={data.mediaItems} />`
  - Keep the `title="Galeri media terkait"` on the SurfaceCard

  **C. Video thumbnail strategy**:
  - `video_upload`: Use the `file_path` directly as `<video>` poster (first frame) OR show a styled placeholder div with play icon
  - `video_embed`: Show a styled placeholder div with play icon (NO YouTube thumbnail parsing)

  **Must NOT do**:
  - Do NOT modify existing `MediaGrid` component (lines 515-530)
  - Do NOT modify existing `LinkList` component (lines 209-234)
  - Do NOT modify `YoutubeCarousel` component
  - Do NOT add new CSS files
  - Do NOT parse YouTube URLs to extract thumbnail
  - Do NOT build lightbox for images — images just display in grid
  - Do NOT add download or share buttons
  - Do NOT import new UI libraries

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: New component creation with conditional rendering, dialog integration, and discriminated union handling — moderate complexity
  - **Skills**: [`frontend-dev-guidelines`]
    - `frontend-dev guidelines`: React component patterns, image handling
  - **Skills Evaluated but Omitted**:
    - `visual-engineering`: Not a design task, following existing patterns
    - `ui-ux-pro-max`: Overkill for extending existing component

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 1 (after Tasks 1, 2)
  - **Blocks**: Task 4
  - **Blocked By**: Tasks 1, 2

  **References**:

  **Pattern References**:
  - `frontend/src/components/public-pages.tsx:515-530` — Existing `MediaGrid` — follow this exact layout pattern (div.media-grid > CardWrapper > Image)
  - `frontend/src/components/public-pages.tsx:743-787` — `NewsDetailScreen` — where to add conditional hero and replace gallery
  - `frontend/src/components/public-pages.tsx:757-766` — Current hero rendering (SurfaceCard with Image) — make conditional

  **API/Type References**:
  - `frontend/src/lib/cms-types.ts` — New `MediaGalleryItem` type (from Task 1)
  - `frontend/src/components/ui/dialog.tsx` — Existing Dialog component for video playback

  **External References**:
  - `frontend/src/components/youtube-carousel.tsx` — Play button overlay pattern using `lucide-react` `Play` icon

  **WHY Each Reference Matters**:
  - `MediaGrid` is the closest existing pattern — new `MediaGallery` should mirror its layout but handle videos too
  - `youtube-carousel.tsx` shows how `Play` icon is used as overlay in this codebase — reuse same approach
  - `NewsDetailScreen` lines 757-766 are the exact hero block to wrap in a conditional
  - `Dialog` from `ui/dialog.tsx` is the modal system — reuse instead of building new modal
  - `MediaGalleryItem` discriminated union drives the rendering — each `type` maps to different JSX

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: Build passes after component changes
    Tool: Bash
    Preconditions: All 3 files modified (types, mapper, component)
    Steps:
      1. cd frontend && npm run build 2>&1 | tail -20
    Expected Result: "Build successful" or equivalent, zero errors
    Failure Indicators: Any TypeScript or build error
    Evidence: .sisyphus/evidence/task-3-build.txt

  Scenario: Hero section hidden when heroImage is null
    Tool: Bash (grep)
    Preconditions: NewsDetailScreen updated with conditional hero
    Steps:
      1. Verify NewsDetailScreen has conditional check: data.heroImage !== null or data.heroImage
      2. grep -n "heroImage" frontend/src/components/public-pages.tsx
    Expected Result: Conditional rendering wraps hero SurfaceCard
    Failure Indicators: Hero always rendered without condition
    Evidence: .sisyphus/evidence/task-3-conditional-hero.txt

  Scenario: MediaGallery component exists and uses discriminated rendering
    Tool: Bash (grep)
    Preconditions: MediaGallery component created
    Steps:
      1. grep -n "MediaGallery" frontend/src/components/public-pages.tsx
      2. grep -n "type.*video_upload\|type.*video_embed\|type.*image" frontend/src/components/public-pages.tsx
    Expected Result: MediaGallery component defined with type-based rendering
    Failure Indicators: Component not found or no type discrimination
    Evidence: .sisyphus/evidence/task-3-media-gallery.txt

  Scenario: Play icon used for video overlay
    Tool: Bash (grep)
    Preconditions: Component code written
    Steps:
      1. grep -n "Play" frontend/src/components/public-pages.tsx
    Expected Result: Play icon from lucide-react imported and used in video overlay
    Failure Indicators: No Play icon import or usage
    Evidence: .sisyphus/evidence/task-3-play-icon.txt
  ```

  **Commit**: YES (groups with Tasks 1, 2)
  - Message: `feat(frontend): use first media image as hero and add media gallery with video support`
  - Files: `frontend/src/components/public-pages.tsx`, `frontend/src/lib/cms-types.ts`, `frontend/src/lib/cms-mappers.ts`

- [ ] 4. Final build + lint verification

  **What to do**:
  - Run full build to verify everything compiles and links correctly
  - Run TypeScript type check to catch any missed type errors
  - Run linter to ensure code style compliance

  **Must NOT do**:
  - Do NOT fix errors silently — report them for the plan to address

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Running 3 commands and reporting output
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2 (after Task 3)
  - **Blocks**: F1-F4
  - **Blocked By**: Task 3

  **References**:

  **Pattern References**:
  - `AGENTS.md` — documents all build/lint/test commands for frontend

  **Acceptance Criteria**:

  **QA Scenarios (MANDATORY):**

  ```
  Scenario: All verification commands pass
    Tool: Bash
    Preconditions: All code changes complete
    Steps:
      1. cd frontend && npm run build 2>&1
      2. cd frontend && npx tsc --noEmit 2>&1
      3. cd frontend && npm run lint 2>&1
    Expected Result: All three commands pass with zero errors
    Failure Indicators: Any error output from any command
    Evidence: .sisyphus/evidence/task-4-verify-build.txt
  ```

  **Commit**: NO (verification only)

---

## Final Verification Wave (MANDATORY — after ALL implementation tasks)

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in .sisyphus/evidence/. Compare deliverables against plan.
  Output: `Must Have [N/N] | Must NOT Have [N/N] | Tasks [N/N] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `npx tsc --noEmit` + `npm run lint` + `npm run build`. Review all changed files for: `as any`/`@ts-ignore`, empty catches, console.log, commented-out code, unused imports. Check AI slop: excessive comments, over-abstraction, generic names.
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Types [PASS/FAIL] | Files [N clean/N issues] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill if UI)
  Start from clean state. Execute EVERY QA scenario from EVERY task — follow exact steps, capture evidence. Test cross-task integration. Test edge cases. Save to `.sisyphus/evidence/final-qa/`.
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff. Verify 1:1 — everything in spec was built, nothing beyond spec. Check "Must NOT do" compliance. Detect cross-task contamination. Flag unaccounted changes.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **Single commit**: `feat(frontend): use first media image as hero and add media gallery with video support`

---

## Success Criteria

### Verification Commands
```bash
cd frontend && npm run build    # Expected: success, no errors
cd frontend && npx tsc --noEmit # Expected: no type errors
cd frontend && npm run lint     # Expected: no lint errors
```

### Final Checklist
- [ ] All "Must Have" present
- [ ] All "Must NOT Have" absent
- [ ] Build passes clean
- [ ] Hero image from first image media item
- [ ] Hero hidden when no image media
- [ ] Gallery shows image thumbnails
- [ ] Videos show play overlay + dialog playback
