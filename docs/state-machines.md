# Implicit State Machines — Inventory and Decision

<!-- markdownlint-disable  -->

> Scope: the web-cms frontend (`frontend/src`) and backend (`backend/app`).
> Evidence is file:line from source reading; failure modes marked **[traced]**
> were followed through the code but not reproduced in a browser.

## 1. What was counted

A flow is an implicit state machine when its state lives in two or more
independent fields (`loading`, `saving`, `error`, `message`, `*Id`, `*Ref`) and
the legal combinations exist only in the developer's head. The test is simple:
can the UI hold a combination the product never intended?

## 2. Inventory

| # | Flow | Where | Representation | Reachable illegal state | Evidence |
|---|---|---|---|---|---|
| 1 | Editor document lifecycle | `components/cms/wp-editor/use-wp-editor-document.ts` | one exclusive `WpSaveState` enum (`idle/loading/dirty/saving/saved/error`) + separate `error` | `saving` or `error` silently clears `dirty`, so the beforeunload prompt and the dashboard nav guard disappear while unsaved work still exists; an edit during a save re-enables Save and starts a second PUT | `wp-editor-types.ts:3`, hook `:24,62-99` **[traced]** |
| 2 | Editor load vs. edit race | same hook | effect-local `mounted` flag only | a slow GET replaces text typed in the meantime and reports "Saved"; a save before the GET resolves POSTs a **new** record because `document.id` is still undefined | hook `:36-60,79-99` **[traced]** |
| 3 | Editor preview | same hook + `wp-preview-menu.tsx` | none (no busy, no error, no request identity) | repeated Preview on a new document launches overlapping creates; a preview rejection is an unhandled promise with no banner | hook `:114-118`, `wp-editor-screen.tsx:48` **[traced]** |
| 4 | Publication status | `wp-editor-types.ts:2,12-13`, `sidebar/status-panel.tsx` | `status` + `publishedAt` edited independently; topbar buttons override status | choose Scheduled + date, press "Publish" → persisted as published; scheduled + null date was storable and never became due — **fixed, see §4e** | `wp-publication.ts`, `NormalizesPublicationData.php:19-46` **[traced]** |
| 5 | Settings form | `hooks/use-settings-form.ts` | `loading` (derived from `settledKey`), `saving`, `message` (validation + success + failure in one string), `loadError` | no duplicate-submit guard, so a double click sends two PUTs; success vs failure is decided by comparing a copy string in the consumer — **fixed, see §4** | hook `:59-160`, `homepage-slider-settings.tsx:56-69` **[traced]** |
| 6 | Resource form | `hooks/use-resource-form.ts` | `loading`, `saving`, `error`, `submittingRef` | same machine as #5 with different field names and a ref guard the settings hook lacks — **fixed, see §4d** | hook `:55-140` **[traced]** |
| 7 | Resource actions | `hooks/use-resource-actions.ts` | `deleteTarget`, `deleting`, `duplicatingIds[]`, `restoringIds[]` | the same id can be pushed twice; both `finally` blocks filter it out, re-enabling the row while a request is still in flight; every rejection is swallowed with no banner — **fixed, see §4c** | hook `:38-101` **[traced]** |
| 8 | Paginated list | `hooks/use-paginated-list.ts` | `data`, `meta`, `error`, `request.key`, `settledKey`, debounced `searchInput` | `loading` is `settledKey !== refreshKey`; the machine works but the invariant is unstated and duplicated in #5 | hook `:64-85,128-157` |
| 9 | Auth session | `contexts/auth-context.tsx`, `lib/cms-admin/core.ts` | `user`, `isLoading`, `userRef`, CSRF promise cache | a network error during revalidation looked like "logged out" — **fixed, see §4h**; the CSRF cache outliving cookie validity — **fixed, see §4j** | `auth-session.ts`, `auth-context.tsx`, `core.ts` **[traced]** |
| 10 | Login form | `app/cms/login/page.tsx` | local submit/error flags + 419 recovery | 401 from `auth/password` does not clear identity | `login/page.tsx:17-84`, `lib/cms-admin/auth.ts:10-37` |
| 11 | Upload / attachment | `wp-attachment-insert-dialog.tsx`, `gallery-batch-editor.tsx`, `trash-grid.tsx`, `file-rename-modal.tsx`, `metadata-panel.tsx`, `rss-source-settings.tsx`, `wp-attachment-chip.tsx`, `file-replace-modal.tsx` | one `uploading`/`isSaving`/`pending` boolean per component, plus `pendingRequestId` | each component re-derived "can I start another?" — **all fixed, see §4f, §4i and §4k** | see files |
| 12 | Backend integration runs | `Services/Integrations/IntegrationRunCoordinator.php` | **explicit** constants + one coordinator + stale reconciliation | none found — this is the pattern the frontend should copy | `:20-60` |
| 13 | Backend untyped statuses | `integration_runs.status`, `import_runs.status`, `system_updates.status` | free-form `string` columns | any typo was a new state — **integration_runs and import_runs are enums now, see §4g**; `system_updates` stays free-form on purpose (its vocabulary already lives in `LifecycleStatus` and the updater contract reads a string) | migrations `2026_03_13_120300`, `2026_03_13_120400`, `2026_05_18_000001` |

