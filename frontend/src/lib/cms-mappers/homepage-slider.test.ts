import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mapHomeScreenData } from "@/lib/cms-mappers/home";
import { mapHomepageSliderSection } from "@/lib/cms-mappers/homepage-slider";

import type { ApiHomepageResponse, ApiHomepageSlide } from "@/lib/cms-types";

function slide(overrides: Partial<ApiHomepageSlide> = {}): ApiHomepageSlide {
  return {
    id: 7,
    image_url: "/storage/media/notice.jpg",
    image_alt: "Court service desk",
    title: "Service notice",
    description: "The service desk opens at 8 AM.",
    button_label: "Read notice",
    button_url: "/notices/service?lang=id#hours",
    ...overrides,
  };
}

function homepage(items: ApiHomepageSlide[] = []): ApiHomepageResponse {
  return {
    settings: {},
    navigation: [],
    hero: { title: "Court banner", tagline: null, image: "/assets/banner.jpg", quick_links: [] },
    homepage_slider: { autoplay: true, interval_ms: 8500, items },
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
  };
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "https://media.example.test");
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://cms-api.example.test/api/v1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("mapHomepageSliderSection", () => {
  it("returns empty rollout defaults for a null homepage", () => {
    expect(mapHomepageSliderSection(null)).toEqual({
      autoplay: false, intervalMs: 6000, items: [],
    });
  });

  it("accepts an older backend without a slider section", () => {
    const legacy = homepage();
    delete legacy.homepage_slider;

    expect(mapHomepageSliderSection(legacy)).toEqual({
      autoplay: false, intervalMs: 6000, items: [],
    });
  });

  it("keeps configured playback for an empty collection", () => {
    expect(mapHomepageSliderSection(homepage())).toEqual({
      autoplay: true, intervalMs: 8500, items: [],
    });
  });

  it("maps public fields without changing alt text, order, or CTA destination", () => {
    const result = mapHomepageSliderSection(homepage([
      slide({ image_alt: "  Exact slide-specific alt  ", title: "<b>Service notice</b>" }),
      slide({ id: 3, button_label: null, button_url: null }),
    ]));

    expect(result).toEqual({
      autoplay: true,
      intervalMs: 8500,
      items: [
        {
          id: 7,
          imageUrl: "https://media.example.test/storage/media/notice.jpg",
          imageAlt: "  Exact slide-specific alt  ",
          title: "<b>Service notice</b>",
          description: "The service desk opens at 8 AM.",
          buttonLabel: "Read notice",
          buttonUrl: "/notices/service?lang=id#hours",
        },
        {
          id: 3,
          imageUrl: "https://media.example.test/storage/media/notice.jpg",
          imageAlt: "Court service desk",
          title: "Service notice",
          description: "The service desk opens at 8 AM.",
          buttonLabel: null,
          buttonUrl: null,
        },
      ],
    });
  });

  it.each([
    ["/storage/media/notice.jpg", "https://media.example.test/storage/media/notice.jpg"],
    ["storage/media/notice.jpg", "https://media.example.test/storage/media/notice.jpg"],
    ["media/notice.jpg", "https://media.example.test/storage/media/notice.jpg"],
    ["https://media.example.test/storage/absolute.jpg", "https://media.example.test/storage/absolute.jpg"],
  ])("resolves public image %s without using the CMS API origin", (imageUrl, expected) => {
    const result = mapHomepageSliderSection(homepage([slide({ image_url: imageUrl })]));
    expect(result.items[0].imageUrl).toBe(expected);
  });

  it.each([
    "/notices/service?filter=office%20hours#details",
    "/",
    "https://court.example.test/notices?id=7#hours",
    "http://court.example.test/notices",
  ])("preserves safe CTA %s", (buttonUrl) => {
    const result = mapHomepageSliderSection(homepage([slide({ button_url: buttonUrl })]));
    expect(result.items[0].buttonUrl).toBe(buttonUrl);
    expect(result.items[0].buttonLabel).toBe("Read notice");
  });

  it.each([
    "//outside.example.test/notice", "\\outside.example.test/notice",
    "/\\outside.example.test/notice", "/notices\n/notice", "/notices\t/notice",
    "javascript:alert(1)", "data:text/html,notice", "ftp://outside.example.test/notice",
    "notices/service", "https:///outside.example.test", "https://",
    "https://user:password@outside.example.test/notice", "/notices/%zz",
    "", "   ",
  ])("drops an unsafe legacy CTA %j but retains valid slide content", (buttonUrl) => {
    const result = mapHomepageSliderSection(homepage([slide({ button_url: buttonUrl })]));
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      title: "Service notice",
      imageAlt: "Court service desk",
      buttonLabel: null,
      buttonUrl: null,
    });
  });

  it.each([null, "", "   "])("drops an unpaired CTA label %j", (label) => {
    const result = mapHomepageSliderSection(homepage([slide({ button_label: label })]));
    expect(result.items[0].buttonLabel).toBeNull();
    expect(result.items[0].buttonUrl).toBeNull();
  });

  it.each([
    "", "//outside.example.test/image.jpg", "/\\outside.example.test/image.jpg",
    "javascript:alert(1)", "data:image/png;base64,invalid", "ftp://outside.example.test/image.jpg",
    "https:///outside.example.test/image.jpg", "/storage/bad%zz.jpg",
  ])("omits invalid legacy image URL %j without inventing a fallback slide", (imageUrl) => {
    const result = mapHomepageSliderSection(homepage([
      slide({ image_url: imageUrl }), slide({ id: 8 }),
    ]));
    expect(result.items.map((item) => item.id)).toEqual([8]);
  });
});

describe("homepage slider composition", () => {
  it("maps null homepage to an empty slider while retaining the banner", () => {
    const result = mapHomeScreenData(null);
    expect(result.homepageSlider).toEqual({ autoplay: false, intervalMs: 6000, items: [] });
    expect(result.heroImage).toBe("/assets/hero-cleaner.jpg");
  });

  it("composes the slider without replacing the existing banner", () => {
    const result = mapHomeScreenData(homepage([slide()]));
    expect(result.homepageSlider?.items[0]).toMatchObject({
      id: 7, imageUrl: "https://media.example.test/storage/media/notice.jpg",
    });
    expect(result.heroTitle).toBe("Court banner");
    expect(result.heroImage).toBe("/assets/banner.jpg");
  });
});
