import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NewsDetailScreen } from "@/components/public/news-detail-screen";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";

import type { PostDetailScreenData, QuickLink } from "@/lib/cms-types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/berita/contoh",
}));

const baseData: PostDetailScreenData = {
  breadcrumb: "Berita",
  categoryLabel: "Berita",
  crumbs: [{ label: "Berita", href: "/berita" }],
  title: "Sidang perdana berjalan tertib",
  description: "Ringkasan berita.",
  metaItems: [{ label: "Tanggal", value: "12 Maret 2026" }],
  bodyHtml: "<p>Isi berita resmi.</p>",
  mediaItems: [],
  relatedItems: [],
  heroImage: null,
  sidebarLatestItems: [{ title: "Berita lain", meta: "Berita", href: "/berita/lain" }],
  sidebarSurveyItems: [],
  sidebarSurveyFormUrl: "",
  pdfViewerEnabled: false,
};

const frame = {
  bannerImage: "/assets/hero-cleaner.jpg",
  services: [
    { title: "PTSP Online", href: "/ptsp-online", image: "/assets/quick-survei.jpg" },
    { title: "Siakap", href: "https://sipp.example.test", image: "/assets/quick-siakap.jpg" },
  ] satisfies QuickLink[],
};

afterEach(cleanup);

describe("news detail shared public frame continuity (SK-127)", () => {
  it("renders the shared banner and service grid above the article when provided", () => {
    const { container } = render(<NewsDetailScreen data={baseData} frame={frame} />);

    expect(
      screen.getByRole("img", { name: "Banner utama Pengadilan Negeri Tanah Grogot" }),
    ).toBeInTheDocument();
    expect(screen.getByText("PTSP Online")).toBeInTheDocument();
    expect(screen.getByText("Siakap")).toBeInTheDocument();

    const banner = container.querySelector(".public-banner");
    const services = container.querySelector(".public-services");
    const article = container.querySelector("article.article-body");
    expect(article).not.toBeNull();
    if (!(banner && services && article)) throw new Error("frame sections missing");
    expect(
      banner.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING,
      "banner must precede the article",
    ).toBeTruthy();
    expect(
      services.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING,
      "service grid must precede the article",
    ).toBeTruthy();
  });

  it("keeps supporting sidebar information after the article in DOM order", () => {
    const { container } = render(<NewsDetailScreen data={baseData} frame={frame} />);

    const article = container.querySelector("article.article-body") as Node;
    const aside = container.querySelector("aside.sidebar-column") as Node;
    expect(aside).not.toBeNull();
    expect(article.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Pengumuman MA & Badilum")).not.toBeInTheDocument();
    expect(screen.getByText("Berita lain")).toBeInTheDocument();
  });

  it("still renders the article when no shared frame is provided", () => {
    render(<NewsDetailScreen data={baseData} />);

    expect(screen.getByRole("heading", { name: "Sidang perdana berjalan tertib" })).toBeInTheDocument();
    expect(screen.queryByText("PTSP Online")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: "Banner utama Pengadilan Negeri Tanah Grogot" }),
    ).not.toBeInTheDocument();
  });

  it("uses the responsive two-column container so the sidebar reflows below the article", () => {
    const { container } = render(<NewsDetailScreen data={baseData} frame={frame} />);

    // Regression (SK-127 review): a bare .shell-inner row keeps the aside in
    // the same flex row at <=1024px, crushing the article to width 0 once
    // the sidebar is reflowed instead of hidden. The content+aside wrapper
    // must carry the responsive two-column class.
    const layout = container.querySelector("section.two-column-grid");
    expect(layout, "detail content+aside must use the responsive two-column container").not.toBeNull();
    expect(layout?.classList.contains("shell-inner")).toBe(true);

    const content = layout?.querySelector(":scope > .content-column");
    const aside = layout?.querySelector(":scope > aside.sidebar-column");
    expect(content, "the article column must be a direct child").not.toBeNull();
    expect(aside, "the sidebar must be a direct child").not.toBeNull();
  });

  it("carries the full supporting sidebar into the detail page via frame props", () => {
    const { container } = render(
      <PublicTranslationProvider>
        <NewsDetailScreen
          data={baseData}
          frame={{
            bannerImage: "/assets/hero-cleaner.jpg",
            services: [],
            supporting: {
              settings: { service_hours_mon_thu: "07.30 — 15.30 WITA" },
              officialLinks: [{ label: "Mahkamah Agung RI", href: "https://mahkamahagung.go.id" }],
              socialLinks: [{ label: "YouTube", href: "https://youtube.test/@pn" }],
              visitorStats: { total: 150234, today: 0, week: 512, month: 4210, year: 38120 },
            },
          }}
        />
      </PublicTranslationProvider>,
    );

    // Required accessible information, all sourced from existing data:
    expect(screen.getByText("Terjemahan Halaman")).toBeInTheDocument();
    expect(container.querySelector('form[role="search"]')).not.toBeNull();
    expect(formAction(container)).toBe("/pencarian");
    expect(screen.getByText("07.30 — 15.30 WITA")).toBeInTheDocument();
    expect(screen.getByText("Tautan Resmi")).toBeInTheDocument();
    expect(screen.getByText("Mahkamah Agung RI")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /youtube/i })).toBeInTheDocument();
    expect(screen.getByText("Statistik Pengunjung Website")).toBeInTheDocument();
    // Real zero from the payload stays visible.
    const todayRow = screen.getByText("Hari ini").closest("div");
    expect(todayRow?.textContent).toContain("0");

    // Existing detail sidebar sections are retained.
    expect(screen.getByText(`${baseData.categoryLabel} terbaru`)).toBeInTheDocument();
    expect(screen.queryByText("Pengumuman MA & Badilum")).not.toBeInTheDocument();
  });

  it("keeps frame-level supporting widgets but omits data-dependent extras without supporting data", () => {
    const { container } = render(<NewsDetailScreen data={baseData} frame={frame} />);

    // Frame-level widgets (search/hours) are part of the parity contract and
    // render whenever the frame is present, even before data arrives.
    expect(container.querySelector('form[role="search"]')).not.toBeNull();
    // Data-dependent extras stay out until the frame carries them.
    expect(screen.queryByText("Tautan Resmi")).not.toBeInTheDocument();
    expect(screen.queryByText("Statistik Pengunjung Website")).not.toBeInTheDocument();
    expect(document.querySelector(".supporting-social")).toBeNull();
  });
});

function formAction(container: HTMLElement): string | null {
  return container.querySelector('form[role="search"]')?.getAttribute("action") ?? null;
}

describe("news detail media dialog", () => {
  const pdf = {
    type: "pdf_viewer" as const,
    src: "https://api.example.test/storage/dokumen-a.pdf",
    alt: "Dokumen A",
    title: "Dokumen A",
  };

  it("closes the viewer when the document leaves the payload", () => {
    const { rerender } = render(
      <NewsDetailScreen data={{ ...baseData, mediaItems: [pdf] }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Dokumen A" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(<NewsDetailScreen data={{ ...baseData, mediaItems: [] }} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the viewer when the source it was opened with is replaced", () => {
    const { rerender } = render(
      <NewsDetailScreen data={{ ...baseData, mediaItems: [pdf] }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Dokumen A" }));

    rerender(
      <NewsDetailScreen
        data={{
          ...baseData,
          mediaItems: [{ ...pdf, src: "https://api.example.test/storage/dokumen-a-v2.pdf" }],
        }}
      />,
    );

    // The old source no longer exists in the payload, so keeping the viewer
    // open would render a document the page cannot vouch for.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
