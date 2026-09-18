# Plan: Soft-delete + restore for posts and pages

Date: 2026-09-16 · Status: IN PROGRESS

## Objective

Deleting a post or page in the admin moves it to a visible **Sampah** (trash)
view instead of making it vanish; **admin IT** can restore it from there.
Public pages hide deleted content immediately (already true via the default
SoftDeletes scope).

## Current state (verified)

Already built — no work needed:

- `Post` uses `SoftDeletes`; `destroy()` runs `$post->delete()` = soft delete;
  `PostObserver` cascades gallery items.
- Restore endpoint exists: `POST api/v1/admin/{posts,pages}/{id}/restore`
  (policy `restore` = **admin IT only**); route-middleware matrix pins it.
- `PostResource` already returns `deleted_at`, and
  `AdminPostContractTest` + the `AdminPost` TS type already carry it.

Gaps (the actual work):

1. `PostController::index` cannot list trashed posts — deleted items are
   invisible with no recovery path.
2. **`pages/{post}/restore` route did not exist** (posts had one; pages never
   did) — restoring a page was impossible even from the API. Added with
   `->withTrashed()` for the trashed-record binding.
3. Admin UI: no trash view for posts/pages, no restore action.
4. The delete confirmation on both lists says the action "tidak dapat
   dibatalkan" — wrong now that deletion is reversible.

Finding that killed a planned change: a slug-conflict guard on restore was in
the plan, but `posts.slug` has a global unique index **including soft-deleted
rows** — a trashed post keeps occupying its slug, so a restore conflict is
unreachable. No guard shipped (dead code).

## Changes

Backend (`AdminPostController`, `routes/api.php`):

- `index`: support `?trashed=1` → `onlyTrashed()`; skip the status counts
  block for trash listings.
- `routes/api.php`: add `pages/{post}/restore` (`->withTrashed()`), matching
  the posts route; middleware-matrix row added.
- Tests (`tests/Feature/AdminPostTrashTest.php`): destroy soft-deletes (row
  survives, hidden from default index, visible under `trashed=1` with
  `deleted_at`); page restore by admin IT; staff restore → 403.

Frontend:

- `crud.ts`: `adminRestore(resource, id)` → POST `{resource}/{id}/restore`.
- `posts/page.tsx` + `pages/page.tsx`: a **Sampah** toggle in the filter row
  (`trashed=1` through `usePaginatedList` filters); in trash mode the title is
  plain text (edit/duplicate/delete hidden — trashed rows 404 on those
  routes), each row shows its deleted date, and admin IT sees **Pulihkan**;
  delete-dialog copy corrected to "dipindahkan ke Sampah".

## Risks / notes

- Restore is admin IT only (existing policy, enforced server-side); staff see
  the trash but no restore button.
- Menus pointing at a deleted page 404 publicly until restored (out of scope;
  menu editor is a separate surface).
- No schema change, no new routes → no SQL delta, no middleware-matrix change.
- Education of expectations: previously the copy said deletion was permanent —
  actually it was already soft; only the UI lied.

## Verification

Backend: new feature tests + full suite, pint, phpstan.
Frontend: typecheck, lint, vitest.
Ship: `build:cpanel` + split packages (backend zip REQUIRED — index/restore
changed), artifact marker checks, boot test.