Not yet inventoried in depth: public-page fetch/render states
(`app/(public)/**`, `components/public/**`) and the media/upload dialogs
beyond the flags listed in row 11.

## 3. The decision

**Separate the axes; give each flow one named transition function; test the
transitions, not the booleans.**

The root defect in rows 1, 5, and 6 is the same: one exclusive slot carries
*activity*, *dirtiness*, and *outcome*. No amount of guard code fixes that,
because the type cannot represent "saving **and** dirty", which is exactly the
state in which unsaved work must stay protected.

Adopted rules:

1. **Orthogonal facts get orthogonal fields.** Activity (`idle | loading |
   saving`), dirtiness (`boolean`), and outcome (`error: string | null`) are
   separate. Derived projections (`wpSaveStateFor`) exist only for rendering.
2. **One pure transition function per flow.** `transition(state, event)` returns
   the next state and ignores illegal events, so re-entrancy is impossible by
   construction instead of by `*Ref` workarounds.
3. **Revisions beat timing.** Every local edit bumps a revision; an in-flight
   response that returns with a stale revision does not overwrite the buffer.
4. **Stale work never navigates.** Async continuations check a mounted ref
   before `router.replace`.
5. **Tests assert transitions.** The new suites drive deferred promises and
   assert the resulting state, not internal call counts.

Why this and not a state library: the repo has no reducer, no store, and no
query cache (`StateConventions` scan); adding XState/Zustand for this would be
a new dependency and a second convention. A pure function plus one `useRef`
mirror is the boring version of the same idea and stays testable without React.

## 4. What changed now

`components/cms/wp-editor/wp-editor-lifecycle.ts` (new) — explicit machine and
`wpSaveStateFor` projection.

`use-wp-editor-document.ts` — rebuilt on the machine:

| Before | After |
|---|---|
| `saveState` enum conflated activity, dirtiness, outcome | `activity` + `dirty` + `error`, projected back to `saveState` for existing consumers |
| entering `saving`/`error` cleared the nav guard and beforeunload | `dirty` is independent; the guard survives a save and a failed save |
| an edit during a save re-enabled Save and raced a second PUT | concurrent `save()` calls coalesce onto the in-flight promise |
| a slow GET replaced text typed meanwhile | stale load merges the edited fields over the server snapshot and keeps the record id |
| a save response replaced newer local text | a superseded response keeps local text and only adopts the created id |
| a late save navigated after leaving the editor | `router.replace` runs only while mounted |
| saving before the record loaded POSTed a duplicate | `save()` rejects with "Dokumen masih dimuat." |
| preview rejections were unhandled and silent | preview records the failure on the machine, so the banner shows |

New tests: `wp-editor-lifecycle.test.ts` (8), `use-wp-editor-document.test.tsx`
(8). Full frontend suite: 1864 passing.

### 4b. Settings form write lifecycle

`lib/async-action.ts` (new) — `idle | pending | succeeded | failed{message}` with
`start` illegal while `pending`. `hooks/use-async-action.ts` (new) exposes it
with a synchronous guard: `start()` returns whether the action began, so the
caller returns before firing a request.

`use-settings-form.ts` — `saving` and `message` are now derived from the
machine, and `save()` starts with `if (!startSave()) return`. A double click in
the same tick fires **one** PUT instead of two. The hook also exposes
`status`, so callers stop comparing message copy.

`homepage-slider-settings.tsx` — the local `savingRef` and the
`message === SUCCESS_MESSAGE` check are gone; the component reads `saving` and
`status`.

Observable behavior is otherwise unchanged: the success banner still persists
until the next save starts, validation still surfaces as the banner message,
and a failed load still blocks saving. Tests: `async-action.test.ts` (6) and
two new cases in `use-settings-form.test.ts`.

### 4c. Resource actions

`use-resource-actions.ts` — in-flight rows are a `Set<number>` per action
behind a ref guard, so:

- a second click on a row whose request is already running is a no-op,
- two different rows can be busy at once, and one finishing cannot re-enable
  the other (the old array filter removed every entry for the id),
- a rejection is stored in `error` instead of being swallowed.

`resource-delete-dialog.tsx` gained an optional `error` prop rendered above the
footer: the list banner sits behind the modal, so a failed delete would
otherwise have no visible surface. While the dialog is open the list shell
banner is suppressed, so the failure is not shown twice; cancelling the dialog
clears the message so a dismissed failure does not reappear on the list.

The API now exposes `duplicatingIds` / `restoringIds` as `ReadonlySet<number>`;
`pages/page.tsx` and `posts/page.tsx` read `.has(id)` and pass
`actions.error` to the dialog (and to the shell banner when no dialog is open).
Tests: three cases in `use-resource-actions.test.ts` and two in
`resource-delete-dialog.test.tsx`.

### 4d. Resource form write lifecycle

`use-resource-form.ts` now runs its submit through `useAsyncAction` too, so
`submittingRef` is gone and the repo has one guard instead of two.

This hook has three error writers — the loader, client-side validation through
`setError`, and the save transition — so `error` is `formError ?? machine
message`. `formError` wins, which keeps a validation message from being hidden
behind a stale save failure. `setError(null)` resets the machine only when it
is `failed`: resetting mid-flight would re-open the guard while a request is
still running, so that path is refused and pinned by a test.

