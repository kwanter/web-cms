# Gallery Trash Semantics (P4 remediation) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Close the audit's P4 findings: gallery-side purge paths hard-delete backing `MediaFile`s with **no reference check** (posts/collections), `destroy()` leaks rows no purge can reap (`trash_expires_at = NULL`), the media→gallery cascade skips expiry bookkeeping, and both gallery purge loops are N+1.

**Architecture:** One owner for gallery-trash semantics: `MediaFileService::purgeGalleryTrash(bool $onlyExpired)` — used by BOTH `GalleryController::emptyTrash` (immediate) and `PurgeExpiredTrash` (expiry-gated). **Decision A (protect):** referenced backing files survive (item detached, file kept) — parity with the media-side behavior; unreferenced files still lose disk + row (existing pinned behavior preserved). `destroy()` gains expiry bookkeeping so soft-deleted rows become reapable; the media→gallery cascade writes `trash_expires_at` (parity with `PostObserver`).

**Tech Stack:** Laravel 12, PHPUnit 11 (SQLite memory), Storage fake.

**Sources:** Audit 2026-09-19, P4 deep-dive (four unchecked entry points; S1–S6 scenarios; decision A/B; tests-to-pin list).

## Global Constraints

- Behavior-preserving for **unreferenced** media: `PurgeExpiredTrashTest::test_gallery_purge_hard_deletes_backing_media` must stay green — it is the anchor that the fix only adds protection, never removes cleanup.
- The intended behavior change — referenced files survive gallery-side deletion — is the point of the plan; do not weaken it.
- `php` may not be on PATH: use `/opt/homebrew/bin/php`. Tests from `backend/`.
- Never `php artisan optimize:clear`. Conventional commits; stage specific files only; never touch `.opencode.json`.
- Branch: `feature/trash-semantics-2026-09-19` off `master` (five sibling branches are independent).

## Pre-flight facts (verified 2026-09-19)

- Entry points: `GalleryController::emptyTrash` (`:220-234`, loops `$item->mediaFile` + `mediaFileService->destroy()`, then force-deletes ALL trashed items, no expiry gate), `PurgeExpiredTrash` gallery branch (`:31-49`, raw `Storage::delete` + `mediaFile->forceDelete()`, no usage check), `GalleryController::destroy(force)` (`:166-180`), `GalleryController::update` old-media path (`:150-158`) — all four destroy media unchecked. `MediaFileService::destroy()` (`:79-89`) deletes disk + soft-deletes with **no expiry**.
- `MediaUsageResolver::isUsed()` counts `posts.media_items` JSON ids + `collection_media` pivot — NOT gallery links.
- `MediaFile::deleted` hook (`MediaFile.php:111-120`) cascades `$item->delete()` with no expiry; `PostObserver` (`:46-49`) sets `deleted_at` + `trash_expires_at` — the parity target.
- Fixtures verified: `MediaFileFactory`, `GalleryItemFactory`, `PostFactory` exist; `Post` casts `media_items => array` (`Post.php:64`) and the resolver matches `whereJsonContains('media_items', ['id' => $id])`.
- Existing tests: `backend/tests/Feature/PurgeExpiredTrashTest.php` (media branch protect test + gallery unreferenced hard-delete anchor + post branch), `backend/tests/Feature/Api/V1/Admin/MediaFileDeleteProtectionTest.php`.
- `Gemini`-style verbatim blocks below are the complete code; adapt only if factory columns differ, noting the deviation.

## File Structure

