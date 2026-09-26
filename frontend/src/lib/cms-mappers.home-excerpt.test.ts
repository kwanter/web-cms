import { describe, expect, it } from "vitest";

import { mapChromeViewModel, mapHomeScreenData, mapMaklumatScreenData } from "@/lib/cms-mappers";

import type { ApiHomepageResponse, ApiPost } from "@/lib/cms-types";

const authorFixture = {
  id: 1,
  nip: "19850101001",
  name: "Humas",
  role: "admin_it",
  is_active: true,
  last_login_at: null,
  created_at: "2026-05-13T00:00:00.000000Z",
  updated_at: "2026-05-13T00:00:00.000000Z",
};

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
    seo_title: null,
    seo_description: null,
    published_at: "2026-05-13T00:00:00.000000Z",
    author_id: 1,
    author: authorFixture,
    media: [],
    created_at: "2026-05-13T00:00:00.000000Z",
    updated_at: "2026-05-13T00:00:00.000000Z",
    deleted_at: null,
    pdf_viewer_enabled: true,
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
      year: 0,
    },
    integrations: {
      rss_items: [],
      youtube_items: [],
      sipp_items: [],
    },
  };
}

describe("homepage ketua greeting", () => {
  it("builds a default chairperson greeting widget", () => {
    const data = mapHomeScreenData(null);

    expect(data.ketuaGreeting.enabled).toBe(true);
    expect(data.ketuaGreeting.title).toBe("Pengantar Ketua");
    expect(data.ketuaGreeting.subtitle).toBe("Pengadilan Negeri Tanah Grogot");
    expect(data.ketuaGreeting.href).toBe("/halaman/pengantar-ketua");
    expect(data.ketuaGreeting.image).toBe("");
    expect(data.ketuaGreeting.excerpt.length).toBeGreaterThan(40);
  });

  it("uses CMS-managed chairperson greeting settings", () => {
    const homepage = makeHomepage(makePost({}));
    homepage.settings = {
      ketua_greeting_enabled: false,
      ketua_greeting_title: "Sambutan Ketua",
      ketua_greeting_subtitle: "PN Test",
      ketua_greeting_excerpt: "Sambutan ringkas dari pimpinan pengadilan.",
      ketua_greeting_name: "Dr. Ketua Test",
      ketua_greeting_role: "Ketua PN Test",
      ketua_greeting_image: "/storage/ketua/portrait.jpg",
      ketua_greeting_href: "/halaman/sambutan-ketua",
    };

    const data = mapHomeScreenData(homepage);

    expect(data.ketuaGreeting).toMatchObject({
      enabled: false,
      title: "Sambutan Ketua",
      subtitle: "PN Test",
      excerpt: "Sambutan ringkas dari pimpinan pengadilan.",
      name: "Dr. Ketua Test",
      role: "Ketua PN Test",
      href: "/halaman/sambutan-ketua",
    });
    expect(data.ketuaGreeting.image).toContain("/storage/ketua/portrait.jpg");
  });
});

describe("homepage maklumat cards", () => {
  it("builds two official maklumat service cards without latest posts", () => {
    const data = mapHomeScreenData(null);

    expect(data.maklumatCards).toHaveLength(2);
    expect(data.maklumatCards.map((card) => card.title)).toEqual([
      "Maklumat Pelayanan",
      "Maklumat Pelayanan Informasi",
    ]);
    expect(data.maklumatCards.every((card) => card.href === "/maklumat-pelayanan")).toBe(true);
    expect(data.maklumatCards.every((card) => card.description && card.description.length > 24)).toBe(true);
  });

  it("uses CMS-managed maklumat images when settings are available", () => {
    const homepage = makeHomepage(makePost({}));
    homepage.settings = {
      maklumat_publik_image: "/storage/maklumat/publik.jpg",
      maklumat_informasi_image: "/storage/maklumat/informasi.jpg",
    };

    const data = mapHomeScreenData(homepage);

    expect(data.maklumatCards[0]?.image).toContain("/storage/maklumat/publik.jpg");
    expect(data.maklumatCards[1]?.image).toContain("/storage/maklumat/informasi.jpg");
  });
});

describe("maklumat pelayanan production page mapper", () => {
  it("always returns two fixed production assets when CMS images are missing", () => {
    const settings = mapChromeViewModel(null, { header: [], footer: [] }).settings;

    const data = mapMaklumatScreenData(settings);

    expect(data.title).toBe("Maklumat Pelayanan Publik");
    expect(data.description).toContain("Komitmen Pengadilan Negeri Tanah Grogot");
    expect(data.assets).toHaveLength(2);
    expect(data.assets.map((asset) => asset.id)).toEqual(["publik", "informasi"]);
    expect(data.assets.map((asset) => asset.title)).toEqual([
      "Maklumat Pelayanan",
      "Maklumat Pelayanan Informasi",
    ]);
    expect(data.assets.every((asset) => asset.image === null)).toBe(true);
    expect(data.assets.every((asset) => asset.href === null)).toBe(true);
    expect(data.assets.every((asset) => asset.isConfigured === false)).toBe(true);
    expect(data.assets.every((asset) => asset.badge.length > 8)).toBe(true);
    expect(data.assets.every((asset) => asset.description.length > 40)).toBe(true);
  });

  it("maps configured CMS images to readable document cards", () => {
    const homepage = makeHomepage(makePost({}));
    homepage.settings = {
      maklumat_publik_image: "/storage/maklumat/publik.jpg",
      maklumat_informasi_image: "/storage/maklumat/informasi.jpg",
    };
    const settings = mapChromeViewModel(homepage, { header: [], footer: [] }).settings;

    const data = mapMaklumatScreenData(settings);

    expect(data.assets[0]).toMatchObject({
      id: "publik",
      title: "Maklumat Pelayanan",
      badge: "Standar Layanan",
      isConfigured: true,
    });
    expect(data.assets[0]?.image).toContain("/storage/maklumat/publik.jpg");
    expect(data.assets[0]?.href).toContain("/storage/maklumat/publik.jpg");
    expect(data.assets[1]).toMatchObject({
      id: "informasi",
      title: "Maklumat Pelayanan Informasi",
      badge: "Layanan Informasi Publik",
      isConfigured: true,
    });
    expect(data.assets[1]?.image).toContain("/storage/maklumat/informasi.jpg");
    expect(data.assets[1]?.href).toContain("/storage/maklumat/informasi.jpg");
  });
});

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
