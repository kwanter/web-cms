# Homepage Information Slider

## Status and scope

- Date: 2026-10-25.
- Status: approved visual direction and functional scope; technical design awaiting review.
- Input: user request, screenshot, and approved interactive layout B preview.
- PRD bypass: the user approved the bounded requirements directly in this session.
- Governing documents: `../CONSTITUTION.md`, `../CONSTRAINTS.md`, and `../CONTEXT.md`.
- No application implementation, migration execution, deployment, or publishing is authorized by this document alone.

## 1. Approved requirements

1. Add one information slider immediately after the existing court-building banner on the public homepage.
2. Keep the existing banner, navigation, service grid, and other homepage content unchanged.
3. Each slide contains an image, image alternative text, title, description, and optional call-to-action button.
4. Desktop layout B places a readable text panel over the image. On phones, move the panel below the image.
5. CMS administrators manage slide content, order, and active status through the Next.js admin, not Filament.
6. Administrators configure autoplay and its interval. Public controls include pause/resume, previous/next, and slide indicators when applicable.
7. Hide the section when no eligible slides exist. Render one eligible slide statically without carousel controls or timers.

### Exclusions

Do not replace the court banner, reuse news articles as slides, alter Quick Links, or add slides to other public pages.
Do not add scheduling, rich-text editing, video slides, multiple slider placements, per-slide timers, or drag-and-drop dependencies.
Do not modify the sealed Updater or WordPress importer. No new carousel package is required.

## 2. Terms and design rationale

Use **Homepage Information Slider** for this Section of the Homepage Payload.
Use **Homepage Slide** for one administrator-curated item in that Section.
These are distinct from the existing Sidebar Slide and Hero Quick Links in `CONTEXT.md`.
Add these definitions to the glossary during implementation, without changing existing terms.

- Layout B is the user's explicit visual selection, not an inferred preference.
- Reuse the red, gold, warm surfaces, radii, and typography in `DESIGN.md` to preserve court identity.
- Use a solid dark-red backing under text so readability does not depend on the uploaded image.
- Keep the text panel below the image on narrow screens to avoid obscuring the image or clipping text.
- Design dials: ENERGY 1, RHYTHM 1, MOTION 2. Motion exists only to change slides, not to decorate the page.
- Use explicit placeholders in previews only. Never seed fictional announcements or publish the mockup content.

## 3. Architecture and alternatives

Use a dedicated `HomepageSlide` model and `homepage_slides` table, plus existing settings for autoplay.
This keeps curated slider content independent of `Application`, whose purpose is Quick Links and innovation banners.

Alternatives considered:

| Option | Trade-off | Decision |
| --- | --- | --- |
| Dedicated slide records | Small additive CRUD surface, explicit validation and audit events | Selected |
| One settings JSON array | Fewer routes, but whole-array writes complicate item validation and concurrent edits | Rejected |
| Extend Applications | Reuses CRUD but conflates Quick Links with editorial slide content | Rejected |

No ADR is required: this is a reversible, conventional addition within existing architecture.

### Existing integration points

- `backend/app/Services/HomepageService.php`: compose the new Section into `make()`.
- `backend/routes/api.php`: preserve signed public reads and CMS-host Sanctum middleware.
- `backend/app/Http/Controllers/Api/V1/Admin/SettingController.php`: validate and persist registered autoplay keys.
- `backend/app/Providers/AppServiceProvider.php`: register the existing `AuditObserver` for slide records.
- `backend/app/Services/Cache/PublicCacheInvalidator.php`: reuse cache invalidation, do not introduce independent keys.
- `frontend/src/lib/cms-admin/*`: use the existing admin request and resource helpers.
- `frontend/src/lib/cms-types.ts` and `cms-admin-types.ts`: keep wire types aligned with backend contract tests.
- `frontend/src/lib/cms-mappers/home.ts`: map the new Section into the homepage view model.
- `frontend/src/components/public/home-screen.tsx`: render the slider immediately after `PublicBanner`.
- `frontend/src/components/use-rotating-index.ts`: evaluate reuse, but preserve all existing consumers' behavior.

## 4. Proposed data and validation contract

The following details are **[ASSUMPTION]** defaults proposed for technical review, not additional user requirements.

| Field | Storage / validation | Purpose |
| --- | --- | --- |
| `id` | Generated primary key | Stable identity |
| `media_file_id` | Nullable foreign key; required on creation or image replacement | Existing Media Library image |
| `image_alt` | Required trimmed plain text, maximum 255 characters | Slide-specific image alternative |
| `title` | Required trimmed plain text, maximum 180 characters | Public heading |
| `description` | Required trimmed plain text, maximum 1000 characters | Public explanation |
| `button_label` | Nullable trimmed plain text, maximum 80 characters | Optional button text |
| `button_url` | Nullable string, maximum 2048 characters | Optional destination |
| `sort_order` | Integer, minimum 0, default 0 | Administrator-controlled position |
| `is_active` | Boolean, default false | Explicit publishing control |
| `created_at`, `updated_at` | Existing timestamp convention | Admin metadata |