- Create: `backend/tests/Feature/Api/V1/Admin/GalleryTrashSemanticsTest.php`
- Modify: `backend/app/Services/Media/MediaFileService.php` (`purgeGalleryTrash`, `destroy` expiry)
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php` (emptyTrash, destroy(force), update guard, resolver injection)
- Modify: `backend/app/Console/Commands/PurgeExpiredTrash.php` (gallery branch)
- Modify: `backend/app/Models/MediaFile.php` (cascade expiry)

---

### Task 0: Branch + baseline

- [ ] **Step 1: Branch off master**

```bash
cd "$(git rev-parse --show-toplevel)"
git checkout master && git checkout -b feature/trash-semantics-2026-09-19
```

- [ ] **Step 2: Baseline the touched suites**

```bash
cd backend
/opt/homebrew/bin/php artisan test --filter=PurgeExpiredTrashTest
/opt/homebrew/bin/php artisan test --filter=Gallery
```

Expected: all green — record counts.

---

### Task 1: Failing regression tests

**Files:** Create `backend/tests/Feature/Api/V1/Admin/GalleryTrashSemanticsTest.php`

- [ ] **Step 1: Write the tests**

```php
<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Services\Media\MediaFileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GalleryTrashSemanticsTest extends TestCase
{
    use RefreshDatabase;

    protected function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    /** MediaFile with a real (faked) file on disk. */
    protected function mediaFile(): MediaFile
    {
        Storage::fake('public');
        $media = MediaFile::factory()->create([
            'disk' => 'public',
            'path' => 'media/'.uniqid('file-').'.jpg',
            'original_name' => 'photo.jpg',
            'mime_type' => 'image/jpeg',
        ]);
        Storage::disk('public')->put($media->path, 'binary');

        return $media;
    }

    /** Mark the media as used: a post references its id in media_items JSON. */
    protected function referenceFromPost(MediaFile $media): void
    {
        Post::factory()->create(['media_items' => [['id' => $media->id]]]);
    }

    protected function expiredGalleryItem(MediaFile $media): GalleryItem
    {
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);
        $item->moveToTrash();
        GalleryItem::onlyTrashed()->whereKey($item->id)->update(['trash_expires_at' => now()->subDay()]);

        return $item;
    }

    public function test_empty_gallery_trash_preserves_referenced_media(): void
    {
        $media = $this->mediaFile();
        $this->referenceFromPost($media);
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);
        $item->moveToTrash();

        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson('/api/v1/admin/gallery/empty-trash')
            ->assertOk();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_nightly_purge_preserves_referenced_media(): void
    {
        $media = $this->mediaFile();
        $this->referenceFromPost($media);
        $item = $this->expiredGalleryItem($media);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNotNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertExists($media->path);
    }

    public function test_nightly_purge_still_deletes_unreferenced_media(): void
    {
        $media = $this->mediaFile();
        $item = $this->expiredGalleryItem($media);

        $this->artisan('media:purge-expired-trash')->assertSuccessful();

        $this->assertDatabaseMissing('gallery_items', ['id' => $item->id]);
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
        Storage::disk('public')->assertMissing($media->path);
    }

    public function test_media_trash_cascade_sets_gallery_item_expiry(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        app(MediaFileService::class)->bulkTrash(collect([$media]));

        $fresh = GalleryItem::withTrashed()->find($item->id);
        $this->assertNotNull($fresh);
        $this->assertNotNull($fresh->trash_expires_at);
    }

    public function test_destroy_sets_expiry_so_rows_are_reapable(): void
    {
        $media = $this->mediaFile();
        $item = GalleryItem::factory()->create(['media_file_id' => $media->id]);

        // Force-delete the gallery item as admin_it (destroys the media record).
        $this->actingAs($this->adminIt(), 'sanctum')
            ->deleteJson("/api/v1/admin/gallery/{$item->id}?force=1")
            ->assertNoContent();

        $row = MediaFile::withTrashed()->find($media->id);
        $this->assertNotNull($row);
        $this->assertNotNull($row->trash_expires_at, 'destroyed media rows must carry an expiry so a purge can reap them');

        // After the window, the media empty-trash service reaps the row.
        $this->travel(31)->days();
        app(MediaFileService::class)->emptyTrash();
        $this->assertNull(MediaFile::withTrashed()->find($media->id));
    }
}
```

- [ ] **Step 2: Run RED**

Run: `cd backend && /opt/homebrew/bin/php artisan test --filter=GalleryTrashSemanticsTest`
Expected: tests 1, 2, 4, 5 FAIL (referenced media destroyed / no expiry); test 3 passes (unreferenced anchor).

- [ ] **Step 3: Commit** — `test(media): pin gallery-trash reference protection and expiry semantics`.

---

### Task 2: Implement

**Files:** service + controller + command + model (as listed above)

- [ ] **Step 1: `MediaFileService::purgeGalleryTrash`**

Add to `backend/app/Services/Media/MediaFileService.php` (imports: `GalleryItem`, `SoftDeletingScope`):

```php
    /**
     * Permanently delete trashed gallery items. Referenced backing files are
     * preserved (item detached, file kept) — parity with the media-side
     * empty-trash protection. Unreferenced files lose disk + row.
     *
     * @return array{deleted: int, protected: int}
     */
    public function purgeGalleryTrash(bool $onlyExpired): array
    {
        $query = GalleryItem::onlyTrashed();
        if ($onlyExpired) {
            $query->where('trash_expires_at', '<', now());
        }

        $items = $query
            ->with(['mediaFile' => fn ($q) => $q->withoutGlobalScope(SoftDeletingScope::class)])
            ->get();

        $deleted = 0;
        $protected = 0;

        DB::transaction(function () use ($items, &$deleted, &$protected): void {
            foreach ($items as $item) {
                $mediaFile = $item->mediaFile;

                if ($mediaFile !== null) {
                    if ($this->usageResolver->isUsed($mediaFile)) {
                        $protected++;
                    } else {
                        if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                            Storage::disk($mediaFile->disk)->delete($mediaFile->path);
                        }
                        $mediaFile->forceDelete();
                    }
                }

                $item->forceDelete();
                $deleted++;
            }
        });

        return ['deleted' => $deleted, 'protected' => $protected];
    }
```

- [ ] **Step 2: `destroy()` expiry bookkeeping**

In the same file, `destroy()` becomes (docblock updated: content is permanently removed; the row is soft-deleted **with an expiry** so the media purge can reap it):

```php
    public function destroy(MediaFile $mediaFile): void
    {
        DB::transaction(function () use ($mediaFile): void {
            if (Storage::disk($mediaFile->disk)->exists($mediaFile->path)) {
                Storage::disk($mediaFile->disk)->delete($mediaFile->path);
            }

            // Bookkeeping: an expiry makes the soft-deleted row reapable by
            // emptyTrash(); without it the row is immortal (audit P4 / S4).
            $mediaFile->trash_expires_at = now()->addDays(30);
            $mediaFile->save();
            $mediaFile->delete();
        });
    }
