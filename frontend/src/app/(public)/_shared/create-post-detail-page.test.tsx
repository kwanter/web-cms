import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createPostDetailPage } from "@/app/(public)/_shared/create-post-detail-page";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";

import type { PostDetailScreenData } from "@/lib/cms-types";

const { getPostMock, getPostsMock, getHomepageMock } = vi.hoisted(() => ({
  getPostMock: vi.fn(),
  getPostsMock: vi.fn(),
  getHomepageMock: vi.fn(),
}));

vi.mock("@/lib/cms-client", () => ({
  getPost: getPostMock,
  getPosts: getPostsMock,
  getHomepage: getHomepageMock,
}));

vi.mock("@/lib/cms-mappers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  mapPostDetailScreenData: (): PostDetailScreenData => ({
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
    sidebarSurveyItems: [],
    sidebarSurveyFormUrl: "",
    pdfViewerEnabled: false,
  }),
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
  afterEach(cleanup);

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
    expect(screen.getByText("Statistik Pengunjung")).toBeInTheDocument();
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
});
