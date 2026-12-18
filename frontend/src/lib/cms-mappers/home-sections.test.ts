import { describe, expect, it, vi } from "vitest";

import { mapHomeScreenData } from "@/lib/cms-mappers/home";
import {
  mapGallerySection,
  mapHeroSection,
  mapIntegrationsSection,
  mapSidebarSection,
  mapStatisticsSection,
  mapSurveySidebar,
  mapTopicTabsSection,
} from "@/lib/cms-mappers/home-sections";

import type {
  ApiApplication,
  ApiCaseStatistic,
  ApiHomepageResponse,
  ApiPost,
} from "@/lib/cms-types";

// resolveBrowserMediaUrl depends on browser env config; pin it so tests
// assert on the section mapping, not env resolution.
vi.mock("@/lib/api-config", () => ({
  resolveBrowserMediaUrl: (path: string | null | undefined) =>
    path ? `https://media.test${path}` : null,
}));

function emptyHomepage(overrides: Partial<ApiHomepageResponse> = {}): ApiHomepageResponse {
  return {
    settings: {},
    navigation: [],
    hero: { title: "", tagline: null, image: null, quick_links: [] },
    latest_topics: {},
    sidebar: {
      office_panels: [],
      innovation_banners: [],
      survey_links: [],
      ucapan: [],
      achievements: [],
    },
    statistics: { highlights: [] },
    gallery: [],
    surveys: [],
    visitor_stats: { total: 0, today: 0, week: 0, month: 0, year: 0 },
    integrations: { rss_items: [], youtube_items: [], sipp_items: [] },
    ...overrides,
  };
}

function application(name: string): ApiApplication {
  return {
    name,
    slug: name,
    description: null,
    url_link: "https://app.example.com",
    icon_path: null,
    banner_path: null,
    category: "layanan",
    location: "homepage",
    is_active: true,
  };
}

function post(slug: string, typeCategory: string): ApiPost {
  return {
    id: slug.length,
    title: `Post ${slug}`,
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
    published_at: "2026-09-01T00:00:00.000Z",
    author_id: null,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    deleted_at: null,
    pdf_viewer_enabled: true,
  };
}

function highlight(caseType: string): ApiCaseStatistic {
  return {
    period: "2026-09",
    case_type: caseType,
    classification: "Umum",
    sisa_bulan_lalu: 1,
    perkara_masuk: 2,
    putus: 1,
    minutasi: 1,
    belum_minutasi: 0,
    sisa: 2,
  };
}

describe("mapHeroSection", () => {
  it("falls back to defaults for a null payload", () => {
    const hero = mapHeroSection(null);

    expect(hero.heroTitle).toBe("Melayani Transparan, Akuntabel, dan Responsif");
    expect(hero.heroImage).toBe("/assets/hero-cleaner.jpg");
    expect(hero.applicationSlides).toEqual([]);
  });

  it("caps quick links at six and passes innovation banners through", () => {
    const hero = mapHeroSection(
      emptyHomepage({
        hero: {
          title: "Judul",
          tagline: "Tagline",
          image: "/storage/hero.jpg",
          quick_links: ["a", "b", "c", "d", "e", "f", "g"].map((n) => application(n)),
        },
        sidebar: {
          office_panels: [],
          innovation_banners: [application("inov")],
          survey_links: [],
          ucapan: [],
          achievements: [],
        },
      }),
    );

    expect(hero.applicationSlides).toHaveLength(6);
    expect(hero.heroImage).toBe("https://media.test/storage/hero.jpg");
    expect(hero.innovationBanners).toHaveLength(1);
  });
});

// ── SK-127: un-capped service links (view-only mapping mode) ────────────

describe("mapHeroSection un-capped service links", () => {
  const sevenLinks = emptyHomepage({
    hero: {
      title: "Judul",
      tagline: "Tagline",
      image: "/storage/hero.jpg",
      quick_links: ["a", "b", "c", "d", "e", "f", "g"].map((n) => application(n)),
    },
  });

  it("maps every configured quick link when the view opts out of the legacy cap", () => {
    const hero = mapHeroSection(sevenLinks, { applicationSlideLimit: "all" });

    expect(hero.applicationSlides).toHaveLength(7);
    expect(hero.applicationSlides[6]?.title).toBe("g");
  });

  it("keeps the legacy six-item carousel cap by default", () => {
    expect(mapHeroSection(sevenLinks).applicationSlides).toHaveLength(6);
  });
});

