import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NewsDetailScreen } from "@/components/public/news-detail-screen";
import { StaticPageScreen } from "@/components/public/static-page-screen";

import type { PostDetailScreenData, StaticPageScreenData } from "@/lib/cms-types";

const { getDocumentMock, pdfModuleLoadedMock } = vi.hoisted(() => ({
  getDocumentMock: vi.fn(),
  pdfModuleLoadedMock: vi.fn(),
}));

vi.mock("pdfjs-dist", () => {
  pdfModuleLoadedMock();
  return {
    GlobalWorkerOptions: { workerSrc: "" },
    getDocument: getDocumentMock,
  };
});

afterEach(() => {
  cleanup();
  getDocumentMock.mockReset();
  pdfModuleLoadedMock.mockReset();
});

const PDF_BODY_HTML =
  '<div class="wp-attachment" data-file-mime="application/pdf" data-file-name="sop.pdf"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>';

const newsData = (pdfViewerEnabled: boolean): PostDetailScreenData => ({
  breadcrumb: "Berita",
  categoryLabel: "Berita",
  crumbs: [{ label: "Berita", href: "/berita" }],
  title: "Berita lampiran",
  description: "",
  metaItems: [],
  bodyHtml: PDF_BODY_HTML,
  mediaItems: [],
  relatedItems: [],
  heroImage: null,
  sidebarLatestItems: [],
  sidebarSurveyItems: [],
  sidebarSurveyFormUrl: "",
  pdfViewerEnabled,
});

const pageData = (pdfViewerEnabled: boolean): StaticPageScreenData => ({
  breadcrumb: "Halaman",
  title: "Profil",
  description: "",
  metaItems: [],
  bodyHtml: PDF_BODY_HTML,
  pdfViewerEnabled,
});

describe("published pdf viewer toggle rendering (spec-feature-pdf-viewer-toggle §3.2 REQ-004/007)", () => {
  it("uses category-specific titles for related and latest sections", () => {
    render(
      <NewsDetailScreen
        data={{
          ...newsData(false),
          categoryLabel: "Pengumuman",
          relatedItems: [{ title: "Item terkait" }],
          sidebarLatestItems: [{ title: "Item terbaru" }],
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Pengumuman terkait", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pengumuman terbaru", level: 2 })).toBeInTheDocument();
  });

  it("renders the download card and no viewer when the toggle is off (AC-002)", () => {
    const { container } = render(<NewsDetailScreen data={newsData(false)} />);

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "/api/attachment/attachments/sop.pdf",
    );
  });

  it("does not import pdf.js when the document toggle is off (REQ-007)", async () => {
    render(<NewsDetailScreen data={newsData(false)} />);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(pdfModuleLoadedMock).not.toHaveBeenCalled();
  });

  it("renders the viewer when the toggle is on (AC-001)", () => {
    getDocumentMock.mockImplementation(() => ({
      promise: Promise.reject(new Error("no network in jsdom")),
    }));
    const { container } = render(<NewsDetailScreen data={newsData(true)} />);

    expect(container.querySelector(".wp-attachment-viewer")).not.toBeNull();
    expect(container.querySelector(".wp-attachment-card")).toBeNull();
  });

  it("honors the toggle on the static page screen (AC-009)", () => {
    const { container } = render(<StaticPageScreen data={pageData(false)} />);

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();

    render(<StaticPageScreen data={pageData(true)} />);
    expect(screen.getAllByText(/sop\.pdf/).length).toBeGreaterThan(0);
  });
});
