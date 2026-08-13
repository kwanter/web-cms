import { describe, expect, it } from "vitest";

import { MEDIA_TYPE_LABELS, extractYouTubeId, getGalleryThumbnailUrl } from "@/lib/gallery-utils";

import type { AdminGalleryItem } from "@/lib/cms-admin-types";

function gallery(overrides: Partial<AdminGalleryItem>): AdminGalleryItem {
  return {
    id: overrides.id ?? 1,
    title: overrides.title ?? "Item",
    description: overrides.description ?? null,
    media_type: overrides.media_type ?? "image",
    file_path: overrides.file_path ?? null,
    disk: overrides.disk ?? null,
    thumbnail_path: overrides.thumbnail_path ?? null,
    embed_url: overrides.embed_url ?? null,
    source_post_id: overrides.source_post_id ?? null,
    is_featured: overrides.is_featured ?? false,
    is_active: overrides.is_active ?? true,
    published_at: overrides.published_at ?? null,
    sort_order: overrides.sort_order ?? 0,
    media_file_id: overrides.media_file_id ?? null,
    url: overrides.url ?? "",
    mime_type: overrides.mime_type ?? null,
    size: overrides.size ?? null,
    deleted_at: overrides.deleted_at ?? null,
    trash_expires_at: overrides.trash_expires_at ?? null,
    created_at: overrides.created_at ?? "2026-01-01T00:00:00.000Z",
    updated_at: overrides.updated_at ?? "2026-01-01T00:00:00.000Z",
  };
}

describe("extractYouTubeId", () => {
  it("extracts from watch URLs", () => {
    expect(extractYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("stops the id at a query/parameter boundary", () => {
    expect(extractYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s")).toBe(
      "dQw4w9WgXcQ",
    );
  });

  it("extracts from youtu.be short URLs", () => {
    expect(extractYouTubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("extracts from /embed/ URLs", () => {
    expect(extractYouTubeId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("extracts from /shorts/ URLs", () => {
    expect(extractYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("returns null for non-YouTube URLs", () => {
    expect(extractYouTubeId("https://example.com/video")).toBeNull();
  });

  it("returns null for empty / garbage input", () => {
    expect(extractYouTubeId("")).toBeNull();
    expect(extractYouTubeId("not a url")).toBeNull();
  });
});

describe("getGalleryThumbnailUrl", () => {
  it("prefers the explicit url when present", () => {
    expect(getGalleryThumbnailUrl(gallery({ url: "https://cdn.test/x.jpg" }))).toBe(
      "https://cdn.test/x.jpg",
    );
  });

  it("falls back to thumbnail_path via resolveAdminAssetUrl", () => {
    const out = getGalleryThumbnailUrl(
      gallery({ url: "", thumbnail_path: "gallery/thumb.jpg" }),
    );
    expect(out).toContain("/storage/gallery/thumb.jpg");
    expect(out).toMatch(/^http/);
  });

  it("falls back to file_path when thumbnail_path is absent", () => {
    const out = getGalleryThumbnailUrl(gallery({ url: "", file_path: "uploads/img.png" }));
    expect(out).toContain("/storage/uploads/img.png");
  });

  it("builds a YouTube thumbnail for youtube_embed items with embed_url", () => {
    const out = getGalleryThumbnailUrl(
      gallery({
        url: "",
        media_type: "youtube_embed",
        embed_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }),
    );
    expect(out).toBe("https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg");
  });

  it("returns null for a youtube_embed with an unparseable embed_url", () => {
    expect(
      getGalleryThumbnailUrl(
        gallery({ url: "", media_type: "youtube_embed", embed_url: "https://example.com" }),
      ),
    ).toBeNull();
  });

  it("returns null when nothing is available", () => {
    expect(getGalleryThumbnailUrl(gallery({ url: "" }))).toBeNull();
  });
});

describe("MEDIA_TYPE_LABELS", () => {
  it("labels every media type in Indonesian", () => {
    expect(MEDIA_TYPE_LABELS.image).toBe("Gambar");
    expect(MEDIA_TYPE_LABELS.video_upload).toBe("Video");
    expect(MEDIA_TYPE_LABELS.youtube_embed).toBe("YouTube");
  });
});
