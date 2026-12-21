import { describe, expect, it, vi } from "vitest";

import { mapPostDetailScreenData } from "@/lib/cms-mappers/posts";
import { mapPostListItem } from "@/lib/cms-mappers/shared";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { ApiPost, ApiPostDetailResponse } from "@/lib/cms-types";

// resolveBrowserMediaUrl depends on browser env config; pin it to a fixed
// origin so the test asserts on the mapper's mapping, not env resolution.
vi.mock("@/lib/api-config", () => ({
  resolveBrowserMediaUrl: (path: string | null | undefined) =>
    path ? `https://media.test${path}` : null,
}));

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const payload: ApiPostDetailResponse = {
  post: {
    id: 1,
    title: "Berita dengan lampiran",
    slug: "berita-lampiran",
    excerpt: "Ringkasan berita",
    content: "<p>Isi berita</p>",
    post_type: "post",
    type_category: "berita",
    status: "published",
    featured_image_path: null,
    video_url: null,
    seo_title: null,
    seo_description: null,
    published_at: "2026-01-15T00:00:00.000Z",
    author_id: 1,
    created_at: "2026-01-15T00:00:00.000Z",
    updated_at: "2026-01-15T00:00:00.000Z",
    deleted_at: null,
    pdf_viewer_enabled: true,
    media: [
      {
        title: "Dokumen PDF",
        file_path: "/storage/berita/sk.pdf",
        embed_url: null,
        caption: null,
        alt_text: null,
        media_type: "attachment",
        mime_type: "application/pdf",
      },
      {
        title: "Dokumen Word",
        file_path: "/storage/berita/sk.docx",
        embed_url: null,
        caption: null,
        alt_text: null,
        media_type: "attachment",
        mime_type: DOCX_MIME,
      },
      {
        title: "Lampiran tanpa mime",
        file_path: "/storage/berita/lampiran",
        embed_url: null,
        caption: null,
        alt_text: null,
        media_type: "attachment",
        mime_type: null,
      },
    ],
  },
  related: [],
};

describe("mapPostDetailScreenData media mapping", () => {
  it("maps PDF attachments to pdf_viewer gallery items", () => {
    const data = mapPostDetailScreenData(payload);

    expect(data.mediaItems).toEqual([
      {
        type: "pdf_viewer",
        src: "https://media.test/storage/berita/sk.pdf",
        alt: "Dokumen PDF",
        title: "Dokumen PDF",
      },
    ]);
  });

  it("defaults pdfViewerEnabled to true when the field is absent (deploy skew, plan v1.1 REQ-002)", () => {
    const post: ApiPostDetailResponse["post"] = { ...payload.post };
    delete (post as { pdf_viewer_enabled?: unknown }).pdf_viewer_enabled;

    const data = mapPostDetailScreenData({ ...payload, post });

    expect(data.pdfViewerEnabled).toBe(true);
  });

  it("excludes non-PDF and null-mime attachments from mediaItems", () => {
    const data = mapPostDetailScreenData(payload);

    const types = data.mediaItems.map((item) => item.type);
    expect(types).not.toContain("image");
    expect(data.mediaItems.some((item) => "src" in item && item.src.includes(".docx"))).toBe(
      false,
    );
    expect(data.mediaItems.some((item) => "src" in item && item.src.includes("lampiran"))).toBe(
      false,
    );
  });
});

describe("mapPostDetailScreenData embed_url validation (S7)", () => {
  const withEmbed = (embed_url: string | null): ApiPostDetailResponse => ({
    ...payload,
    post: {
      ...payload.post,
      media: [
        {
          title: "Video embed",
          file_path: null,
          embed_url,
          caption: null,
          alt_text: null,
          media_type: "video_embed",
          mime_type: null,
        },
      ],
    },
  });

  it("keeps trusted embed hosts as video_embed items", () => {
    const data = mapPostDetailScreenData(withEmbed("https://www.youtube.com/embed/x"));

    expect(data.mediaItems).toEqual([
      { type: "video_embed", embedUrl: "https://www.youtube.com/embed/x", alt: "Video embed" },
    ]);
  });

  it("excludes javascript: embed URLs", () => {
    const data = mapPostDetailScreenData(withEmbed("javascript:alert(1)"));

    expect(data.mediaItems).toEqual([]);
  });

  it("excludes off-host URLs that merely mention a trusted host", () => {
    const data = mapPostDetailScreenData(withEmbed("https://evil.com/?x=www.youtube.com"));

    expect(data.mediaItems).toEqual([]);
  });
});

describe("mapPostDetailScreenData intro description", () => {
  it("keeps the excerpt line by default", () => {
    const data = mapPostDetailScreenData(payload);

    expect(data.description).toBe("Ringkasan berita");
  });

  it("preview mode drops the excerpt line (full body renders below)", () => {
    const data = mapPostDetailScreenData(payload, { introDescription: false });

    expect(data.description).toBe("");
  });
});

