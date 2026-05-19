import { describe, expect, it } from "vitest";

import { mapHomeScreenData } from "@/lib/cms-mappers";

import type { ApiHomepageResponse, ApiPost } from "@/lib/cms-types";

function makePost(overrides: Partial<ApiPost>): ApiPost {
  return {
    id: 1,
    title: "Pengumuman Terkait Pelayanan PTSP Pengadilan Negeri Tanah Grogot",
    slug: "pengumuman-ptsp",
    excerpt: null,
    content: null,
    post_type: "post",
    type_category: "berita",
    status: "published",
    featured_image_path: null,
    video_url: null,
    published_at: "2026-05-13T00:00:00.000000Z",
    author: { name: "Humas" },
    media: [],
    created_at: "2026-05-13T00:00:00.000000Z",
    ...overrides,
  };
}

function makeHomepage(post: ApiPost): ApiHomepageResponse {
  return {
    settings: {},
    navigation: [],
    hero: {
      title: "PN Tanah Grogot",
      tagline: "Portal Resmi",
      image: null,
      quick_links: [],
    },
    latest_topics: {
      berita: [post],
    },
    sidebar: {
      office_panels: [],
      innovation_banners: [],
      survey_links: [],
      ucapan: [],
      achievements: [],
    },
    statistics: {
      highlights: [],
    },
    gallery: [],
    surveys: [],
    visitor_stats: {
      total: 0,
      today: 0,
      week: 0,
      month: 0,
    },
    integrations: {
      rss_items: [],
      youtube_items: [],
      sipp_items: [],
    },
  };
}

describe("homepage topic excerpts", () => {
  it("maps excerpt HTML to a short plain-text description", () => {
    const longHtml =
      "<p>Pengumuman <strong>PTSP</strong> &amp; pelayanan Pengadilan Negeri Tanah Grogot dibuka kembali pada Senin, 18 Mei 2026. Terima kasih atas pengertian masyarakat pencari keadilan. Petugas tetap melayani informasi melalui kanal resmi pengadilan selama periode pengumuman berlangsung.</p>";

    const data = mapHomeScreenData(makeHomepage(makePost({ excerpt: longHtml })));
    const description = data.latestTopicTabs[0]?.items[0]?.description;

    expect(description).toContain("Pengumuman PTSP & pelayanan");
    expect(description).not.toContain("<p>");
    expect(description).not.toContain("</p>");
    expect(description).not.toContain("<strong>");
    expect(description?.endsWith("…")).toBe(true);
    expect(description?.length).toBeLessThanOrEqual(161);
  });

  it("falls back to content when excerpt is empty and still strips HTML", () => {
    const data = mapHomeScreenData(makeHomepage(makePost({
      excerpt: "",
      content: "<p>Kenaikan Yesus Kristus menjadi pengingat tentang kasih dan pengharapan.</p>",
    })));

    expect(data.latestTopicTabs[0]?.items[0]?.description).toBe(
      "Kenaikan Yesus Kristus menjadi pengingat tentang kasih dan pengharapan.",
    );
  });
});
