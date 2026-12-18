import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createPostDetailPage } from "@/app/(public)/_shared/create-post-detail-page";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";

import type { PostDetailScreenData } from "@/lib/cms-types";

const { getPostMock, getPostsMock, getHomepageMock, mapPostDetailScreenDataMock } = vi.hoisted(() => ({
  getPostMock: vi.fn(),
  getPostsMock: vi.fn(),
  getHomepageMock: vi.fn(),
  mapPostDetailScreenDataMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getPost: getPostMock,
  getPosts: getPostsMock,
  getHomepage: getHomepageMock,
}));

vi.mock("@/lib/cms-mappers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  mapPostDetailScreenData: (
    post: unknown,
    options: { sidebar: { latestPosts?: unknown[]; surveyItems: PostDetailScreenData["sidebarSurveyItems"] } },
  ): PostDetailScreenData => {
    mapPostDetailScreenDataMock(post, options);
    return {
      breadcrumb: "Berita",
      categoryLabel: "Berita",
      crumbs: [{ label: "Berita", href: "/berita" }],
      title: "Sidang perdana berjalan tertib",
      description: "Ringkasan.",
      metaItems: [],
      bodyHtml: "<p>Isi berita.</p>",
      mediaItems: [],
      relatedItems: [],
      heroImage: null,
      sidebarLatestItems: [{ title: "Berita lain", meta: "Berita", href: "/berita/lain" }],
      sidebarSurveyItems: options.sidebar.surveyItems,
      sidebarSurveyFormUrl: "",
      pdfViewerEnabled: false,
    };
  },
}));

const homepagePayload = {
  settings: {
    service_hours_mon_thu: "07.30 — 15.30 WITA",
    sidebar_links: { "Mahkamah Agung RI": "https://mahkamahagung.go.id" },
    social_links: { YouTube: "https://youtube.test/@pn" },
  },
  hero: { title: "", tagline: null, image: null, quick_links: [] },
  sidebar: {
    office_panels: [],
    innovation_banners: [],
    survey_links: [],
    ucapan: [],
    achievements: [],
  },
  visitor_stats: { total: 150234, today: 0, week: 512, month: 4210, year: 38120 },
};

function renderDetailFactory() {
  const { default: DetailPage } = createPostDetailPage("/berita");
  return DetailPage({ params: Promise.resolve({ slug: "contoh" }) });
}

describe("createPostDetailPage supporting carry-through (SK-127)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders every service and the survey without reading homepage feeds", async () => {
    getPostMock.mockResolvedValue({ post: { id: 1 } });
    getPostsMock.mockResolvedValue({ data: [] });
    getHomepageMock.mockResolvedValue({
      ...homepagePayload,
      hero: {
        ...homepagePayload.hero,
        image: "https://media.test/banner.jpg",
        quick_links: Array.from({ length: 8 }, (_, i) => ({ name: `Service ${i}`, url_link: `/service/${i}` })),
      },
      sidebar: {
        ...homepagePayload.sidebar,
        survey_links: [{ survey_type: "ikm", score: 91, period: "2026" }],
      },
      get integrations() {
        throw new Error("Article rendering must not traverse RSS feeds");
      },
    });

    const { props } = await renderDetailFactory();
    expect(props.frame.bannerImage).toBe("https://media.test/banner.jpg");
    expect(props.frame.services).toHaveLength(8);
    expect(props.frame.services[7]).toMatchObject({ title: "Service 7", href: "/service/7" });
    expect(props.data.sidebarSurveyItems[0].title).toBe("IKM 91");
  });

  it("keeps the default banner and no services when the homepage is absent", async () => {
    getPostMock.mockResolvedValue({ post: { id: 1 } });
    getPostsMock.mockResolvedValue({ data: [] });
    getHomepageMock.mockResolvedValue(null);

    const { props } = await renderDetailFactory();
    expect(props.frame.bannerImage).toBe("/assets/hero-cleaner.jpg");
    expect(props.frame.services).toEqual([]);
  });

  it("returns the not-found boundary for a missing post", async () => {
    getPostMock.mockResolvedValue(null);
    getPostsMock.mockResolvedValue({ data: [] });
    getHomepageMock.mockResolvedValue(homepagePayload);

    await expect(renderDetailFactory()).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it("passes existing homepage data into the detail supporting sidebar", async () => {
    getPostMock.mockResolvedValue({ post: { id: 1 } });
    getPostsMock.mockResolvedValue({ data: [] });
    getHomepageMock.mockResolvedValue(homepagePayload);

    const ui = await renderDetailFactory();
    const { container } = render(<PublicTranslationProvider>{ui}</PublicTranslationProvider>);

    // Homepage-sourced supporting info reaches the detail sidebar.
    expect(screen.getByText("07.30 — 15.30 WITA")).toBeInTheDocument();
    expect(screen.getByText("Tautan Resmi")).toBeInTheDocument();
    expect(screen.getByText("Mahkamah Agung RI")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /youtube/i })).toBeInTheDocument();
    expect(screen.getByText("Statistik Pengunjung Website")).toBeInTheDocument();
    const todayRow = screen.getByText("Hari ini").closest("div");
    expect(todayRow?.textContent).toContain("0");

    // The shared frame (banner + services) is still carried through.
    expect(
      screen.getByRole("img", { name: "Banner utama Pengadilan Negeri Tanah Grogot" }),
    ).toBeInTheDocument();
    // Existing sidebar sections are retained.
    expect(container.querySelector('form[role="search"]')).not.toBeNull();
    expect(screen.getByText("Berita lain")).toBeInTheDocument();
  });

  it("fetches category-scoped posts for the detail sidebar", async () => {
    const pengumumanFeed = { data: [{ id: 11, slug: "p-2", type_category: "pengumuman" }] };
    getPostMock.mockResolvedValue({ post: { id: 10, slug: "p-1", type_category: "pengumuman" }, related: [] });
    getPostsMock.mockResolvedValue(pengumumanFeed);
    getHomepageMock.mockResolvedValue(homepagePayload);

    const { default: DetailPage } = createPostDetailPage("/pengumuman");
    await DetailPage({ params: Promise.resolve({ slug: "p-1" }) });

    expect(getPostsMock).toHaveBeenCalledTimes(1);
    expect(getPostsMock).toHaveBeenCalledWith("pengumuman");
    expect(mapPostDetailScreenDataMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        sidebar: expect.objectContaining({ latestPosts: pengumumanFeed.data }),
      }),
    );
  });

  it("refetches latest posts for the post's actual category when the route prefix differs", async () => {
    const beritaFeed = { data: [{ id: 21, slug: "b-1", type_category: "berita" }] };
    const pengumumanFeed = { data: [{ id: 22, slug: "p-2", type_category: "pengumuman" }] };
    getPostMock.mockResolvedValue({ post: { id: 20, slug: "p-1", type_category: "pengumuman" }, related: [] });
    getPostsMock.mockImplementation(async (category?: string) =>
      category === "pengumuman" ? pengumumanFeed : beritaFeed,
    );
    getHomepageMock.mockResolvedValue(homepagePayload);

    const { default: DetailPage } = createPostDetailPage("/berita");
    await DetailPage({ params: Promise.resolve({ slug: "p-1" }) });

    expect(getPostsMock).toHaveBeenNthCalledWith(1, "berita");
    expect(getPostsMock).toHaveBeenNthCalledWith(2, "pengumuman");
    expect(mapPostDetailScreenDataMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        sidebar: expect.objectContaining({ latestPosts: pengumumanFeed.data }),
      }),
    );
  });
});
