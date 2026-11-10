import { describe, expect, it } from "vitest";

import { mapGalleryScreenData } from "./gallery";

const META = { currentPage: 1, lastPage: 1, activeType: "all" as const };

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
    ], META);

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
    ], META);

    expect(result.items[0].videoSrc).toBe("https://api.example.test/storage/gallery/video.mp4");
    expect(result.items[0].image).toContain("/assets/");
    expect(result.items[0].image).not.toContain("video.mp4");
  });

  it("falls back to file_path when a stale cache entry has an empty file_url", () => {
    const result = mapGalleryScreenData([
      {
        title: "Legacy video",
        media_type: "video_upload",
        file_path: "gallery/legacy.mp4",
        file_url: "",
        thumbnail_path: null,
        embed_url: null,
      },
    ], META);

    expect(result.items[0].videoSrc ?? "").toContain("/storage/gallery/legacy.mp4");
  });

  it("treats whitespace-only file_url as missing and falls back to file_path", () => {
    const result = mapGalleryScreenData([
      {
        title: "Legacy video with whitespace URL",
        media_type: "video_upload",
        file_path: "gallery/legacy.mp4",
        file_url: "   ",
        thumbnail_path: null,
        embed_url: null,
      },
    ], META);

    expect(result.items[0].videoSrc ?? "").toContain("/storage/gallery/legacy.mp4");
  });

  it("falls back to file_path when a stale cache entry omits file_url", () => {
    const result = mapGalleryScreenData([
      {
        title: "Cached legacy video",
        media_type: "video_upload",
        file_path: "gallery/legacy.mp4",
        thumbnail_path: null,
        embed_url: null,
      },
    ], META);

    expect(result.items[0].videoSrc).toContain("/storage/gallery/legacy.mp4");
  });

  it("never assigns a videoSrc to image items", () => {
    const result = mapGalleryScreenData([
      {
        title: "Still photo",
        media_type: "image",
        file_path: "gallery/photo.jpg",
        file_url: "https://api.example.test/storage/gallery/photo.jpg",
        thumbnail_path: null,
        embed_url: null,
      },
    ], META);

    expect(result.items[0].videoSrc).toBeUndefined();
  });

  it("never assigns a videoSrc to YouTube items", () => {
    const result = mapGalleryScreenData([
      {
        title: "Embedded talk",
        media_type: "youtube_embed",
        file_path: null,
        file_url: "",
        thumbnail_path: "gallery/talk.jpg",
        embed_url: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      },
    ], META);

    expect(result.items[0].videoSrc).toBeUndefined();
  });

  it("serves YouTube gallery embeds from the privacy-enhanced host", () => {
    const result = mapGalleryScreenData([
      {
        title: "Embedded talk",
        media_type: "youtube_embed",
        file_path: null,
        file_url: "",
        thumbnail_path: "gallery/talk.jpg",
        embed_url: "https://www.youtube.com/embed/dQw4w9WgXcQ",
      },
    ], META);

    expect(result.items[0].embedUrl).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });

  it.each(["javascript:alert(1)", "data:text/html,<script>alert(1)</script>"])(
    "rejects an unsafe media URL: %s",
    (fileUrl) => {
    const result = mapGalleryScreenData([
      {
        title: "XSS video",
        media_type: "video_upload",
        file_path: null,
        file_url: fileUrl,
        thumbnail_path: null,
        embed_url: null,
      },
    ], META);

    expect(result.items[0].videoSrc).toBeUndefined();
    },
  );
});