Existing behavior is unchanged: create mode still submits immediately (the
machine's `start` admits `idle`), a failed load still does not block saving,
and navigation still happens only while mounted. Tests: two new cases in
`use-resource-form.test.ts` (13 total).

### 4e. Publication status

`wp-publication.ts` states the pair rules in one place:

- `publicationProblem({status, publishedAt})` — the only illegal pair is
  `scheduled` without a date. The publishing command promotes rows whose date
  has passed and ignores the rest, so such a row would stay "scheduled" forever
  and never reach the public site.
- `primarySaveStatus(status)` — a draft publishes; a scheduled or published
  record keeps its status. The topbar used to pass `"published"` on every
  click, so a status picked in the sidebar was overwritten and Scheduled could
  never be saved at all.
- `primarySaveLabel(status)` — Publish / Jadwalkan / Update.

The editor refuses the illegal pair before sending (`useWpEditorDocument.save`
returns a rejected promise and writes the reason into the lifecycle error), the
topbar disables the primary action with that reason as its `title`, and the
status panel prints it under the date field.

`normalizePublicationData` owns the server half of the same matrix:

- the **effective** status is `input ?? stored`, so a PATCH that only touches
  `published_at` still obeys the rule of the status the row keeps;
- `scheduled` resolves the date from the stored row and then throws a 422
  `published_at` error when it is still missing — repairing it to `now()` would
  silently turn "schedule" into "publish now";
- `published` clamps a future date to `now()`. `scopePublished()` hides future
  dates, so keeping the planned date would leave a row that reads "published"
  in the CMS and never appears on the public site;
- `draft` clears the date.

Pages are posts with `post_type=page` served by the same controller, so one
rule set covers both. Tests: `wp-publication.test.ts` (8), three cases in
`use-wp-editor-document.test.tsx`, and six in `WpEditorPublishFlowTest.php`.

### 4f. Upload dialogs

`wp-attachment-insert-dialog.tsx` and `gallery-batch-editor.tsx` replaced their
`uploading` boolean and `error` string with `useAsyncAction`:

- `start()` is the synchronous guard, so a second submit in the same task (two
  clicks before React re-renders the disabled button) sends nothing;
- `uploading` is `status === "pending"` and `error` is the `failed` message, so
  a stuck spinner is not reachable — every path ends in `succeed` or `fail`;
- pre-flight validation (`fail("Judul harus diisi")`) uses the same channel, so
  a validation message and a request failure render in the same place.

Test: `gallery-batch-editor.test.tsx` dispatches two clicks in one task and
asserts one batch request; removing the guard makes it fail with two calls.

### 4g. Backend run statuses

`integration_runs.status` and `import_runs.status` are now backed enums
(`App\Enums\IntegrationRunStatus`, `App\Enums\ImportRunStatus`) cast on the
models, so every read yields a typed case and every write accepts a case or the
raw string:

- `IntegrationRunCoordinator` lost its four string constants; it writes and
  compares enum cases (queries bind `->value`);
- `WordPressRestImporter` writes cases instead of literals;
- `ImportWordPressRestContent` compares cases, and the Filament health widget
  interpolates `->value`.

The DB column stays `string`, so existing rows and the JSON shape are
unchanged — the API still serializes `"status": "success"`.

Both models declare the map as a `$casts` property rather than the newer
`casts()` method: Larastan 3.9 resolves scalar casts from the method but not
enum casts, so a method-form map leaves `$run->status` typed `string` and any
`->value` access fails analysis. The property form keeps runtime and static
types in agreement.

`system_updates.status` is deliberately left free-form: its vocabulary already
lives in `WebCms\Updater\V2\LifecycleStatus` (21 cases plus the
operator/terminal sets), the column's docblock says legacy statuses remain
valid, and the updater contract exposes `status(): string`. Casting it would
break that contract for no typing gain.

Tests: the five suites that read run statuses now compare enum cases
(`IntegrationRunCoordinatorTest` ×2, `SippScheduleSyncEndpointTest`,
`SippPushImportReconciliationTest`, `SippRollingSyncTest`); removing the cast
turns 8 of them red.

### 4h. Auth session

`contexts/auth-session.ts` states the four states the shell actually needs:

| Status | Meaning | Shell |
|---|---|---|
| `checking` | a read is in flight | loading screen |
| `authenticated` | the backend returned a user | dashboard |
| `anonymous` | the backend answered "no session" | redirect to login |
| `unavailable` | the read failed (network, 5xx) — says nothing about the session | retry screen |

The rule that matters: `checkFailed` keeps a known session, and only
`checkReturnedAnonymous` may clear one. A silent recheck of a known session
does not flip to `checking`, so a tab return never flashes the loader.

`AuthProvider` keeps the same public shape (`user`, `isAuthenticated`,
`isLoading`, `hasRole`, …) and adds `sessionStatus` and `retrySessionCheck`, so
no consumer changed. `dashboard/layout.tsx` now redirects only when the status
is not `unavailable`, and renders a "Tidak dapat memverifikasi sesi" screen with
a retry button otherwise — a backend outage no longer throws away a session
that is probably still valid.

Note the server gate: `src/proxy.ts` redirects `/cms/dashboard/*` to login when
the session cookie is missing, so the client state only governs the case where
a cookie exists but the backend cannot be reached.

Tests: `auth-session.test.ts` (9), one retry case in `auth-context.test.tsx`,
two in `dashboard/layout.test.tsx`. Removing the `unavailable` guard from the
redirect, or making `checkFailed` always clear the user, turns them red.

### 4i. Remaining one-flag components

Five more components now run their write through `useAsyncAction`, so `start()`
is the only guard in the repo:

| Component | Before | After |
|---|---|---|
| `trash-grid.tsx` | `isDeleting` boolean, toast-only outcome | `pending` + `succeed`/`fail`; a double confirm sends one purge |
| `file-rename-modal.tsx` | `isSaving` boolean | machine; a double click sends one rename |
| `metadata-panel.tsx` | `isSaving` boolean | machine; one metadata write |
| `rss-source-settings.tsx` | `saving` + `saved` + `error` | one machine projected three ways; editing still clears the confirmation but keeps a failure message |
| `wp-attachment-chip.tsx` | `pending` + `error` | one machine; the fetch and the pdf.js renderer report through the same failed state |

`file-replace-modal.tsx` is deliberately left alone: `pendingRequestId` is a
request identity, not a boolean. Its `finally` only unlocks the dialog when the
settling request is still the newest one, which a start/pending machine cannot
express.

Tests: one double-click case each in `trash-grid.test.tsx` and
`rss-source-settings.test.tsx`; removing the `if (!start()) return` guard makes
both fail with two requests.

### 4j. CSRF readiness

`ensureCsrfToken()` cached one bootstrap promise for the life of the module, so
a token that expired with its cookie stayed cached and every later write
answered 419. Two rules now tie the cache to the cookie:

- the cache is dropped when the `XSRF-TOKEN` cookie is gone (expired, cleared
  by the browser, or rotated by another tab), so the next write bootstraps
  again. On the server the cookie cannot be read, so the cache is kept;
- `throwAdminApiError` clears the cache on a 419 — one chokepoint shared by
  `adminRequest`, `adminFormRequest`, and `adminBlobRequest` — so a stale token
  costs one failed write, not every write after it.

Tests: two cases in `core.test.ts` (cookie gone, and 419 recovery); removing
either rule makes both fail with one bootstrap instead of two.

### 4k. Replace-file failure surface

`file-replace-modal.tsx` keeps its request-identity machine — `pendingRequestId`
is what lets a superseded request avoid unlocking a dialog it no longer owns.
What it lacked was an outcome: a rejected `replaceMediaFile` reached
`console.error` only, so the dialog re-enabled with no explanation and the
operator could not tell a rejected file from a slow one.

The failure now renders above the footer (`role="alert"`), the dialog stays
open with the same pick so a retry costs one click, and a superseded request is
refused the write (`requestId.current !== activeRequest`) so it cannot paint a
dialog that replaced it. Picking another file or closing clears the message.

Tests: two cases in `file-replace-modal.test.tsx` (message shown and dialog
usable; message cleared on a new pick). Removing the `setError` call makes both
fail.

### 6l. Status page refresh

`/status` sets `revalidate = 30` and tells the reader "Data diperbarui setiap
30 detik". ISR refreshes what the *next* request receives; a reader who leaves
the tab open saw numbers frozen at load time while the page promised
otherwise.

`components/status-auto-refresh.tsx` re-requests the server render on the same
30-second cadence, so the sentence is true. Two deliberate limits: a hidden
tab is skipped (nobody is reading it, and a court site should not poll for
background tabs), and returning to the tab refreshes immediately so the reader
never resumes on stale numbers.

Verified in a real browser against a throwaway probe page with a 1.5 s
interval: the server-rendered timestamp changed (`01:39:34.587Z` ->
`01:39:37.591Z`) while `window.__noReload` survived, so it is an RSC refresh
and not a page reload, and the URL did not change. Four unit cases in
`status-auto-refresh.test.tsx`, each proven load-bearing by deleting the
visibility gate, the `visibilitychange` listener, and the interval cleanup in
turn.

### 6m. Gallery tabs narrow the collection, not the page

The gallery is one mixed, paginated collection. Its tabs were client state
filtering `data.items` — the twelve items of whatever page the reader was on —
and counting the same slice. Two lies followed: "Belum ada foto dalam galeri."
could mean "no photos on this page", and the tab badges changed as the reader
paged.

Now the tab is a link (`?type=photo|video`) and the server narrows the
collection before pagination:

- `GalleryController::__invoke` accepts `type`, applies it to the query, and
  returns `counts` computed over the whole public scope. The cache key includes
  the type — without it the unfiltered read answers the filtered one.
- `parseGalleryType` in `lib/public-page.ts` maps anything unrecognised to
  `all`, so a stale bookmark degrades instead of 404-ing.
- `GalleryViewer` renders the tabs as links with `aria-current="page"`; the
  client-side `isVideo` filter and its counts are gone.
- Pagination carries the active tab (`pageHref(..., { type })`), and the
  past-the-end redirect keeps it too.
- Empty copy is per tab and now true: `Semua` / `Foto` / `Video` each say what
  is missing from the collection.

The partition has one definition, `GalleryItem::scopeOfType()`, read by both the
listing query and the counts — a count that re-derived "video" as "not image"
would advertise items the video tab's own filter can never show, which is the
same class of lie this section is about. `scopePublic()` is applied to the
counts as well, so unpublished and future-dated rows cannot inflate a badge.

Backend tests in `tests/Feature/Api/V1/Public/GalleryFilterTest.php` (9) pin the
filter, both video media types, collection-wide counts on a page that does not
hold them, filtering before pagination, the unknown-type fallback, per-type
cache entries, that `counts.all` equals the unfiltered `total`, that each tab's
badge equals the number of items paging through that tab yields, and that
unpublished/inactive rows stay out of the counts. Mutations: dropping the type
from the cache key turned 2 red, dropping the `where` clauses turned 5 red, and
dropping `public()` from the counts turned 1 red. One mutation is *not*
observable: replacing the video partition with `media_type != 'image'` stays
green, because the column's enum has exactly three values today. That change is
therefore structural — it stops the drift before a fourth media type exists —
and is not claimed as covered. Frontend: 4 page cases in
`galeri/page.test.tsx`, 3 tab/count/empty cases in `gallery-viewer.test.tsx`, 3
pagination cases in `gallery-screen.test.tsx`, 2 `parseGalleryType` cases.

Verified end to end in Chromium against a local sqlite backend seeded with 13
photos and 3 videos (2 uploads, 1 embed): `/galeri` rendered 12 cards with
badges `Semua 16 · Foto 13 · Video 3`; clicking **Video** moved to
`/galeri?type=video` and rendered exactly `Video 2, Embed, Video 1`; clicking
**Foto** gave `/galeri?type=photo` with 12 cards and the same collection-wide
badges. Deactivating the videos then loading `?type=video` produced "Belum ada
video dalam galeri." with a `0` badge — the case the old code got wrong.

### 6n. Slider memory and the blocker that outlived the slides

Two small leaks in the homepage slider, both of the same shape: state that
remembered something the props no longer said.

`activeId` was only reset when *no* usable slide remained. If the remembered
slide left a non-empty collection — removed upstream, or its image failed —
the render clamped to the first survivor but the memory stayed on the absent
id, so the same slide coming back became active again without a click.
`activeId` now moves to the first survivor as soon as it is missing from
`usableItems`, so the reader keeps looking at the slide they were shown and a
refetch cannot yank the view. `hovering` and `focusWithin` had the same
problem one layer down: the slider unmounts its own markup while
`useHomepageSliderPlayback` stays mounted, so no `mouseleave` or `blur` ever
arrives and a blocker set just before the slides vanished kept autoplay off for
the rest of the page's life. The hook now clears both while `count < 2`.

Both resets run during render, guarded by an actual change, so they settle on
the next pass instead of looping — the pattern the slider already used.

One existing test pinned the old behaviour's side effect ("the removed active
identity normalizes onto the first survivor" after a reorder showed a
*different* slide than the reader was on); it now asserts that the reader stays
on their slide. Mutations: deleting the `activeId` clamp turns 2 tests red,
deleting the blocker reset turns 1 red. Suite: 1856 passing.

