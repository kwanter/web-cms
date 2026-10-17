# Staff Humas Access and Password Change — Design

**Status:** Approved for implementation; Filament and the two editor upload exceptions approved 2026-10-17

**Date:** 2026-10-17

## Goal

Limit `staff_humas` to the approved CMS areas and provide self-service password
changes for both `admin_it` and `staff_humas` users.

## User decisions

- `staff_humas` must not access Halaman, including by direct URL or API.
- `staff_humas` must not enter the Filament `/admin` panel; only `admin_it` may
  access this ops-only surface.
- Staff may access Berita, Galeri, Berkas/Sampah, and Koleksi.
- The Berita editor must retain its image and attachment upload operations.
- Preserve existing per-operation permissions in Berita, Galeri, and Berkas.
- Staff may view collections and their media, but may not create, edit, delete,
  or change collection membership.
- Password change does not require the current password. It requires a new
  password and confirmation.
- After a password change, revoke all browser sessions and require login again.
- Leave Sanctum personal access tokens, including SIPP push tokens, unchanged.

## Design

### Backend authorization

Add a staff-area authorization boundary to the authenticated admin API group.
It applies only to `staff_humas`; `admin_it` retains its current access. Staff
may call routes under `posts`, `gallery`, `media-files`, and the read-only
collection endpoints. Permit only `POST /uploads/image` and
`POST /uploads/attachment` as supporting editor uploads; no other generic upload
routes are opened. All other admin endpoints, including dashboard stats, pages,
menu management, integrations, and settings, return `403`. Existing resource
policies continue to decide write/delete/restore operations within allowed
areas.

Restrict Filament panel access to active `admin_it` users. This closes the
separate ops-console entry point instead of relying only on per-page gates.

Collection list/detail/media reads become available to staff. Collection
mutation endpoints remain `admin_it`-only, matching the selected view-only
scope. The staff-only server-side allowlist is authoritative; hiding navigation
items is not treated as authorization.

### Frontend access

The sidebar for `staff_humas` contains Berita, Galeri, Berkas, Sampah, Koleksi,
and Ubah Password. Halaman and all other current admin modules are absent.
Navigating directly to a disallowed dashboard route redirects staff to Berita
before the page content is rendered. `/cms/dashboard` also redirects staff to
Berita instead of loading the admin dashboard.

Staff can open the collection list and collection details, but mutation
controls (create, edit, delete, add/remove media) are hidden. Backend
authorization remains in place if a client bypasses the UI.

### Self-service password change

Expose an authenticated, CSRF-protected `PUT /api/v1/auth/password` endpoint
for the two active admin roles. Accept `password` and `password_confirmation`,
using the existing minimum password length of eight characters. Do not accept
a user ID or allow changing another account's password.

On success, persist the password using the model's hashed cast, invalidate all
database-backed browser sessions for that user, and invalidate the current
session. The frontend clears local auth state and sends the user to login.
Personal access tokens are not revoked, so the SIPP push integration remains
independent of browser sessions. Never include password values in API
responses or audit metadata.

Laravel's `Auth::logoutOtherDevices()` requires the current password, which the
user chose not to require. The selected flow therefore invalidates database
browser sessions directly; production already requires the database session
driver. Password changes remain possible to anyone holding a valid session,
which is an accepted risk of this user-selected behavior.

## Alternatives considered

1. **Recommended — server allowlist plus frontend navigation/route guard.**
   Enforces the role boundary on the server while keeping the CMS navigation
   consistent with it.
2. **Hide staff menu items only.** Rejected because a staff session could still
   call forbidden API endpoints directly.
3. **Annotate each of the many admin routes individually.** Rejected because
   route-by-route changes can omit a newly added endpoint; a single
   staff-specific allowlist is easier to audit with the route matrix test.

## Verification

- Backend feature tests prove unauthenticated requests receive `401`, staff
  requests to disallowed admin modules receive `403`, allowed staff routes pass
  authorization, the two upload endpoints reach their file validation, and
  `admin_it` behavior is unchanged.
- Filament access tests prove `staff_humas` cannot enter `/admin` and `admin_it`
  can continue to use the ops panel.
- Backend tests prove collection reads succeed for staff while mutation routes
  return `403`.
- Backend password tests cover unauthenticated rejection, both allowed roles,
  confirmation/minimum-length validation, hashed storage, successful login with
  the new password, and browser-session invalidation. Personal access tokens
  remain present.
- Frontend tests prove the role-specific navigation, route redirect behavior,
  collection view-only controls, and password form/API feedback.
- Run focused backend/frontend tests, full backend and frontend suites,
  frontend typecheck/lint, Laravel Pint, and the auth route matrix.

## Acceptance criteria

- A `staff_humas` request to any admin API outside Berita, Galeri, Berkas/Sampah,
  read-only Koleksi, the two supporting editor upload endpoints, and password
  change receives `403`.
- A `staff_humas` user cannot access Halaman via sidebar, direct dashboard URL,
  or API; direct dashboard URLs redirect to Berita.
- A `staff_humas` user cannot enter the Filament `/admin` panel.
- Existing per-operation restrictions for posts, gallery, and media files remain
  unchanged; collection writes remain admin-only.
- `admin_it` retains existing CMS navigation and backend access.
- Both roles can change only their own password without entering the current
  password, with a confirmed new password; successful change ends browser
  sessions and requires login again.
- Sanctum personal access tokens are not revoked by the password change.
