# Public Gallery Video Playback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make uploaded public-gallery videos playable from their thumbnail and remove the gallery subtitle.

**Architecture:** The public API exposes an additive `file_url` resolved through the linked `MediaFile` while retaining the existing raw `file_path`. The frontend mapper separates video source from poster; uploaded videos open in the existing dialog, and CSP allows media only from the configured backend origin.

**Tech Stack:** Laravel 12 / PHPUnit 11; Next.js 16 / React 19 / TypeScript / Tailwind CSS 4 / Vitest.

---

## File Map

| File | Responsibility |
| --- | --- |
| `backend/app/Http/Controllers/Api/V1/Public/GalleryController.php` | Eager-load each gallery item's linked media record. |
| `backend/app/Http/Resources/Api/V1/Public/PublicGalleryItemResource.php` | Add the resolved nullable `file_url`, preserving `file_path`. |
| `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php` | Pin the new response field and prove linked uploads resolve. |
| `backend/tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php` | Pin the additive field in the public OpenAPI schema. |
| `frontend/src/lib/cms-types.ts` | Type the public file URL and mapped video source; make gallery description optional. |
| `frontend/src/lib/cms-mappers/gallery.ts` | Keep video URLs out of the image/poster field and omit the subtitle. |
| `frontend/src/lib/cms-mappers/gallery.test.ts` | Pin video-source, poster-fallback, and subtitle mapping. |
| `frontend/src/components/gallery-viewer.tsx` | Open uploaded videos in an accessible dialog; preserve image and YouTube behavior. |
| `frontend/src/components/gallery-viewer.test.tsx` | Pin click-to-play, close, and playback controls. |
| `frontend/src/lib/csp-headers.ts` | Allow media from the configured backend origin only. |
| `frontend/src/lib/csp-headers.test.ts` | Pin exact-origin media policy and reject wildcard sources. |

## Task 1: Expose the Public Gallery File URL

**Files:**
- Modify: `backend/tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php`
- Modify: `backend/tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php`
- Modify: `backend/app/Http/Controllers/Api/V1/Public/GalleryController.php`
- Modify: `backend/app/Http/Resources/Api/V1/Public/PublicGalleryItemResource.php`

- [ ] **Step 1: Add a failing public-resource test for a linked video upload**

In `PublicWireShapeSnapshotTest.php`, add `use App\Models\MediaFile;`, add `file_url` to the expected gallery keys, and add:

```php
public function test_gallery_exposes_the_url_of_a_linked_uploaded_video(): void
{
    $mediaFile = MediaFile::factory()->create([
        'mime_type' => 'video/mp4',
        'disk' => 'public',
        'path' => 'gallery/video.mp4',
    ]);
    GalleryItem::factory()->create([
        'title' => 'Uploaded video',
        'media_type' => 'video_upload',
        'file_path' => null,
        'media_file_id' => $mediaFile->id,
        'is_active' => true,
        'published_at' => now()->subDay(),
    ]);

    $response = $this->signedGetJson('/api/v1/public/gallery');
    $response->assertOk();
    $item = collect($response->json('data'))->firstWhere('title', 'Uploaded video');

    $this->assertNotNull($item);
    $this->assertNull($item['file_path']);
    $this->assertSame($mediaFile->url, $item['file_url']);
}
```

- [ ] **Step 2: Run the focused test and confirm it fails on the missing field**

Run from `backend/`:

```bash
php artisan test tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php --filter=gallery
```

Expected: FAIL because `file_url` is missing while raw `file_path` remains null.

- [ ] **Step 3: Add the field and eager-load the media relation**

In `GalleryController::__invoke()`, query with the relation:

```php
$paginator = GalleryItem::query()->with('mediaFile')->public()->paginate(12);
```

In `PublicGalleryItemResource::toArray()`, preserve `file_path` and add:

```php
'file_url' => $this->url,
```

The existing `GalleryItem::url` accessor returns the linked `MediaFile` URL or the legacy `/storage/{file_path}` URL.

- [ ] **Step 4: Pin the OpenAPI field**

In `OpenApiSpecShapeTest::gallery_schema_has_data_envelope()`, add:

```php
$this->assertArrayHasKey('file_url', $props['data']['items']['properties'] ?? []);
```

- [ ] **Step 5: Run focused backend contract tests**

Run from `backend/`:

```bash
php artisan test tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php
```

Expected: both test files pass; `file_path` remains in the wire shape and `file_url` is present.