### 6o. Selections remember an identity, not a copy

Three dialogs stored a *copy* of the thing they were opened for, so a payload
refresh underneath them kept rendering the old item: `MediaGallery`
(`news-detail-screen.tsx`), `GalleryViewer` (`gallery-viewer.tsx`) and
`MaklumatLightbox` (`maklumat-lightbox.tsx`).

Each now stores the selection's identity and derives the object from current
props on every render:

| Component | Stored | Derived |
|---|---|---|
| `MediaGallery` | `type|src` (or `video_embed|embedUrl`) | dialog payload |
| `GalleryViewer` | `mediaType|title|videoSrc` | the item, and its source |
| `MaklumatLightbox` | the asset's `id` | the asset |

Two consequences, both deliberate: an item that leaves the payload closes the
dialog instead of showing something the page can no longer vouch for, and an
item whose identity changed (a re-uploaded source) closes it too rather than
playing a URL that no longer exists. A refresh that returns the same data
leaves the dialog open.

`GalleryViewer` also keyed its playback failure to the source
(`failedSrc === videoSrc`), so a replaced video cannot inherit the previous
one's error.

Mutations, each turning its own cases red: restoring the snapshot in the
lightbox reddens 2, in the gallery viewer 2, in the media gallery 1. Suite:
1864 passing.

