import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPostDetailPage } from "@/app/(public)/_shared/create-post-detail-page";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";
import { ApiAuthError, ApiPayloadError, ApiServerError, ApiTransportError } from "@/lib/cms-transport";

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

describe("public post detail during an API timeout", () => {
  const page = createPostDetailPage("/artikel");
  const params = Promise.resolve({ slug: "pilar-hukum" });
  const article = {
    id: 977,
    slug: "pilar-hukum",
    title: "Pilar Hukum",
    content: "<p>Pasal 1338</p>",
    post_type: "post",
    type_category: "artikel",
    status: "published",
    published_at: "2020-07-09T00:47:29Z",
    deleted_at: null,
    seo_title: "Perikatan",
  };
  const timeout = new ApiTransportError("Timed out", "ETIMEDOUT");
  const edgeTimeout = new ApiServerError("GET", "/posts/pilar-hukum", 522, null);
  const freshFeed = (data: unknown[]) => ({ data, detailFreshUntil: Date.now() + 30_000 });

  beforeEach(() => {
    getHomepageMock.mockResolvedValue(homepagePayload);
    getPostsMock.mockResolvedValue(freshFeed([article]));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it.each([timeout, edgeTimeout])("recovers the article and its metadata on $message", async (error) => {
    const related = [1, 2, 3, 4].map((id) => ({ ...article, id, slug: `post-${id}` }));
    getPostMock.mockRejectedValue(error);
    getPostsMock.mockResolvedValue(freshFeed([related[0], article, ...related.slice(1)]));

    const [metadata] = await Promise.all([page.generateMetadata({ params }), page.default({ params })]);

    expect(metadata.title).toBe("Perikatan");
    expect(getPostsMock).toHaveBeenCalledWith("artikel");
    expect(mapPostDetailScreenDataMock).toHaveBeenCalledWith(
      { post: article, related: related.slice(0, 3) },
      expect.anything(),
    );
  });

  it("prefers a successful detail over a conflicting listing", async () => {
    const detail = { post: { ...article, content: "<p>Updated</p>", seo_title: "Updated" }, related: [] };
    getPostMock.mockResolvedValue(detail);

    await page.default({ params });
    expect(mapPostDetailScreenDataMock).toHaveBeenCalledWith(detail, expect.anything());
    expect((await page.generateMetadata({ params })).title).toBe("Updated");
  });

  it.each([undefined, Date.now() - 1])("rejects a listing without a current deadline (%s)", async (detailFreshUntil) => {
    getPostMock.mockRejectedValue(timeout);
    getPostsMock.mockResolvedValue({ data: [article], detailFreshUntil });

    await expect(page.default({ params })).rejects.toBe(timeout);
    await expect(page.generateMetadata({ params })).rejects.toBe(timeout);
  });

  it.each([
    { slug: "other" }, { type_category: "berita" }, { post_type: "page" },
    { status: "draft" }, { status: "scheduled" }, { deleted_at: "2026-07-10T00:00:00Z" },
    { published_at: "2999-01-01T00:00:00Z" }, { published_at: "invalid" }, { content: " " },
  ])("keeps the timeout when the listing match is unsafe or absent (%j)", async (change) => {
    getPostMock.mockRejectedValue(timeout);
    getPostsMock.mockResolvedValue(freshFeed([{ ...article, ...change }]));

    await expect(page.default({ params })).rejects.toBe(timeout);
    await expect(page.generateMetadata({ params })).rejects.toBe(timeout);
  });

  it.each([
    new ApiAuthError("GET", "/posts/pilar-hukum"),
    new ApiPayloadError("Invalid JSON"),
    new ApiTransportError("Oversized response"),
    new ApiServerError("GET", "/posts/pilar-hukum", 500, null),
  ])("preserves non-timeout failures on $message", async (error) => {
    getPostMock.mockRejectedValue(error);

    await expect(page.default({ params })).rejects.toBe(error);
    await expect(page.generateMetadata({ params })).rejects.toBe(error);
  });

  it("honors a detail 404 even if a stale listing still contains the article", async () => {
    getPostMock.mockResolvedValue(null);

    await expect(page.default({ params })).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    expect((await page.generateMetadata({ params })).title).not.toBe(article.seo_title);
  });
});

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
