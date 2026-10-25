# Homepage Role Model & Change Agents — Design

**Status:** Approved for design; awaiting document review
**Date:** 2026-10-19

## Goal

Add a maintainable homepage widget for one Role Model and an ordered list of
Change Agents. Administrators manage portraits and profile details through the
existing Maklumat Pelayanan settings screen. The public homepage presents two
separate profile cards between Surveys and Ucapan Terkini.

## User-Visible Behavior

- The Role Model card displays one portrait, name, position, and free-text period.
- The Change Agents card displays one profile at a time from an ordered list.
- With multiple Change Agents, the card rotates automatically every eight
  seconds and provides previous/next controls and a position indicator.
- Rotation pauses while the card is hovered, focused, or the document is hidden.
  `prefers-reduced-motion: reduce` disables automatic rotation; manual controls
  remain available.
- With one Change Agent, the profile remains static and the arrows and position
  indicator are omitted.
- Place the Role Model and Change Agents cards after the Surveys widget and
  before Ucapan Terkini in the homepage Sidebar.
- Omit each card when its corresponding profile data is incomplete. If neither
  profile set is publishable, render no leadership widget.
- Profile text and public portrait URLs remain part of the normal public page
  content and may be translated by the separately configured public translation
  widget.

## Administrator Behavior

- Extend the existing `/cms/dashboard/maklumat-pelayanan` screen. Keep its
  existing `admin_it` authorization boundary; do not create a new CMS route or
  weaken role permissions.
- Provide one Role Model form and a repeatable Change Agents list. Administrators
  can add, edit, remove, and reorder Change Agents; list order is carousel order.
- Each profile has a portrait upload, name, position, and free-text period, such
  as `2025–2026`.
- Show a local image preview immediately after file selection. Store only the
  final server URL/path in settings; never persist a `blob:` preview URL.
- Require complete fields before a profile is considered publishable. An
  incomplete profile can remain in the admin draft form, but does not appear on
  the public homepage.
- Upload failures keep the previously saved portrait and show actionable error
  feedback. Saving remains disabled while uploads are pending.

## Data and API Design

Reuse the existing public `Setting` map and authenticated admin settings API;
do not add a table, endpoint, or wire envelope.

Add two public setting keys:

```json
{
  "homepage_role_model": {
    "name": "",
    "position": "",
    "period": "",
    "image": ""
  },
  "homepage_change_agents": {
    "items": []
  }
}
```

Each Change Agent item contains a stable string `id`, `name`, `position`,
`period`, and uploaded server `image` URL/path. Array order is authoritative;
there is no separate sort column.

The outer object around `items` is intentional. `Setting::value()` decodes JSON
and normalizes top-level JSON lists into a key/value map; a list nested inside an
object is returned intact. This preserves the ordered roster through the
existing `Setting::publicMap()` response.

Add idempotent migration defaults with `firstOrCreate`, marked `is_public=true`,
so a routine production migration creates missing rows without resetting
configured values. Add the same keys to `DefaultSettingsSeeder` for fresh/test
bootstrap. Production deploys do not run seeders during routine deployment.
Apply field and JSON-shape validation to these two keys in the existing settings
update normalization path; retain unknown-key rejection and the current admin
middleware.

Extend the homepage mapper to produce typed Role Model and Change Agents data
from `ApiHomepageResponse.settings`. Invalid JSON or incomplete profile records
map to absent profiles rather than breaking the homepage render. Image values
must be uploaded server paths/URLs and use the existing safe media URL resolver.

## Alternatives Considered

1. **Recommended — two public settings JSON objects.** Fits the existing
   homepage settings and admin form, reuses the public map and current settings
   endpoint, and requires only additive default rows. It is sufficient for one
   Role Model and a small ordered roster without introducing a new API surface.
2. **Dedicated tables and CRUD API.** Provides normalized rows and a stronger
   path to future history/audit workflows, but adds migrations, routes, client
   contracts, authorization tests, and a second admin workflow without a
   current requirement for those capabilities.
3. **Fixed per-agent setting slots.** Avoids a list representation but imposes
   an arbitrary maximum and makes reordering and deletion awkward.

## Failure, Accessibility, and Security

- The homepage remains usable if either setting is absent, malformed, or empty.
- A broken portrait falls back to initials/name rather than collapsing the
  profile card.
- Controls have at least 44px touch targets, descriptive previous/next labels,
  and visible focus. Automatic changes are not announced repeatedly to screen
  readers; manual changes expose the selected profile politely.
- Automatic rotation honors reduced-motion preference and pauses during hover,
  keyboard focus, and hidden-document state.
- Only the existing `admin_it` role can edit the settings. Public output uses
  only `is_public` settings. Portraits use the authenticated upload path; no
  third-party image URL field is introduced.
- The widget does not alter database/API access for public visitors and does not
  create a separate detail route.

## Verification Plan

- Backend migration tests prove both defaults are inserted idempotently and
  existing configured values are not overwritten. Settings endpoint tests pin
  accepted JSON shapes, reject malformed values/unknown keys, and preserve the
  existing authorization boundary.
- Public homepage tests prove only public settings are mapped and malformed or
  incomplete profiles are omitted safely.
- Admin tests cover initial load, add/edit/remove/reorder, upload preview,
  upload failure, save payloads, and the rule that only server URLs are saved.
- Widget tests cover placement, profile content, one-agent control omission,
  multiple-agent order, auto-rotation, manual arrows, pause/resume, and reduced
  motion.
- Run focused backend/frontend tests, full suites, typecheck, lint, client
  boundary, and ISR checks. Verify the widget visually at desktop and mobile
  widths before implementation is complete.

## Acceptance Criteria

- The Role Model card displays the configured portrait, name, position, and
  period without carousel controls.
- The Change Agents card follows admin ordering and rotates automatically only
  when at least two complete profiles exist.
- A single Change Agent has no arrows or position counter.
- Both cards are between Surveys and Ucapan Terkini and disappear independently
  when their data is incomplete.
- Admins can manage the complete roster on the existing Maklumat Pelayanan page;
  public visitors cannot edit it.
- No `blob:` URL is stored in public settings or exposed as a persisted profile
  image.