## 5. Adoption map

Every item from the original inventory has landed:

| Inventory row | Where the fix is described |
|---|---|
| 1–3 Editor lifecycle, load race, preview | §4 |
| 4 Publication status | §4e |
| 5–7 Settings form, resource form, resource actions | §4b, §4d, §4c |
| 9 Auth session and CSRF readiness | §4h, §4j |
| 11 Upload dialogs and one-flag components | §4f, §4i, §4k |
| 13 Backend run statuses | §4g |

The public site is inventoried in §6.

## 6. Public site inventory

Read-only inventory of `src/app/(public)/**` and `src/components/public/**`.
Nothing in this section has been changed; it records what exists, what is
reachable, and what is deliberately not a defect.

### 6a. Rendering model — why there is so little client state

| Layer | Fact | Evidence |
|---|---|---|
| Route config | the public layout exports `revalidate = 60`; the transport bypasses Next's fetch cache and owns retries itself | `app/(public)/layout.tsx:5-11`, `lib/cms-transport.ts:4-12` |
| Listing routes | nine categories share one server factory that reads `searchParams` and calls `getPosts` | `_shared/create-post-listing-page.tsx:32-58` |
| Detail routes | nine slug routes share one server factory, `generateStaticParams: () => []`, on-demand ISR | `_shared/create-post-detail-page.tsx:17-85` |
| Dynamic routes | schedule, search, and both previews are `force-dynamic` | `jadwal-sidang/page.tsx:6`, `pencarian/page.tsx:6`, `preview/posts/[id]/page.tsx:8` |

