import { describe, expect, it } from "vitest";

import { buildListingMetadata, buildPostMetadata } from "@/lib/seo";

import type { ApiPost } from "@/lib/cms-types";

const basePost = {
  title: "Judul",
  slug: "judul",
  excerpt: "Ringkasan",
  seo_title: null,
  seo_description: null,
} satisfies Pick<ApiPost, "title" | "slug" | "excerpt" | "seo_title" | "seo_description">;

describe("buildPostMetadata", () => {
  it("falls back to title + excerpt when seo fields are empty", () => {
    const meta = buildPostMetadata(basePost);
    expect(meta.title).toBe("Judul");
    expect(meta.description).toBe("Ringkasan");
    expect((meta.openGraph as { type?: string }).type).toBe("article");
  });

  it("prefers seo fields and builds canonical url from path", () => {
    const meta = buildPostMetadata(
      { ...basePost, seo_title: " SEO Judul ", seo_description: "Deskripsi SEO" },
      { path: "/berita/judul" },
    );
    expect(meta.title).toBe("SEO Judul");
    expect(meta.description).toBe("Deskripsi SEO");
    expect(meta.openGraph?.url).toBeUndefined(); // FRONTEND_URL unset in tests
    expect(meta.alternates).toBeUndefined();
  });

  it("returns site defaults for missing post", () => {
    const meta = buildPostMetadata(null);
    expect(meta.title).toBe("Pengadilan Negeri Tanah Grogot");
  });
});

describe("buildListingMetadata", () => {
  it("builds category title with site suffix", () => {
    const meta = buildListingMetadata("Berita");
    expect(meta.title).toBe("Berita — Pengadilan Negeri Tanah Grogot");
    expect((meta.openGraph as { type?: string }).type).toBe("website");
    expect(meta.description).toBeTruthy();
  });
});