Button label and URL must be supplied together or both cleared. Accept only same-site root-relative paths and absolute HTTP(S) destinations.
Reject protocol-relative URLs, backslash/control-character variants, and executable schemes such as `javascript:` or `data:`.
Render titles and descriptions as escaped text, never injected HTML.

Image selection must reference a non-trashed raster image on the public disk.
Allow JPEG, PNG, and WebP; do not add SVG or animated-image support.
Reuse existing upload size limits, upload validation, Media Library picker, and public media URL mapping.
The slider does not accept arbitrary remote image URLs or copy/delete shared media files.

Use a nullable media foreign key with null-on-hard-delete behavior.
Exclude a slide from public output when its image is absent or soft-deleted; preserve the slide for admin repair.
Restoring media makes an otherwise active slide eligible again.
Ensure media deletion/restoration invalidates the public caches, and extend existing media-usage reporting to count slide references.
Do not change unrelated media deletion policies.

Register public settings in group `homepage_slider`, preserving existing rows:

- `homepage_slider_autoplay`: boolean, default false.
- `homepage_slider_interval_ms`: integer, default 6000, accepted range 5000 through 30000 inclusive.

Reject invalid setting values with 422 rather than silently clamping them.
Register keys through an additive migration so existing installations receive them without reseeding.
Rollback removes only these new keys and table, never existing settings or media files.

## 5. API and transport

### Public Homepage Payload

Add an optional-at-client-boundary `homepage_slider` Section to the existing signed homepage endpoint.
Return an object with `autoplay`, `interval_ms`, and `items`.
Each public item exposes only `id`, `image_url`, `image_alt`, `title`, `description`, `button_label`, and `button_url`.
Return eligible active items ordered by `sort_order` ascending and then `id` ascending.
Do not expose admin timestamps, uploader details, or inactive slide content.

An empty collection is a valid successful response. Missing Section or null homepage data maps to an empty collection for rolling-deployment compatibility.
Use `cms-client.ts` and existing media-origin normalization; never expose server signing secrets to the browser.

### Admin contract

**[ASSUMPTION]** Add `/api/v1/admin/homepage-slides` as a conventional resource:

| Method | Path suffix | Outcome |
| --- | --- | --- |
| GET | `/homepage-slides` | Paginated `data`, `links`, and `meta`, using existing resource conventions |
| POST | `/homepage-slides` | 201 with created resource |
| GET | `/homepage-slides/{id}` | 200 with resource, or 404 |
| PUT/PATCH | `/homepage-slides/{id}` | 200 with updated resource, or 404 |
| DELETE | `/homepage-slides/{id}` | 204; delete the slide only |

Admin resources include the persisted fields and resolved `image_url`, nullable when media is unavailable.
Partial updates preserve omitted fields, support clearing both button fields, and validate the merged final state.
Image-less records may be repaired or deactivated but may not be newly activated without a valid image.
Use a numeric order input per record; no bulk-reorder endpoint is necessary.

**[ASSUMPTION]** All slide CRUD and playback-setting writes require `admin_it`, matching existing Applications and Settings routes.
Other admin roles receive 403. Preserve existing unauthenticated and CSRF behavior rather than adding custom authentication.
Use existing field-validation error envelopes. Invalid mutations return 422 without partial persistence.
Register slide mutations with `AuditObserver` so they produce an audit trail and invalidate public payload caches.
Publish through existing frontend caching/revalidation behavior; do not promise instant visibility or change global cache policy.

## 6. Admin experience

**[ASSUMPTION]** Add a navigation entry labelled `Slider Beranda` at `/cms/dashboard/homepage-slides`, visible only to authorized users.
Provide a paginated list with thumbnail, title, order, active status, and edit/delete actions.
Provide create/edit forms with the existing Media Library picker, required field labels, inline validation, and explicit save feedback.
Selecting media may prefill alternative text, but an administrator must be able to edit it independently.
Confirm deletion and explain that the shared image will not be deleted.
Expose autoplay and interval in this feature page, backed by the existing settings client.

Show an empty-state create action, loading feedback, and actionable load/save errors.
Disable duplicate submission while saving; retain unsaved values on validation or transport errors.
Keep edit forms usable when the referenced image is missing, with a clear replacement prompt.

## 7. Public behavior and accessibility