Pagination, filters, and detail content are therefore **server request inputs**,
not React state. Twenty-three screen modules are client components, but only
seven hold state, and most of that is dialog selection.

### 6b. Client state that exists

| Component | State | Anchors |
|---|---|---|
| `home-statistics.tsx` | `boot`, `view: StatisticsView`, `category`, `requestSeq`, `abortRef`, `manuallySelected` | `:120-131` |
| `homepage-slider.tsx` | `activeId`, `announcing`, `failedIdentities` | `:42-46` |
| `news-detail-screen.tsx` | `activeMedia` (video/pdf snapshot) | `:29` |
| `gallery-viewer.tsx` | `activeTab`, `activeVideo`, `videoFailed` | `:11-26` |
| `schedule-card-list.tsx` | per-card `open` | `:56` |
| `maklumat-lightbox.tsx` | `active` asset snapshot | `:58` |
| `service-tile.tsx` / `supporting.tsx` | failed-image URL / boolean | `service-tile.tsx:12-13`, `supporting.tsx:135` |

### 6c. Two reference implementations

Both already model their lifecycle explicitly and should be copied, not
rewritten:

- **`StatisticsView`** is a discriminated union (`ready | empty | loading |
  error`) with a request sequence guard and an abort controller
  (`home-statistics.tsx:60-64,134-166`). Loading and error are not
  simultaneously representable.
- **`useHomepageSliderPlayback`** derives one `running` flag from every
  independent gate (motion preference, site preference, visibility, hover,
  focus, explicit pause) and owns a single interval
  (`use-homepage-slider-playback.ts:110-154`).

### 6d. Findings, ranked

Severity is about user-visible harm, not code size.

| # | Finding | Reachable when | Evidence |
|---|---|---|---|
| ~~P1~~ | ~~Schedule hides its own recovery on an empty page~~ — **fixed, see §6g** | any `?page=` beyond the last page | `schedule-screen.tsx:41-75` **[traced]** |
| ~~P1~~ | ~~Public page numbers are unbounded~~ — **fixed, see §6g** | hand-edited URL, stale bookmark, shrinking content | `create-post-listing-page.tsx:39`, `galeri/page.tsx:11`, `jadwal-sidang/page.tsx:16-19` **[traced]** |
| ~~P1~~ | ~~The sidebar innovation banner autoplays with no gates~~ — **fixed, see §6h** | two or more banners configured | `innovation-banner-slider.tsx`, `use-rotating-index.ts` **[traced]** |
| ~~P1~~ | ~~Desktop dropdown visibility and accessibility disagree~~ — **fixed, see §6i** | any desktop hover on a nav item with children | `app/globals.css`, `nav-shared.tsx` **[traced]** |
| ~~P2~~ | ~~The translator's provider script load has no deadline~~ — **fixed, see §6j** | provider script never settles | `lib/gtranslate-runtime.ts` **[traced]** |
| ~~P2~~ | ~~Statistics ignores refreshed server props~~ — **fixed, see §6j** | RSC refresh without a remount | `home-statistics.tsx` **[traced]** |
| ~~P2~~ | ~~The statistics browser fetch has no deadline~~ — **fixed, see §6k** | a request that never settles | `home-statistics.tsx` **[traced]** |
| ~~P2~~ | ~~Mobile drawer: the route-close runs after `import("react-dom")` with no cancellation, and `mobileOpen` survives a resize to desktop~~ — **fixed, see §6k** | slow first import; resize while open | `chrome/mobile-nav.tsx` **[traced]** |
| ~~P3~~ | ~~Slider `activeId` may point outside `usableItems` and resurrect later; `hovering`/`focusWithin` survive the section rendering `null` because the hook stays mounted~~ — **fixed, see §6n** | selected slide removed then restored; hover then empty then restore | `homepage-slider.tsx:42-67`, `use-homepage-slider-playback.ts:127-129` **[traced]** |
| ~~P3~~ | ~~Gallery tab filters only the current page slice, and its counts are page-local, so "Belum ada foto dalam galeri" can mean "not on this page"~~ — **fixed, see §6m** | photo tab on a video-only page | `gallery-viewer.tsx:28-39,71-76` **[traced]** |
| ~~P3~~ | ~~Detail and lightbox selections are prop snapshots: `activeMedia`, `activeVideo`, `active` keep an old item when props change under a preserved instance~~ — **fixed, see §6o** | props refresh while a dialog is open | `news-detail-screen.tsx:29`, `gallery-viewer.tsx:25`, `maklumat-lightbox.tsx:58` **[traced]** |
| ~~P3~~ | ~~`/status` says "Data diperbarui setiap 30 detik" but only sets server ISR; an open page never refreshes itself~~ — **fixed, see §6l** | reading the page for over 30 s | `status/page.tsx:182-185` **[traced]** |
| ~~P3~~ | ~~A pending hover-open timer is not cancelled by Escape or an outside close~~ — **fixed, see §6i** | hover then Escape within 100 ms | `chrome/nav-shared.tsx` **[traced]** |

