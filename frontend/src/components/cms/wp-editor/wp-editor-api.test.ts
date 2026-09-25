import { describe, expect, it } from "vitest";

import {
  createEmptyWpDocument,
  mapAdminPostToWpDocument,
  mapWpDocumentToPayload,
} from "@/components/cms/wp-editor/wp-editor-api";

import type { WpEditorDocument } from "@/components/cms/wp-editor/wp-editor-types";
import type { AdminPost } from "@/lib/cms-admin-types";

function baseDoc(overrides: Partial<WpEditorDocument> = {}): WpEditorDocument {
  return {
    ...createEmptyWpDocument("post"),
    ...overrides,
  };
}

describe("mapWpDocumentToPayload", () => {
  it("builds the base post payload shape", () => {
    const payload = mapWpDocumentToPayload(
      baseDoc({
        id: 7,
        title: "Judul Berita",
        slug: "judul-berita",
        excerpt: "Ringkasan",
        contentHtml: "<p>isi</p>",
        typeCategory: "kegiatan",
        categories: ["A"],
        tags: ["B"],
        featuredImagePath: "/storage/hero.jpg",
        videoUrl: "https://youtu.be/x",
        status: "draft",
      }),
    );

    expect(payload).toEqual({
      title: "Judul Berita",
      slug: "judul-berita",
      excerpt: "Ringkasan",
      content: "<p>isi</p>",
      type_category: "kegiatan",
      categories: ["A"],
      tags: ["B"],
      status: "draft",
      featured_image_path: "/storage/hero.jpg",
      video_url: "https://youtu.be/x",
      published_at: null,
      pdf_viewer_enabled: true,
    });
  });

  it("carries an explicit pdf viewer toggle value into the payload (spec-feature-pdf-viewer-toggle §3.3 REQ-008)", () => {
    expect(mapWpDocumentToPayload(baseDoc({ pdfViewerEnabled: false })).pdf_viewer_enabled).toBe(false);
    expect(mapWpDocumentToPayload(baseDoc({ pdfViewerEnabled: true })).pdf_viewer_enabled).toBe(true);
  });

  it("sends the toggle for page documents too (REQ-008 covers both editors)", () => {
    const pagePayload = mapWpDocumentToPayload(baseDoc({ type: "page", pdfViewerEnabled: false }));
    expect(pagePayload.pdf_viewer_enabled).toBe(false);
  });

  it("omits post-only fields for page documents", () => {
    const payload = mapWpDocumentToPayload(baseDoc({ type: "page" }));
    expect(payload.type_category).toBeUndefined();
    expect(payload.categories).toBeUndefined();
    expect(payload.tags).toBeUndefined();
    expect(payload.featured_image_path).toBeUndefined();
    expect(payload.video_url).toBeUndefined();
  });

  it("falls back to Tanpa Judul when title is empty", () => {
    const payload = mapWpDocumentToPayload(baseDoc({ title: "  " }));
    expect(payload.title).toBe("Tanpa Judul");
  });

  it("omits slug when empty so the backend generates it", () => {
    const payload = mapWpDocumentToPayload(baseDoc({ slug: "  " }));
    expect(payload.slug).toBeUndefined();
  });

  it("sets published_at for scheduled documents", () => {
    const payload = mapWpDocumentToPayload(
      baseDoc({ status: "scheduled", publishedAt: "2026-09-01T08:00:00.000Z" }),
    );
    expect(payload.published_at).toBe("2026-09-01T08:00:00.000Z");
  });

  it("sets published_at (when present) for published documents", () => {
    expect(
      mapWpDocumentToPayload(
        baseDoc({ status: "published", publishedAt: "2026-09-01T08:00:00.000Z" }),
      ).published_at,
    ).toBe("2026-09-01T08:00:00.000Z");
    expect(
      mapWpDocumentToPayload(baseDoc({ status: "published", publishedAt: null })).published_at,
    ).toBeUndefined();
  });

  it("sets published_at to null for draft documents", () => {
    const payload = mapWpDocumentToPayload(baseDoc({ status: "draft" }));
    expect(payload.published_at).toBeNull();
  });
});

describe("mapAdminPostToWpDocument", () => {
  it("defaults typeCategory to berita for posts and normalizes status", () => {
    const doc = mapAdminPostToWpDocument(
      "post",
      {
        id: 1,
        title: "Judul",
        slug: "judul",
        status: "pending",
        content: "<p>x</p>",
      } as unknown as AdminPost,
    );
    expect(doc.typeCategory).toBe("berita");
    expect(doc.status).toBe("draft");
  });

  it("maps pdf_viewer_enabled and falls back to enabled when absent (deploy skew)", () => {
    const doc = mapAdminPostToWpDocument("post", {
      id: 2,
      title: "Off",
      slug: "off",
      status: "draft",
      content: "",
      pdf_viewer_enabled: false,
    } as AdminPost);
    expect(doc.pdfViewerEnabled).toBe(false);

    const legacy = mapAdminPostToWpDocument("post", {
      id: 3,
      title: "Legacy",
      slug: "legacy",
      status: "draft",
      content: "",
    } as unknown as AdminPost);
    expect(legacy.pdfViewerEnabled).toBe(true);
  });
});