- Match the existing banner's content width and page gutters; separate the new Section with existing spacing tokens.
- At widths below 760px, stack the readable text panel below the image. At larger widths, use layout B.
- Use a responsive media frame with explicit dimensions, centered image cropping, and lazy loading below the existing priority banner.
- **[ASSUMPTION]** Recommend 1600 by 700 landscape images in the admin form; retain original uploaded files.
- Do not truncate the configured title or description; allow the content area to grow without covering controls.
- **[ASSUMPTION]** Use a slide change no longer than 300ms, without animated height changes.
- Previous/next wrap at the ends. Indicators select a specific slide and expose the current state accessibly.
- With two or more items, show navigation. Show pause/resume only when autoplay is enabled and motion preferences allow it.
- Pause autoplay while hovered, focused within, or the document is hidden. Resume only after all temporary blockers clear.
- Manual navigation pauses autoplay until an explicit resume action. Explicit pause persists across hover, focus, and visibility changes.
- Respect both system reduced-motion and existing site accessibility motion preferences: disable autoplay and transitions, keep manual controls.
- Autoplay must not move keyboard focus. Inactive slide content must not remain focusable or be repeatedly announced.
- Provide labelled carousel semantics, visible focus indicators, minimum 44px touch targets, and WCAG AA text contrast.
- Optional buttons open their configured destination in the same tab. Do not render an empty or dead button.
- If an image fails at runtime, omit that slide and continue with remaining usable slides; apply empty/single-slide rules again.
- Loading uses existing page-loading behavior. Public API errors retain the existing page error policy; never fabricate fallback slides.

## 8. Acceptance and pre-agreed test seams

Write and observe a failing test before implementing each behavior. Test externally visible outcomes rather than private component state.

| ID | Scenario | Public test seam and expected outcome |
| --- | --- | --- |
| HS-01 | Create, edit, clear button, deactivate, delete | Admin HTTP API persists valid values; deletion retains shared media |
| HS-02 | Wrong role, guest, invalid input | Existing auth/CSRF behavior, 403 for wrong role, 422 with field errors and no mutation |
| HS-03 | Inactive, tied order, missing or trashed media | Signed homepage response excludes ineligible records and orders eligible records deterministically |
| HS-04 | Slide or playback setting changes after cached read | Subsequent backend public read reflects the mutation through existing invalidation |
| HS-05 | Old backend omits Section; no eligible slides | Homepage mapper returns empty items; banner remains and slider is absent |
| HS-06 | Exactly one usable slide | Render text/image/button only; no navigation, pause control, or timer |
| HS-07 | Multiple slides and manual controls | Vitest user interaction changes visible content and indicator, wraps correctly, and follows configured links |
| HS-08 | Autoplay on/off, pause/resume, manual navigation | Fake-timer component tests prove configured timing and explicit pause persistence |
| HS-09 | Hover, keyboard focus, hidden document, reduced motion | Component/browser tests prove temporary pause and no automatic motion under either motion preference |
| HS-10 | Admin load, empty, validation, save failure | Admin page tests verify feedback, retained inputs, retry, and no duplicate submission |
| HS-11 | Desktop overlay and phone stacked layout | Browser checks at 375, 760, and 1440px, 200% zoom, no horizontal overflow or obscured controls |
| HS-12 | Broken image, restored media, hard-deleted media | Public UI safely removes broken item; backend re-evaluates media eligibility; usage count includes references |
| HS-13 | Wire and rolling deployment compatibility | Backend contract tests and frontend types agree on item keys, nullability, booleans, and numeric interval |
| HS-14 | Existing banner, services, other carousels | Existing regression tests remain green; shared hook consumers retain original behavior |

Use signed HTTP feature tests and `HomepageService` Section tests for backend behavior.
Use Vitest/Testing Library for mapper, public carousel, and admin workflows.
Use browser tests for actual responsive layout, keyboard operation, image failure, and reduced motion.
All tests must comply with `CONSTRAINTS.md`; no skips, suppressions, removed assertions, or lowered coverage thresholds.

## 9. Verification and delivery boundaries

Run focused tests for every slice, then the full backend/frontend suites, Pint, Larastan, frontend typecheck and lint.
Run the validation build, client-boundary and ISR-manifest checks; inspect bundle-budget impact.
Read the installed Next.js guides before application edits, as required by `frontend/AGENTS.md`.
Update `docs/ARCHITECTURE.md` when the new module and test seams are implemented.
Run one `graphify update .` after completed application changes, not for this documentation-only draft.

Existing unrelated working-tree changes must remain untouched.
Create a dedicated feature branch and a tracer-bullet implementation plan after this technical design is reviewed.
Implementation slices must each connect persistence, HTTP contract, admin behavior, and public output as applicable.
The user switches to the planner for upfront execution planning; do not spawn a planner subagent.

### Risks and assumptions for review

1. Proposed `admin_it` ownership excludes staff editing, intentionally matching adjacent admin modules until explicitly changed.
2. Proposed field limits, media formats, URL rules, interval defaults, and new admin route require technical review.
3. Overlay cropping can obscure image content; administrators should use landscape imagery without essential embedded text.
4. The existing rotation hook lacks pause and motion-preference controls. Do not reuse it without proving existing behavior remains intact.
5. Cache freshness remains governed by existing backend and frontend policies; test mutation invalidation without weakening signed reads.

## 10. Review checkpoint

The approved requirements are complete for this bounded feature. Technical assumptions are explicitly separated from user decisions.
This document requires user review before an implementation plan is authored or production code is changed.