### 6e. Verified as not defects

Recorded so they are not re-opened as findings:

- statistics `loading` + `error` together, stale-response overwrite, empty shown
  as zero, and orphaned category tabs are all unreachable through the union and
  the sequence guard (`home-statistics.tsx:60-64,134-166`);
- a changed preview proof already remounts the article through
  `previewProofKey` (`news-detail-screen.tsx:143-145,182`);
- PDF page navigation is guarded by pending/bounds checks
  (`lib/attachment.ts:448-484`);
- `ServiceTile`'s two failure flags track two independent images, so both being
  set is a valid state, not an illegal one (`service-tile.tsx:12-13`);
- `/status` has no polling client at all (`status/page.tsx:16-64`);
- the public server reads already have a bounded retry policy — only the
  browser leg and the separate status fetch lack a deadline
  (`lib/cms-transport.ts:428-524` vs `lib/cms-browser-client.ts:28-43`);
- there is no public copy of `usePaginatedList`; the CMS hook is a different
  architecture and is not a drop-in for an SSR listing.

### 6f. Proposed order

1. ~~Page validity as one shared invariant~~ — **done, see §6g**.
2. ~~Give the innovation banner the same gates the main slider already has~~
   — **done, see §6h**.
3. ~~Reconcile dropdown visibility: make one owner (state) drive both the panel
   and `aria-expanded`~~ — **done, see §6i**.
4. ~~Bound the translator script load, then adopt refreshed statistics props~~
   — **done, see §6j**. ~~Remaining P2: the statistics browser fetch deadline
   and the mobile drawer's uncancelled route-close~~ — **done, see §6k**.

### 6g. Page validity

`lib/public-page.ts` states the page contract once:

- `parsePageParam` — a positive integer or page 1. `?page=abc`, `0`, `-4`, and
  `2.5` all become 1; a repeated param takes the first value.
- `isPastLastPage` / `clampPage` / `lastUsablePage` — the backend's `last_page`
  is the ceiling, and an empty collection is still one page.
- `pageHref` — canonical URL for a page, keeping the filters that belong in the
  URL and omitting `page=1`, matching the pagination links.

The three server routes now fetch the requested page, then `redirect()` to the
clamped URL when it is past the end: listing
(`_shared/create-post-listing-page.tsx:47-54`), gallery (`galeri/page.tsx:14-21`),
and schedule (`jadwal-sidang/page.tsx:20-31`, preserving `date`/`keyword`).
A reader following a stale bookmark or a hand-edited URL therefore lands on a
page that has rows, and the URL stays honest. `redirect()` from a server page
was verified to emit a 307 with the target `Location`.

`schedule-screen.tsx` also stopped nesting its pagination inside
`items.length > 0`: an empty slice now still renders Previous/Next when
`lastPage > 1`, so the count line and the body cannot disagree without a way
out.

Tests: `public-page.test.ts` (15), three cases each in
`create-post-listing-page.test.tsx` and `jadwal-sidang/page.test.tsx`, and
`schedule-screen.test.tsx` (3).
Removing the redirect or re-nesting the pagination makes them fail.

### 6h. Gated autoplay for the banner carousels

The two carousels that autoplayed — the sidebar innovation banner (4.8 s) and
`application-carousel` (5.5 s) — started an interval from `intervalMs` and item
count alone, so they kept rotating in a hidden tab, while hovered or focused,
and under `prefers-reduced-motion`.

Two changes, no new policy code:

- `useRotatingIndex` lost its `intervalMs` parameter. It is now index selection
  only; its remaining callers (personnel, YouTube) were already manual, and a
  future caller cannot reintroduce an ungated timer by passing an interval —
  the type error forces the decision.
- both carousels now own their index and take the timer from
  `useHomepageSliderPlayback`, the same governor the main homepage slider uses.
  They also gained its section handlers (hover/focus pause) and a
  Jeda/Lanjutkan control, and manual navigation pauses playback so autoplay
  never overrides a banner the operator picked.

`application-carousel.tsx` is not imported anywhere — it is dead code that was
fixed rather than deleted so the build stays green; removing it is a separate
call.

Tests: four cases in `innovation-banner-slider.test.tsx` (rotation on interval,
no rotation under reduced motion, hover pause and resume, manual pause and
explicit resume). Removing `!systemReduce`, `!hovering`, or `!explicitPaused`
from the governor turns the matching test red.

### 6i. One owner for the nav dropdown

The desktop panel had two owners: CSS revealed it on `:hover` while React state
drove `aria-expanded`. During the 100 ms hover-intent delay the panel was
visible but announced collapsed, and Escape with the pointer still inside
closed the state without hiding the panel.

- `globals.css` now reveals `.nav-dropdown` only through `.nav-item--open`, the
  same state `aria-expanded` reports. The comment records why `:hover` and
  `:focus-within` must not do it.
