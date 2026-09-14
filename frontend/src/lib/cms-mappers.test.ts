import { describe, expect, it } from "vitest";

import {
  mapChromeViewModel,
  mapHomeScreenData,
  mapPostDetailScreenData,
  mapStaticPageScreenData,
} from "@/lib/cms-mappers";

import type { ApiHomepageResponse, ApiNavigationResponse, ApiPageDetailResponse, ApiPostDetailResponse } from "@/lib/cms-types";

const authorFixture = (name: string) => ({
  id: 1,
  nip: "19850101001",
  name,
  role: "admin_it",
  is_active: true,
  last_login_at: null,
  created_at: "2026-01-01 00:00:00",
  updated_at: "2026-01-01 00:00:00",
});

describe("cms mappers", () => {
  it("maps homepage and navigation data into chrome props", () => {
    const homepage: ApiHomepageResponse = {
      settings: {
        site_title: "PN Tanah Grogot",
        formal_title: "Mahkamah Agung Republik Indonesia",
        tagline: "Portal publik modern",
        phone: "(0543) 21012",
        email: "pn@example.test",
        address: "Jl. Sudirman",
        service_hours: "08.00 - 16.00 WITA",
        office_hours_text: "Senin - Jumat",
        sidebar_notes: "Catatan",
        wa_number: "62811",
        social_links: { instagram: "https://instagram.test/pn" },
        footer_links: { Profil: "/halaman/profil-layanan" },
        footer_aph_links: { Kejaksaan: "https://kejaksaan.test" },
        footer_contact_items: { PTSP: "08.00 - 16.00" },
        footer_map_embed: "<iframe></iframe>",
        sidebar_links: {},
        maklumat_publik_image: "/assets/maklumat.jpg",
        maklumat_informasi_image: "/assets/maklumat2.jpg",
        accessibility_defaults: { fontScale: "1" },
      },
      navigation: [],
      hero: {
        title: "Melayani Transparan",
        tagline: "Cepat dan akuntabel",
        image: null,
        quick_links: [],
      },
      latest_topics: {},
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
        total: 100,
        today: 5,
        week: 25,
        month: 80,
        year: 500,
      },
      integrations: {
        rss_items: [],
        youtube_items: [],
        sipp_items: [],
      },
    };
    const navigation: ApiNavigationResponse = {
      header: [
        {
          label: "Beranda",
          url: "/",
          target: "_self",
          children: [
            {
              label: "Profil",
              url: "/halaman/profil-layanan",
              target: "_self",
              children: [],
            },
          ],
        },
      ],
      footer: [{ label: "Hubungi Kami", url: "/hubungi-kami" }],
    };

    const chrome = mapChromeViewModel(homepage, navigation);

    expect(chrome.settings.title).toBe("PN Tanah Grogot");
    expect(chrome.settings.visitorStats.total).toBe(100);
    expect(chrome.settings.waNumber).toBe("62811");
    expect(chrome.headerMenu[0]).toMatchObject({
      label: "Beranda",
      href: "/",
      target: "_self",
      children: [{ label: "Profil", href: "/halaman/profil-layanan" }],
    });
    expect(chrome.footerMenu[0]).toMatchObject({
      label: "Hubungi Kami",
      href: "/hubungi-kami",
      target: "_self",
    });
  });

  it("maps homepage payload into home screen content", () => {
    const homepage: ApiHomepageResponse = {
      settings: {
        office_hours_text: "Senin - Jumat",
        sidebar_notes: "Catatan",
      },
      navigation: [],
      hero: {
        title: "Melayani Transparan",
        tagline: "Cepat dan akuntabel",
        image: "/assets/hero-custom.jpg",
        quick_links: [
          {
            name: "PTSP Online",
            slug: "ptsp-online",
            description: "Layanan digital resmi",
            url_link: "/ptsp-online",
            icon_path: null,
            banner_path: null,
            category: "layanan",
            location: "homepage",
            is_active: true,
          },
        ],
      },
      latest_topics: {
        berita: [
          {
            id: 1,
            title: "Berita utama",
            slug: "berita-utama",
            excerpt: "Ringkasan berita",
            content: "<p>Konten berita</p>",
            post_type: "post",
            type_category: "berita",
            status: "published",
            featured_image_path: null,
            video_url: null,
            seo_title: null,
            seo_description: null,
            published_at: "2026-03-13 00:00:00",
            author_id: 1,
            author: authorFixture("Humas"),
            media: [],
            created_at: "2026-03-13 00:00:00",
            updated_at: "2026-03-13 00:00:00",
            deleted_at: null,
          },
        ],
      },
      sidebar: {
        office_panels: [
          {
            title: "Jam Pelayanan",
            description: "Senin - Jumat",
            meta: "08.00 - 16.00 WITA",
          },
        ],
        innovation_banners: [
          {
            name: "Jadwal Sidang",
            slug: "jadwal-sidang",
            description: "Banner inovasi resmi",
            url_link: "/jadwal-sidang",
            icon_path: null,
            banner_path: null,
            category: "inovasi_internal",
            location: "sidebar",
            is_active: true,
          },
        ],
        survey_links: [
          {
            survey_type: "skm",
            period: "2026-Q1",
            score: 91.2,
            max_score: 100,
            link_detail: "/survei",
            summary: "Kepuasan publik meningkat.",
            respondents_total: 120,
            respondents_male: 52,
            respondents_female: 68,
            edu_tidak_sekolah: 0,
            edu_sd: 30,
            edu_smp: 50,
            edu_sma_smk: 40,
            edu_d1: 3,
            edu_d2: 2,
            edu_d3: 6,
            edu_d4: 4,
            edu_s1: 18,
            edu_s2: 3,
            edu_s3: 1,
          },
        ],
        ucapan: [],
        achievements: [],
      },
      statistics: {
        highlights: [
          {
            period: "2026-03",
            case_type: "pidana",
            classification: "Perkara Masuk",
            perkara_masuk: 148,
            sisa_bulan_lalu: 15,
            putus: 120,
            minutasi: 100,
            belum_minutasi: 20,
            sisa: 43,
          },
        ],
      },
      gallery: [
        {
          title: "Dokumentasi Kegiatan",
          file_path: null,
          thumbnail_path: null,
          embed_url: null,
          media_type: "image",
        },
      ],
      surveys: [],
      visitor_stats: {
        total: 0,
        today: 0,
        week: 0,
        month: 0,
        year: 0,
      },
      integrations: {
        rss_items: [
          {
            title: "RSS MA",
            link_url: "https://example.test/rss",
            summary: "Ringkasan RSS",
            published_at: "2026-03-13 00:00:00",
            source_name: "Mahkamah Agung",
          },
        ],
        youtube_items: [
          {
            title: "Video Layanan",
            watch_url: "https://www.youtube.com/watch?v=1",
            embed_url: "https://www.youtube.com/embed/1",
            thumbnail_url: null,
            summary: "Video resmi",
            published_at: "2026-03-13 00:00:00",
          },
        ],
        sipp_items: [
          {
            hearing_date: "2026-03-13",
            hearing_time: "08:30",
            case_number: "12/Pdt.G/2026/PN.Tgt",
            agenda: "Mediasi",
            courtroom: "Ruang 1",
            parties_summary: "A vs B",
          },
        ],
      },
    };

    const home = mapHomeScreenData(homepage);

    expect(home.heroTitle).toBe("Melayani Transparan");
    expect(home.applicationSlides[0]?.title).toBe("PTSP Online");
    expect(home.sidebarSlides[0]?.title).toBe("Jam Pelayanan");
    expect(home.latestTopicTabs[0]?.items[0]?.title).toBe("Berita utama");
    expect(home.caseStatisticsHighlights[0]?.value).toBe("43");
    expect(home.caseStatisticsChart[0]?.value).toBe(148);
    expect(home.youtubeItems[0]?.title).toBe("Video Layanan");
    expect(home.youtubeItems[0]?.embedUrl).toContain("/embed/1");
    expect(home.scheduleItems[0]?.case_number).toBe("12/Pdt.G/2026/PN.Tgt");
    expect(home.innovationBanners[0]?.title).toBe("Jadwal Sidang");
  });

  it("maps post detail payload into article props", () => {
    const payload: ApiPostDetailResponse = {
      post: {
        id: 1,
        title: "Pelayanan terpadu",
        slug: "pelayanan-terpadu",
        excerpt: "Ringkasan konten",
        content: "<p>Isi artikel</p>",
        post_type: "post",
        type_category: "berita",
        status: "published",
        featured_image_path: null,
        video_url: null,
        seo_title: null,
        seo_description: null,
        published_at: "2026-03-12 00:00:00",
        author_id: 1,
        author: authorFixture("Tim Humas"),
        media: [
          {
            title: "Dokumentasi",
            file_path: "/storage/media/doc.jpg",
            embed_url: null,
            caption: "Foto kegiatan",
            media_type: "image",
            mime_type: "image/jpeg",
          },
        ],
        created_at: "2026-03-12 00:00:00",
        updated_at: "2026-03-12 00:00:00",
        deleted_at: null,
      },
      related: [],
    };

    const detail = mapPostDetailScreenData(payload);

    expect(detail.title).toBe("Pelayanan terpadu");
    expect(detail.metaItems[1]?.value).toBe("Tim Humas");
    expect(detail.description).toBe("Ringkasan konten");
    expect(detail.description).not.toContain("<");
    expect(detail.bodyHtml).toContain("Isi artikel");
    expect(detail.mediaItems[0]?.alt).toBe("Dokumentasi");
  });
  it("strips html from page intro and omits slug from meta", () => {
    const payload: ApiPageDetailResponse = {
      page: {
        id: 2,
        title: "Tugas dan Fungsi",
        slug: "tugas-dan-fungsi",
        excerpt: "<p>Tugas dan Fungsi Pengadilan</p>",
        content: "<p>Isi halaman</p>",
        post_type: "page",
        type_category: null,
        status: "published",
        featured_image_path: null,
        video_url: null,
        seo_title: null,
        seo_description: null,
        published_at: "2026-07-17 00:00:00",
        author_id: 2,
        author: authorFixture("Admin PN Tanah Grogot"),
        media: [],
        created_at: "2026-07-17 00:00:00",
        updated_at: "2026-07-17 00:00:00",
        deleted_at: null,
      },
    };

    const detail = mapStaticPageScreenData(payload);

    expect(detail.description).toBe("Tugas dan Fungsi Pengadilan");
    expect(detail.description).not.toContain("<");
    expect(detail.metaItems.map((item) => item.label)).not.toContain("Slug");
  });
  it("preview mode drops the page intro description", () => {
    const payload: ApiPageDetailResponse = {
      page: {
        id: 2,
        title: "Tugas dan Fungsi",
        slug: "tugas-dan-fungsi",
        excerpt: "<p>Tugas dan Fungsi Pengadilan</p>",
        content: "<p>Isi halaman</p>",
        post_type: "page",
        type_category: null,
        status: "published",
        featured_image_path: null,
        video_url: null,
        seo_title: null,
        seo_description: null,
        published_at: "2026-07-17 00:00:00",
        author_id: 2,
        author: authorFixture("Admin PN Tanah Grogot"),
        media: [],
        created_at: "2026-07-17 00:00:00",
        updated_at: "2026-07-17 00:00:00",
        deleted_at: null,
      },
    };

    const detail = mapStaticPageScreenData(payload, { introDescription: false });

    expect(detail.description).toBe("");
    expect(detail.bodyHtml).toContain("Isi halaman");
  });
});