describe("mapPostDetailScreenData sidebar", () => {
  function sidebarPost(slug: string, typeCategory: string | null = "berita"): ApiPost {
    return {
      id: slug.length,
      title: `Berita ${slug}`,
      slug,
      excerpt: null,
      content: null,
      post_type: "post",
      type_category: typeCategory,
      status: "published",
      featured_image_path: null,
      video_url: null,
      seo_title: null,
      seo_description: null,
      published_at: "2026-01-10T00:00:00.000Z",
      author_id: null,
      created_at: "2026-01-10T00:00:00.000Z",
      updated_at: "2026-01-10T00:00:00.000Z",
      deleted_at: null,
      pdf_viewer_enabled: true,
    };
  }

  const surveyItems = [{ title: "IKM 4.70", href: "/survei" }];

  it("defaults to empty sidebar fields when no sidebar option is passed", () => {
    const data = mapPostDetailScreenData(payload);

    expect(data.sidebarLatestItems).toEqual([]);
    expect(data.sidebarSurveyItems).toEqual([]);
    expect(data.sidebarSurveyFormUrl).toBe("");
  });

  it("uses the current category label for detail sections", () => {
    expect(mapPostDetailScreenData(payload).categoryLabel).toBe("Berita");

    const announcement = mapPostDetailScreenData({
      ...payload,
      post: { ...payload.post, type_category: "pengumuman" },
    });

    expect(announcement.categoryLabel).toBe("Pengumuman");
  });

  it("excludes current and cross-category posts from related and latest lists", () => {
    const data = mapPostDetailScreenData(payload, {
      sidebar: {
        latestPosts: [
          sidebarPost("berita-lampiran"),
          sidebarPost("berita-lain"),
          sidebarPost("pengumuman-lain", "pengumuman"),
        ],
      },
    });
    const relatedData = mapPostDetailScreenData({
      ...payload,
      related: [
        sidebarPost("berita-terkait"),
        sidebarPost("pengumuman-terkait", "pengumuman"),
      ],
    });

    expect(data.sidebarLatestItems.map((item) => item.href)).toEqual([
      "/berita/berita-lain",
    ]);
    expect(relatedData.relatedItems.map((item) => item.href)).toEqual([
      "/berita/berita-terkait",
    ]);
  });

  it("filters announcement latest items to announcements", () => {
    const data = mapPostDetailScreenData(
      { ...payload, post: { ...payload.post, type_category: "pengumuman" } },
      {
        sidebar: {
          latestPosts: [
            sidebarPost("berita-lain"),
            sidebarPost("pengumuman-lain", "pengumuman"),
          ],
        },
      },
    );

    expect(data.sidebarLatestItems.map((item) => item.href)).toEqual([
      "/pengumuman/pengumuman-lain",
    ]);
  });

  it("routes same-category related items to their category", () => {
    const data = mapPostDetailScreenData({
      ...payload,
      related: [sidebarPost("berita-lain")],
    });

    expect(data.relatedItems.map((item) => item.href)).toEqual([
      "/berita/berita-lain",
    ]);
  });

  it("caps the latest list at six items and excludes the current post", () => {
    const data = mapPostDetailScreenData(payload, {
      sidebar: {
        latestPosts: [
          sidebarPost("berita-lampiran"),
          ...["a", "b", "c", "d", "e", "f", "g"].map((s) => sidebarPost(`slug-${s}`)),
        ],
      },
    });

    expect(data.sidebarLatestItems).toHaveLength(6);
    expect(data.sidebarLatestItems.map((item) => item.href)).toEqual([
      "/berita/slug-a",
      "/berita/slug-b",
      "/berita/slug-c",
      "/berita/slug-d",
      "/berita/slug-e",
      "/berita/slug-f",
    ]);
  });

  it("passes survey items and form URL through", () => {
    const data = mapPostDetailScreenData(payload, {
      sidebar: { surveyItems, surveyFormUrl: "https://forms.example.com/s" },
    });

    expect(data.sidebarSurveyItems).toEqual(surveyItems);
    expect(data.sidebarSurveyFormUrl).toBe("https://forms.example.com/s");
  });
});

describe("mapPostDetailScreenData pdf viewer toggle (spec-feature-pdf-viewer-toggle §3.1 REQ-003)", () => {
  it("maps pdf_viewer_enabled onto the screen model", () => {
    const on = mapPostDetailScreenData({ ...payload, post: { ...payload.post, pdf_viewer_enabled: true } });
    expect(on.pdfViewerEnabled).toBe(true);

    const off = mapPostDetailScreenData({ ...payload, post: { ...payload.post, pdf_viewer_enabled: false } });
    expect(off.pdfViewerEnabled).toBe(false);
  });

  it("falls back to enabled on the missing-payload branch", () => {
    expect(mapPostDetailScreenData(null).pdfViewerEnabled).toBe(true);
  });
});

describe("mapPostDetailScreenData text wrapping", () => {
  const pasted = {
    ...payload,
    post: {
      ...payload.post,
      title: "Konstruksi\u00a0Hukum\u00a0Pembuktian",
      content: "<p>Pasal\u00a0184 KUHAP</p>",
      media: [],
    },
  };

  it("replaces non-breaking spaces in the title, crumb and body so they can wrap", () => {
    const data = mapPostDetailScreenData(pasted);

    expect(data.title).toBe("Konstruksi Hukum Pembuktian");
    expect(data.crumbs[1]?.label).toBe("Konstruksi Hukum Pembuktian");
    expect(data.bodyHtml).toBe(pasted.post.content);
    expect(sanitizeHtml(data.bodyHtml)).toBe("<p>Pasal 184 KUHAP</p>");
  });

  it("preserves link targets, file metadata and code when making prose breakable", () => {
    const content = '<a href="/a\u00a0b" data-file-name="a\u00a0b">a&#160;b</a><code>a\u00a0b</code>';
    const data = mapPostDetailScreenData({ ...payload, post: { ...payload.post, content } });

    expect(sanitizeHtml(data.bodyHtml)).toBe(content.replace("a&#160;b", "a b"));
  });

  it("lets list card titles wrap between the same words", () => {
    expect(mapPostListItem(pasted.post).title).toBe("Konstruksi Hukum Pembuktian");
  });
});