- the pending hover-open timer moved into a ref (`openTimerRef`), so Escape,
  an outside click, and a toggle-close cancel it. Before, a scheduled open
  could land after the operator dismissed the panel.

Hover still opens the panel, now after the intent delay instead of instantly —
that delay was already the design; only the CSS shortcut that bypassed it is
gone.

Verified in Chromium against real computed styles: closed `display: none`;
during the intent delay `aria-expanded="false"` **and** `display: none`; after
the delay both true/`block`; Escape while hovering returns both to
false/`none`.

Tests: three cases in `nav-shared.test.tsx` (state-driven hover open, Escape
cancels the pending open, outside click cancels it) and one contract assertion
in `globals.css.contract.test.ts` (no `:hover`/`:focus-within` reveal).
Restoring the `:hover` selector, or dropping either `clearOpenTimer()` call,
turns the matching test red.

### 6j. Translator script deadline and statistics prop adoption

**Provider script.** `loadProviderScript` settled only on the script's `load`
or `error` event. A request that is blocked without an error (offline, an
extension, a stalled CDN) fires neither, so the promise stayed pending, the
caller's `busyRef` stayed locked, and the language control sat disabled with
`aria-busy` for the life of the page. The load now has a `scriptTimeoutMs`
(15 s default, injectable for tests): on expiry the dead `<script>` is removed
so a retry can inject a fresh one, and the caller's existing rejection path
falls back to Indonesian.

**Statistics.** `boot` and `view` were `useState` initializers, so a refreshed
ISR payload reaching an already-mounted widget was neither adopted nor fetched.
The view is now resolved during render from the current props; only the
missing-payload case needs a request, and `fetched` records the `seq` and
signature it was fetched for:

- props changed → `fetched.signature !== signature` → the render resolves from
  props, so a new payload wins immediately with no fetch;
- same props → the fetched view is kept, so a parent rebuilding an equal
  `groups` object neither re-adopts nor refetches;
- the request that is still current *and* matches the signature → no refetch;
- month rollover (`periodNow` moves on focus) → signature changes → refetch,
  otherwise the new period would sit on its loading placeholder forever;
- an aborted request (unmount, StrictMode's double effect) bumps `requestSeq`,
  so the seq clause re-arms instead of stranding the widget;
- a response that lands after fresher props arrived is stored under its own
  signature and therefore ignored by the render — no abort is needed for that,
  the guard is structural.

`manuallySelected` became state (`manual`) because it is now read during
render, and the rendered category is derived from the reader's preference
instead of being written back from an effect — a refreshed payload can no
longer leave the panel pointing at a case type it no longer has.

Tests: two in `gtranslate-runtime.test.ts` (timeout rejects and removes the
dead element; a load clears the deadline so nothing late fires) and five in
`home-statistics.test.tsx` (refreshed payload adopted without a fetch, equal
rebuilt payload keeps the fetched period, late response cannot overwrite
fresher props, month rollover refetches, StrictMode still completes its
fetch). Dropping the deadline, the signature clause, or
the render-time resolution turns the matching test red.

### 6k. Fetch deadline and drawer route ownership

**Statistics fetch.** Loading could only end on resolve or reject, and the retry
button exists only in the error state — so a request that never settles
(stalled connection, a proxy dropping the response) left the panel on its
loading placeholder for good. `fetchCaseStatistics` now wires the caller's
signal and a 15 s deadline into one internal controller (no `AbortSignal.any`,
which not every target browser has), and clears both in `finally`. A timeout
becomes an ordinary rejection, so the existing error state and retry button
appear.

**Mobile drawer.** The route-close ran inside `import("react-dom")` +
`flushSync` with no cancellation: the close was not synchronous at all, and a
slow chunk could close a drawer the reader opened on the next page. The drawer's
state now carries the pathname it was opened on, so a navigation closes it
during render — no effect, no dynamic import, no race — and a drawer closed by
navigating away cannot reopen on the way back.

The hamburger is the only pointer-accessible control that closes the drawer, and
CSS hides it once the desktop nav fits — at **two different widths**:
`globals.css` hides it above 1279px for a bare header, but above 1399px inside
`.public-shell`, which is where this header actually lives. A single hardcoded
breakpoint therefore cannot be right: at 1280–1399 the first attempt's
`(min-width: 1280px)` query already matched at mount, so widening to 1400 fired
no change event and the drawer stayed open over the desktop nav with `main`
inert. The drawer now closes when the button stops being rendered: a `resize`
listener (registered only while open) reads `getComputedStyle(button).display`
and closes on `none`. The invariant is "close when the control to reopen it is
gone", so no breakpoint is duplicated in JavaScript.

Measured in Chromium inside `.public-shell`: hamburger `flex` at 320/768/769/
900/901/1279/1280/1399 and `none` at 1400/1600. Opening the drawer at 1300 and at
1399 and widening to 1400 closed it and un-inerted `main` in both cases — the
1300 case being exactly the band the hardcoded query missed. A route change in
the same probe closed the drawer in the same commit.

Tests: `mobile-nav.test.tsx` (3 cases: same-commit route close, no reopen on the
way back, desktop crossing closes and un-inerts) and one case in
`home-statistics.test.tsx` (a never-settling request ends in the error state
with a retry). Removing the pathname comparison, the computed-display check, or the
deadline turns the matching test red.