```

- [ ] **Step 3: `GalleryController`**

1. Inject `MediaUsageResolver` in the constructor (`private readonly MediaUsageResolver $usageResolver`).
2. `emptyTrash()` body → 
   ```php
   Gate::authorize('delete', new GalleryItem);
   $result = $this->mediaFileService->purgeGalleryTrash(onlyExpired: false);
   return response()->json(['deleted' => $result['deleted'], 'protected' => $result['protected']]);
   ```
3. `destroy(force)` media block → guard:
   ```php
   if ($gallery_item->mediaFile !== null && ! $this->usageResolver->isUsed($gallery_item->mediaFile)) {
       $this->mediaFileService->destroy($gallery_item->mediaFile);
   }
   ```
4. `update()` old-media block → same guard before `destroy($oldMediaFile)`.

- [ ] **Step 4: `PurgeExpiredTrash` gallery branch**

Replace the raw loop (`:31-49`) with:

```php
        $galleryResult = $mediaFileService->purgeGalleryTrash(onlyExpired: true);

        if ($galleryResult['deleted'] > 0) {
            $this->info("Purged {$galleryResult['deleted']} expired trashed gallery item(s).");
        }

        if ($galleryResult['protected'] > 0) {
            $this->info('Skipped '.$galleryResult['protected'].' gallery file(s) still in use.');
        }
```

Remove the now-unused `GalleryItem`/`SoftDeletingScope` imports if nothing else uses them.

- [ ] **Step 5: Cascade expiry (`MediaFile`)**

In the `deleted` hook's soft-delete branch:

```php
            } else {
                // Soft delete — cascade soft delete to linked GalleryItems,
                // with the same 30-day expiry bookkeeping as PostObserver so
                // the gallery purge can reap them (audit P4 / S5).
                $items->each(function (GalleryItem $item): void {
                    $item->trash_expires_at = now()->addDays(30);
                    $item->save();
                    $item->delete();
                });
            }
```

- [ ] **Step 6: Verify**

```bash
cd backend
/opt/homebrew/bin/php artisan test --filter=GalleryTrashSemanticsTest   # all 5 green
/opt/homebrew/bin/php artisan test --filter=PurgeExpiredTrashTest       # anchor stays green
/opt/homebrew/bin/php artisan test --filter=Gallery
/opt/homebrew/bin/php artisan test --filter=Media
```

- [ ] **Step 7: Lint + commit**

```bash
./vendor/bin/pint app/Services/Media/MediaFileService.php app/Http/Controllers/Api/V1/Admin/GalleryController.php app/Console/Commands/PurgeExpiredTrash.php app/Models/MediaFile.php
cd .. && git add \
  backend/app/Services/Media/MediaFileService.php \
  backend/app/Http/Controllers/Api/V1/Admin/GalleryController.php \
  backend/app/Console/Commands/PurgeExpiredTrash.php \
  backend/app/Models/MediaFile.php \
  backend/tests/Feature/Api/V1/Admin/GalleryTrashSemanticsTest.php
git commit -m "fix(media): protect referenced files in gallery trash purge; expiry bookkeeping"
```

---

### Task 3: Full gates + archive

- [ ] **Step 1:** `cd backend && composer test` (full suite green) + `/opt/homebrew/bin/php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress`.
- [ ] **Step 2:** Plan archival is already reflected by this file's location (`docs/archive/2026-09-19/`); when executing from the root plan copy, run `ops/scripts/archive-plan.sh plan-trash-semantics-2026-09-19.md` + commit `docs: archive completed trash semantics plan`.

## Out of scope

- The remaining "empty trash vs purge" expiry-gate asymmetry for gallery items (immediate vs 30-day) — intentional: manual empty-trash is an explicit admin action; the decision is recorded here.
- Rollback/replace flows beyond the two guarded call sites.
- Any change to `MediaUsageResolver` counting semantics (adding gallery links as references is Option B — rejected by Decision A).

## Self-review

- **Coverage:** every P4 deep-dive item has a task: four unchecked entry points (T2 guard + service), S4 dead-row leak (destroy expiry + travel test), S5 cascade expiry gap (hook fix + test), S6 N+1 (eager-loaded `mediaFile` in the service), Decision A (protect, with anchor test for unreferenced). Full gates + archive in T3.
- **Placeholders:** none — full test code, full service/controller/command/model snippets, exact commands and expected outcomes.
- **Type consistency:** `purgeGalleryTrash(bool): array{deleted:int,protected:int}` matches both caller usages; `empty-trash` response keeps `{deleted, protected}`; guard uses the same `isUsed()` contract as the media side; existing `PurgeExpiredTrashTest` assertions (unreferenced hard-delete) remain satisfied by the new code path.