describe("mapTopicTabsSection", () => {
  it("passes every payload post through to a topic section without a frontend cap", () => {
    const posts = Array.from({ length: 6 }, (_, i) => post(`b-${i + 1}`, "berita"));
    const section = mapTopicTabsSection(emptyHomepage({ latest_topics: { berita: posts } }));

    const berita = section.latestTopicTabs.find((tab) => tab.id === "berita");
    expect(berita?.items).toHaveLength(6);
  });

  it("keeps tabs only for categories with posts", () => {
    const section = mapTopicTabsSection(
      emptyHomepage({ latest_topics: { berita: [post("b-1", "berita")] } }),
    );

    expect(section.latestTopicTabs.map((tab) => tab.label)).toEqual(["Berita"]);
  });

  it("orders tabs berita, kegiatan, pengumuman, relaas, artikel when all are populated (REQ-002, AC-002)", () => {
    const section = mapTopicTabsSection(
      emptyHomepage({
        latest_topics: {
          artikel: [post("a-1", "artikel")],
          relaas: [post("r-1", "relaas")],
          pengumuman: [post("p-1", "pengumuman")],
          kegiatan: [post("k-1", "kegiatan")],
          berita: [post("b-1", "berita")],
        },
      }),
    );

    expect(section.latestTopicTabs.map((tab) => tab.id)).toEqual([
      "berita",
      "kegiatan",
      "pengumuman",
      "relaas",
      "artikel",
    ]);
    expect(section.latestTopicTabs[4].items[0].href).toBe("/artikel/a-1");
    expect(section.latestTopicTabs[1].label).toBe("Kegiatan");
    expect(section.latestTopicTabs[1].items).toHaveLength(1);
  });

  it("keeps the current tab order when kegiatan is absent (AC-003)", () => {
    const section = mapTopicTabsSection(
      emptyHomepage({
        latest_topics: {
          berita: [post("b-1", "berita")],
          pengumuman: [post("p-1", "pengumuman")],
          relaas: [post("r-1", "relaas")],
        },
      }),
    );

    expect(section.latestTopicTabs.map((tab) => tab.id)).toEqual([
      "berita",
      "pengumuman",
      "relaas",
    ]);
  });

  it("drops an empty kegiatan slice instead of rendering an empty tab (DEC-1, AC-005)", () => {
    const section = mapTopicTabsSection(
      emptyHomepage({
        latest_topics: {
          berita: [post("b-1", "berita")],
          kegiatan: [],
          pengumuman: [post("p-1", "pengumuman")],
        },
      }),
    );

    expect(section.latestTopicTabs.map((tab) => tab.id)).toEqual(["berita", "pengumuman"]);
  });
});

describe("mapStatisticsSection", () => {
  it("derives all three shapes from the highlights", () => {
    const section = mapStatisticsSection(
      emptyHomepage({
        statistics: {
          highlights: [highlight("Pidana"), highlight("Pidana"), highlight("Perdata"), highlight("Hukum")],
        },
      }),
    );

    expect(section.caseStatisticsHighlights).toHaveLength(3);
    expect(section.caseStatisticsChart).toHaveLength(4);
    expect(section.caseStatisticGroups.keys.sort()).toEqual(["Hukum", "Perdata", "Pidana"]);
  });
});

describe("mapGallerySection", () => {
  it("accepts YouTube watch links and ignores unsafe or uncategorized sources", () => {
    const video = {
      title: "Film", media_type: "youtube_embed", video_category: "ptsp" as const,
      embed_url: "https://www.youtube.com/watch?v=abcdefghijk&list=test", file_path: null, thumbnail_path: null,
    };
    const section = mapGallerySection(emptyHomepage({ gallery: [
      video,
      { ...video, video_category: null },
      { ...video, embed_url: "https://example.org/embed/abcdefghijk" },
      { ...video, media_type: "video_upload", file_path: "javascript:alert(1)" },
    ] }));
    expect(section.galleryItems).toEqual([
      { category: "ptsp", type: "youtube_embed", src: "https://www.youtube-nocookie.com/embed/abcdefghijk" },
    ]);
  });

  it("excludes photos from homepage players", () => {
    const section = mapGallerySection(
      emptyHomepage({
        gallery: [1, 2, 3, 4, 5].map((i) => ({
          title: `Item ${i}`,
          file_path: null,
          file_url: "",
          thumbnail_path: null,
          embed_url: null,
          media_type: "image",
        })),
      }),
    );

    expect(section.galleryItems).toEqual([]);
  });
});

