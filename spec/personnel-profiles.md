# Personnel Profiles

## Approved scope

Admin IT manages structured Role Model and Agen Perubahan profiles independently
of existing pages. Existing page content and menu links are never migrated or
overwritten. No production migration or deployment is authorized by this work.

## Data and invariants

`personnel_profiles` stores `id`, `category` (`role_model` or `change_agent`),
`name` (255), `position` (255), `period` (100), `photo_path`, `sort_order`
(nonnegative integer), `is_active` (boolean), and timestamps.
A nullable generated unique `active_role_model` column evaluates to 1 only for
an active role model. This enforces at most one active role model across periods
and concurrent requests on SQLite and MySQL. Conflicts return 422 on `is_active`;
the existing active profile is never silently deactivated. Multiple change
agents may be active. Inactive records remain editable as an archive.

## Admin API

`/api/v1/admin/personnel-profiles` supports GET (paginated, 15 per page), POST;
`/{personnel_profile}` supports GET, PUT/PATCH, DELETE. All routes use existing
CMS host, web/CSRF, Sanctum, staff-area, and `admin.role:admin_it` middleware.
Filters: `search`, `category`, `is_active`, `page`. Order: sort_order then id.
POST requires name, category, position, period, photo; default inactive and order
zero. Updates are partial; multipart updates use POST with `_method=PUT`.
Photo accepts JPEG, PNG, WebP, maximum 5 MiB. Replacement/deletion cleans only
the profile's owned file, never a shared media-library file or legacy asset.
Validation failures retain the current record and photo.

Responses use `{data: ...}` resources with id, category, name, position, period,
photo_url (absolute public storage URL), sort_order, is_active, created_at,
updated_at. DELETE returns 204. Missing IDs return 404.

## Public homepage and UI

Add `sidebar.personnel_profiles` containing only active profiles ordered by
sort_order then id. Entries contain id, category, name, position, period,
photo_url and href. Href is the existing `/halaman/profil-role-model` or
`/halaman/profil-agen-perubahan` page. No inactive entries or owned file paths
are published. CRUD invalidates `homepage:payload`.

CMS menu 'Role Model & Agen Perubahan' links to `/cms/dashboard/personnel-profiles`.
List supports filters, add, edit, delete confirmation, loading/error/empty states.
Editor supports all writable fields and photo preview/upload. Staff Humas cannot
see the menu or access the route/API. Backend validation errors stay visible.
Public widget replaces hardcoded cards with CMS data: one role model card and
a change-agent carousel, with explicit previous/next controls and accessible
labels. Hide empty data categories and reuse the existing rotating-index hook.
When there are no active profiles, preserve the two legacy homepage links to
the existing profile pages; once active profile data exists, render only the
available CMS-backed categories. Legacy frontend/backend payloads without the
additive field yield an empty list, which activates the same legacy-link
fallback.

## Acceptance tests

Tests cover CRUD, filters, unauthenticated/staff denial, required fields, invalid
images/categories, photo lifecycle on failure/success, inactive archive, second
active role model rejected on create/update/category changes, direct DB uniqueness,
multiple agents, deterministic public filtering/order and cache invalidation.
Frontend tests cover contracts/mapping, role menu visibility, form create/update
errors, delete confirmation, active profile cards and carousel controls.

## Verification

Run focused RED then GREEN tests, full backend and frontend tests, Pint, PHPStan,
ESLint, typecheck, client-boundary and validation build. Review with reviewer and
tester before completion. Do not bump release version or package/deploy here.