## Task 2: Separate Video Source from Poster and Remove the Subtitle

**Files:**
- Modify: `frontend/src/lib/cms-types.ts`
- Modify: `frontend/src/lib/cms-mappers/gallery.ts`
- Create: `frontend/src/lib/cms-mappers/gallery.test.ts`

- [ ] **Step 1: Read installed Next.js guidance before frontend implementation**

From `frontend/`, locate and read the installed app-router/client-component guide:

```bash
find node_modules/next/dist/docs -type f | grep -E 'app.*(page|client|css)|client.*component' | head -20
```

If dependencies are absent, run `npm ci` in `frontend/` first. Do not symlink `node_modules` across worktrees.

- [ ] **Step 2: Add failing mapper tests**

Create `frontend/src/lib/cms-mappers/gallery.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { mapGalleryScreenData } from "./gallery";

describe("mapGalleryScreenData", () => {
  it("keeps an uploaded video source separate from its poster", () => {
    const result = mapGalleryScreenData([
      {
        title: "Uploaded video",
        media_type: "video_upload",
        file_path: null,
        file_url: "https://api.example.test/storage/gallery/video.mp4",
        thumbnail_path: "gallery/poster.jpg",
        embed_url: null,
      },
    ]);

    expect(result.description).toBeUndefined();
    expect(result.items[0].videoSrc).toBe("https://api.example.test/storage/gallery/video.mp4");
    expect(result.items[0].image).toContain("/storage/gallery/poster.jpg");
    expect(result.items[0].image).not.toContain("video.mp4");
  });

  it("uses a fallback poster when an uploaded video has no thumbnail", () => {
    const result = mapGalleryScreenData([
      {
        title: "Video without poster",
        media_type: "video_upload",
        file_path: null,
        file_url: "https://api.example.test/storage/gallery/video.mp4",
        thumbnail_path: null,
        embed_url: null,
      },
    ]);

    expect(result.items[0].videoSrc).toBe("https://api.example.test/storage/gallery/video.mp4");
    expect(result.items[0].image).toContain("/assets/");
    expect(result.items[0].image).not.toContain("video.mp4");
  });
});
```

- [ ] **Step 3: Run the mapper test and confirm it fails**

Run from `frontend/`:

```bash
npx vitest run src/lib/cms-mappers/gallery.test.ts
```

Expected: FAIL because the current API type/mapper has no `file_url`/`videoSrc` contract and still sets a description.

- [ ] **Step 4: Add types and map only image-safe poster URLs**

Update `ApiGalleryItem` with `file_url: string | null`; update `GalleryItemCard` with `videoSrc?: string`; make `GalleryScreenData.description` optional. Replace the mapper body with this contract while preserving the current embed URL validation:

```ts
const mediaType = (item.media_type as GalleryItemCard["mediaType"]) ?? "image";
const posterPath =
  mediaType === "video_upload" ? item.thumbnail_path : item.thumbnail_path ?? item.file_path;

return {
  title: item.title,
  image: resolvePublicMedia(
    posterPath,
    galleryFallbackImages[index % galleryFallbackImages.length],
  ),
  mediaType,
  videoSrc:
    mediaType === "video_upload"
      ? resolvePublicMedia(item.file_url ?? item.file_path, "") || undefined
      : undefined,
  embedUrl: safeRemoteUrl(item.embed_url, { embed: true }) ?? undefined,
  href: safeRemoteUrl(item.embed_url) ?? undefined,
};
```

Remove the hard-coded `description` property from the returned `GalleryScreenData`.

- [ ] **Step 5: Run mapper tests and typecheck**

Run from `frontend/`:

```bash
npx vitest run src/lib/cms-mappers/gallery.test.ts
npm run typecheck
```

Expected: tests pass and TypeScript exits 0.

## Task 3: Play Uploaded Videos in a Dialog and Permit Only Backend Media

**Files:**
- Modify: `frontend/src/components/gallery-viewer.tsx`
- Create: `frontend/src/components/gallery-viewer.test.tsx`
- Modify: `frontend/src/lib/csp-headers.ts`
- Modify: `frontend/src/lib/csp-headers.test.ts`

- [ ] **Step 1: Add a failing GalleryViewer interaction test**

Create `gallery-viewer.test.tsx` using the repository's Testing Library setup and `fireEvent` convention:

```tsx
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GalleryViewer } from "@/components/gallery-viewer";

describe("GalleryViewer", () => {
  afterEach(cleanup);

  it("opens an uploaded video in a controlled dialog and unmounts it on close", () => {
    render(
      <GalleryViewer
        items={[
          {
            title: "Court session",
            image: "/poster.jpg",
            mediaType: "video_upload",
            videoSrc: "https://api.example.test/storage/court.mp4",
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Putar video: Court session" }));

    const dialog = screen.getByRole("dialog");
    const video = dialog.querySelector("video");
    expect(video?.getAttribute("src")).toBe("https://api.example.test/storage/court.mp4");
    expect(video?.hasAttribute("controls")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    expect(dialog.querySelector("video")).toBeNull();
  });
});
```

- [ ] **Step 2: Run the component test and confirm it fails**

Run from `frontend/`:

```bash
npx vitest run src/components/gallery-viewer.test.tsx
```

Expected: FAIL because current video cards render an image and an anchor without a playable source.

- [ ] **Step 3: Implement the uploaded-video dialog**

In `GalleryViewer`, store the selected uploaded video in state. Render uploaded-video cards as labeled buttons and retain the existing image and YouTube branches:

```tsx
<button
  type="button"
  className="gallery-card"
  aria-label={`Putar video: ${item.title}`}
  onClick={() => item.videoSrc && setActiveVideo(item)}
  disabled={!item.videoSrc}
>
  <Image src={item.image} alt={item.title} fill sizes="(max-width: 768px) 50vw, 25vw" />
  <Play aria-hidden="true" className="gallery-card__play" />
  <span className="gallery-card__label">{item.title}</span>
</button>
```

Reuse the existing `Dialog`, `DialogContent`, and `DialogTitle`. Add `videoFailed` state; set it to false when a card opens, and render the player only when the source exists:

```tsx
{activeVideo && videoSrc && (
  <>
    <DialogTitle className="sr-only">{activeVideo.title}</DialogTitle>
    <video
      src={videoSrc}
      controls
      autoPlay
      preload="metadata"
      aria-label={activeVideo.title}
      onError={() => setVideoFailed(true)}
    />
    {videoFailed && <p role="alert">Video tidak dapat diputar.</p>}
  </>
)}
```

Closing clears `activeVideo`, which unmounts the player and stops playback.

- [ ] **Step 4: Add an exact-origin CSP source and tests**

In `contentSecurityPolicy()`, add `media-src` containing `'self'` and the existing exact `backendOrigin()` value when configured. Do not add `https:` or `*`. Add this test to `csp-headers.test.ts`:

```ts
import { getBrowserBackendOrigin } from "./api-config";

it.each([false, true])("allows only self and the configured backend for media (%s)", (production) => {
  const directive = contentSecurityPolicy(production)
    .split("; ")
    .find((entry) => entry.startsWith("media-src "));

  expect(directive?.split(" ")).toEqual(["media-src", "'self'", getBrowserBackendOrigin()]);
  expect(directive).not.toContain("https:");
  expect(directive).not.toContain("*");
});
```

- [ ] **Step 5: Run focused component and CSP tests**

Run from `frontend/`:

```bash
npx vitest run src/components/gallery-viewer.test.tsx src/lib/csp-headers.test.ts
```

Expected: tests pass; the dialog closes and unmounts the player; CSP permits only self plus the configured backend origin.

## Task 4: Full Verification and Review

**Files:** no additional application files beyond Tasks 1–3.

- [ ] **Step 1: Run backend verification**

Run from `backend/`:

```bash
php artisan test
./vendor/bin/pint --test app/Http/Controllers/Api/V1/Public/GalleryController.php app/Http/Resources/Api/V1/Public/PublicGalleryItemResource.php tests/Feature/Api/V1/Contract/PublicWireShapeSnapshotTest.php tests/Feature/Api/V1/Contract/OpenApiSpecShapeTest.php
./vendor/bin/phpstan analyse --no-progress --memory-limit=1G
```

Expected: full backend suite passes, Pint passes, and PHPStan reports no errors.

- [ ] **Step 2: Run frontend verification**

Run from `frontend/`:

```bash
npm run test
npm run typecheck
npm run lint
```

Expected: tests and typecheck pass. Record any pre-existing lint failure separately; do not fix unrelated lint errors.

- [ ] **Step 3: Review the diff**

Confirm `file_path` is unchanged, only uploaded videos use the dialog, YouTube and image behavior remains intact, the subtitle is absent, CSP contains no wildcard source, and unrelated untracked files are untouched.
