import { describe, expect, it } from "vitest";

import { mapStaticPageScreenData } from "@/lib/cms-mappers/pages";
import { sanitizeHtml } from "@/lib/sanitize-html";

import type { ApiPageDetailResponse } from "@/lib/cms-types";

const pagePayload = (pdfViewerEnabled: boolean): ApiPageDetailResponse => ({
  page: {
    id: 2,
    title: "Profil",
    slug: "profil",
    excerpt: null,
    content: '<div class="wp-attachment" data-file-mime="application/pdf" data-file-name="sop.pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>',
    post_type: "page",
    type_category: null,
    status: "published",
    featured_image_path: null,
    video_url: null,
    seo_title: null,
    seo_description: null,
    published_at: "2026-01-15T00:00:00.000Z",
    author_id: null,
    pdf_viewer_enabled: pdfViewerEnabled,
    created_at: "2026-01-15T00:00:00.000Z",
    updated_at: "2026-01-15T00:00:00.000Z",
    deleted_at: null,
  },
});

describe("mapStaticPageScreenData pdf viewer toggle (spec-feature-pdf-viewer-toggle §3.1 REQ-003)", () => {
  it("maps pdf_viewer_enabled onto the static page screen model", () => {
    expect(mapStaticPageScreenData(pagePayload(true)).pdfViewerEnabled).toBe(true);
    expect(mapStaticPageScreenData(pagePayload(false)).pdfViewerEnabled).toBe(false);
  });

  it("defaults pdfViewerEnabled to true when the field is absent (deploy skew, plan v1.1 REQ-002)", () => {
    const page: ApiPageDetailResponse["page"] = { ...pagePayload(true).page };
    delete (page as { pdf_viewer_enabled?: unknown }).pdf_viewer_enabled;

    expect(mapStaticPageScreenData({ page }).pdfViewerEnabled).toBe(true);
  });
});

describe("mapStaticPageScreenData ketua profile", () => {
  const ketuaPayload = (): ApiPageDetailResponse => ({
    page: { ...pagePayload(true).page, slug: "pengantar-ketua", title: "Pengantar Ketua" },
  });

  it("passes the supplied ketua profile through on the ketua variant", () => {
    const profile = { image: "https://api.example/storage/ketua/p.jpg", name: "Andi Hardiansyah" };

    expect(mapStaticPageScreenData(ketuaPayload(), profile).ketuaProfile).toEqual(profile);
  });

  it("falls back to a null profile when no settings profile is supplied", () => {
    expect(mapStaticPageScreenData(ketuaPayload()).ketuaProfile).toBeNull();
  });

  it("ignores a supplied profile on non-ketua pages", () => {
    const profile = { image: "https://api.example/storage/ketua/p.jpg", name: "Andi Hardiansyah" };

    expect(mapStaticPageScreenData(pagePayload(true), profile).ketuaProfile).toBeNull();
  });
});

describe("mapStaticPageScreenData text wrapping", () => {
  it("replaces non-breaking spaces in the title and body so they can wrap", () => {
    const page = {
      ...pagePayload(true).page,
      title: "Sejarah\u00a0Pengadilan",
      content: "<p>Lintang 0\u00a00&nbsp;45</p>",
    };
    const data = mapStaticPageScreenData({ page });

    expect(data.title).toBe("Sejarah Pengadilan");
    expect(data.bodyHtml).toBe(page.content);
    expect(sanitizeHtml(data.bodyHtml)).toBe("<p>Lintang 0 0 45</p>");
  });
});