describe("mapIntegrationsSection", () => {
  it("sends only displayed RSS fields to the homepage but keeps video descriptions", () => {
    const data = mapHomeScreenData(emptyHomepage({
      integrations: {
        rss_items: [{
          title: "Court news",
          link_url: "https://court.example/news",
          source_name: "Court",
          published_at: "2026-09-01T12:00:00",
          summary: "unused RSS text".repeat(400),
        }],
        youtube_items: [{
          title: "Video",
          watch_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          embed_url: "https://www.youtube.com/embed/dQw4w9WgXcQ",
          thumbnail_url: null,
          summary: "Visible caption",
          published_at: null,
        }],
        sipp_items: [],
      },
    }));

    expect(JSON.stringify(data).includes("unused RSS text")).toBe(false);
    expect(data.rssItems).toEqual([{
      title: "Court news", href: "https://court.example/news", meta: "Court • 1 September 2026",
    }]);
    expect(data.youtubeItems[0].description).toBe("Visible caption");
  });

  it("drops RSS items with unsafe links", () => {
    const section = mapIntegrationsSection(
      emptyHomepage({
        integrations: {
          rss_items: [
            { title: "Aman", link_url: "https://ma.example.com/x", summary: null, published_at: "2026-09-01", source_name: "MA RI" },
            { title: "Jahat", link_url: "javascript:alert(1)", summary: null, published_at: null, source_name: "X" },
          ],
          youtube_items: [],
          sipp_items: [],
        },
      }),
    );

    expect(section.rssItems.map((item) => item.title)).toEqual(["Aman"]);
    expect(section.rssItems[0].meta).toBe("MA RI • 1 September 2026");
  });

  it("neutralizes unsafe youtube URLs (AUD-36)", () => {
    const section = mapIntegrationsSection(
      emptyHomepage({
        integrations: {
          rss_items: [],
          youtube_items: [
            {
              title: "Video",
              watch_url: "javascript:alert(1)",
              embed_url: "https://evil.example.com/embed",
              thumbnail_url: null,
              summary: null,
              published_at: null,
            },
          ],
          sipp_items: [],
        },
      }),
    );

    expect(section.youtubeItems[0].href).toBe("");
    expect(section.youtubeItems[0].embedUrl).toBe("about:blank");
  });

  it("serves synced YouTube embeds from the privacy-enhanced host", () => {
    const section = mapIntegrationsSection(
      emptyHomepage({
        integrations: {
          rss_items: [],
          youtube_items: [
            {
              title: "Video",
              watch_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              embed_url: "https://www.youtube.com/embed/dQw4w9WgXcQ",
              thumbnail_url: null,
              summary: null,
              published_at: null,
            },
          ],
          sipp_items: [],
        },
      }),
    );

    expect(section.youtubeItems[0].embedUrl).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    // The outbound watch link is a plain link, not a frame: leave it alone.
    expect(section.youtubeItems[0].href).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("sorts SIPP schedules newest hearing first", () => {
    const section = mapIntegrationsSection(
      emptyHomepage({
        integrations: {
          rss_items: [],
          youtube_items: [],
          sipp_items: [
            { hearing_date: "2026-09-01", hearing_time: null, case_number: "1", agenda: null, courtroom: null, parties_summary: null },
            { hearing_date: "2026-09-10", hearing_time: null, case_number: "2", agenda: "Sidang", courtroom: null, parties_summary: null },
          ],
        },
      }),
    );

    expect(section.scheduleItems.map((item) => item.case_number)).toEqual(["2", "1"]);
    expect(section.scheduleItems[1].agenda).toBe("-");
  });
});

describe("mapSurveySidebar (surveys section)", () => {
  it("formats titles, coerces max_score, and keeps all-null demographics absent", () => {
    const surveys = mapSurveySidebar(
      emptyHomepage({
        sidebar: {
          office_panels: [],
          innovation_banners: [],
          survey_links: [
            {
              survey_type: "ikm",
              period: "2026",
              score: "4.70",
              max_score: "5",
              link_detail: "/survei",
              summary: null,
              respondents_total: null,
              respondents_male: null,
              respondents_female: null,
              edu_tidak_sekolah: null,
              edu_sd: null,
              edu_smp: null,
              edu_sma_smk: null,
              edu_d1: null,
              edu_d2: null,
              edu_d3: null,
              edu_d4: null,
              edu_s1: null,
              edu_s2: null,
              edu_s3: null,
            },
          ],
          ucapan: [],
          achievements: [],
        },
        settings: { survey_form_url: "https://forms.example.com/s" },
      }),
    );

    expect(surveys.items[0].title).toBe("IKM 4.70");
    expect(surveys.items[0].scoreMax).toBe(5);
    expect(surveys.items[0].respondents).toBeNull();
    expect(surveys.formUrl).toBe("https://forms.example.com/s");
  });
});

describe("mapSidebarSection", () => {
  it("always renders the three constant slides even on an empty payload", () => {
    // survei/ucapan/prestasi slides carry non-empty descriptions, so they
    // exist with zero items; the office-hours fallback below is unreachable
    // in practice (pre-existing behavior, moved verbatim).
    const section = mapSidebarSection(emptyHomepage(), undefined, { items: [], formUrl: "" });

    expect(section.sidebarSlides.map((slide) => slide.id)).toEqual(["survei", "ucapan", "prestasi"]);
    expect(section.personnelProfiles).toEqual([]);
  });

  it("maps personnel profiles from the sidebar payload", () => {
    const homepage = emptyHomepage({
      sidebar: {
        office_panels: [],
        innovation_banners: [],
        survey_links: [],
        ucapan: [],
        achievements: [],
        personnel_profiles: [
          {
            id: 8,
            category: "role_model",
            name: "Siti",
            position: "Panitera",
            period: "2026",
            photo_url: "/storage/siti.jpg",
            href: "",
          },
          {
            id: 9,
            category: "change_agent",
            name: "Budi",
            position: "Juru Sita",
            period: "2026",
            photo_url: "/storage/budi.jpg",
            href: "",
          },
        ],
      },
    });

    const section = mapSidebarSection(homepage, homepage.settings, { items: [], formUrl: "" });

    expect(section.personnelProfiles).toEqual([
      {
        id: 8,
        category: "role_model",
        name: "Siti",
        position: "Panitera",
        period: "2026",
        photo_url: "https://media.test/storage/siti.jpg",
        href: "/halaman/profil-role-model",
      },
      {
        id: 9,
        category: "change_agent",
        name: "Budi",
        position: "Juru Sita",
        period: "2026",
        photo_url: "https://media.test/storage/budi.jpg",
        href: "/halaman/profil-agen-perubahan",
      },
    ]);
  });

  it("routes ucapan posts into the sidebar and pengumumanItems", () => {
    const homepage = emptyHomepage({
      sidebar: {
        office_panels: [{ title: "Kosong", description: null, meta: null }],
        innovation_banners: [],
        survey_links: [],
        ucapan: [post("selamat", "ucapan")],
        achievements: [post("piala", "prestasi")],
      },
    });

    const section = mapSidebarSection(homepage, homepage.settings, { items: [], formUrl: "" });

    // Blank office panel dropped; survei/ucapan/prestasi slides present.
    expect(section.sidebarSlides.map((slide) => slide.id)).toEqual(["survei", "ucapan", "prestasi"]);
    expect(section.pengumumanItems.map((item) => item.href)).toEqual(["/ucapan/selamat"]);
    expect(section.achievementItems.map((item) => item.href)).toEqual(["/prestasi/piala"]);
  });
});

describe("mapHomeScreenData composition", () => {
  it("still produces every section field from an empty payload", () => {
    const data = mapHomeScreenData(emptyHomepage());

    expect(Object.keys(data).sort()).toContain("sidebarSlides");
    expect(Object.keys(data).sort()).toContain("maklumatCards");
    expect(data.settings).toEqual({});
    expect(data.sidebarSlides.map((slide) => slide.id)).toEqual(["survei", "ucapan", "prestasi"]);
    expect(data.personnelProfiles).toEqual([]);
  });

  it("exposes every configured quick link to the home/detail production paths (SK-127)", () => {
    const data = mapHomeScreenData(
      emptyHomepage({
        hero: {
          title: "Judul",
          tagline: "Tagline",
          image: "/storage/hero.jpg",
          quick_links: ["a", "b", "c", "d", "e", "f", "g"].map((n) => application(n)),
        },
      }),
    );

    // The home screen and the berita/pengumuman detail frame both consume
    // mapHomeScreenData, so the legacy carousel cap must not clip here.
    expect(data.applicationSlides).toHaveLength(7);
  });
});
