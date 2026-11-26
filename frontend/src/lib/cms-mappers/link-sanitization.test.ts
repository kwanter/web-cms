import { describe, expect, it } from "vitest";

import { mapChromeViewModel } from "@/lib/cms-mappers/chrome";
import { mapSurveySidebar } from "@/lib/cms-mappers/home-sections";

import type { ApiHomepageResponse } from "@/lib/cms-types";

function makeHomepage(settings: Record<string, unknown>): ApiHomepageResponse {
  return {
    settings,
    visitor_stats: { total: 0, today: 0, week: 0, month: 0, year: 0 },
    navigation: [],
    hero: { title: "", tagline: "", image: null, quick_links: [] },
    homepage_slider: { autoplay: false, interval_ms: 5000, items: [] },
    latest_topics: { berita: [], kegiatan: [], pengumuman: [], relaas: [] },
    sidebar: {
      office_panels: [],
      personnel_profiles: [],
      innovation_banners: [],
      survey_links: [],
      ucapan: [],
      achievements: [],
    },
    statistics: { highlights: [] },
    gallery: [],
    surveys: [],
    integrations: {
      rss_items: [],
      youtube_items: [],
      sipp_items: [],
      health: { rss: null, youtube: null, sipp: null },
    },
  };
}

describe("public link settings sanitization", () => {
  it("drops javascript: and data: URIs from chrome link maps and survey URL", () => {
    const homepage = makeHomepage({
      social_links: {
        bad: "javascript:alert(1)",
        good: "https://instagram.com/pntanahgrogot",
      },
      footer_links: {
        bad: "data:text/html,<script>alert(1)</script>",
        good: "/halaman/profil",
      },
      footer_aph_links: {
        bad: "javascript:void(0)",
        good: "https://mahkamahagung.go.id/",
      },
      footer_layanan_links: {
        bad: "vbscript:msgbox(1)",
        good: "https://ecourt.mahkamahagung.go.id/",
      },
      sidebar_links: {
        bad: "javascript:alert(2)",
        good: "/jadwal-sidang",
      },
      survey_form_url: "javascript:alert(3)",
    });

    const chrome = mapChromeViewModel(homepage, { header: [], footer: [] });

    expect(chrome.settings.socialLinks).toEqual({
      good: "https://instagram.com/pntanahgrogot",
    });
    expect(chrome.settings.footerLinks).toEqual({
      good: "/halaman/profil",
    });
    expect(chrome.settings.footerAphLinks).toEqual({
      good: "https://mahkamahagung.go.id/",
    });
    expect(chrome.settings.footerLayananLinks).toEqual({
      good: "https://ecourt.mahkamahagung.go.id/",
    });
    expect(chrome.settings.sidebarLinks).toEqual({
      good: "/jadwal-sidang",
    });
    expect(chrome.settings.surveyFormUrl).toBe("");

    const surveySidebar = mapSurveySidebar(homepage);
    expect(surveySidebar.formUrl).toBe("");
  });
});
