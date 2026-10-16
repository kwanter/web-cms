import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { renderPdfViewersMock, upgradeAttachmentBlocksMock } = vi.hoisted(() => ({
  renderPdfViewersMock: vi.fn().mockResolvedValue(undefined),
  upgradeAttachmentBlocksMock: vi.fn(),
}));

vi.mock("@/lib/attachment", () => ({
  renderPdfViewers: renderPdfViewersMock,
  upgradeAttachmentBlocks: upgradeAttachmentBlocksMock,
}));

import { NewsDetailScreen } from "./news-detail-screen";
import { StaticPageScreen } from "./static-page-screen";

const POST_PREVIEW_PROOF = {
  kind: "posts" as const,
  id: "123",
  expires: "1893456000",
  signature: "a".repeat(64),
};

const PAGE_PREVIEW_PROOF = {
  kind: "pages" as const,
  id: "7",
  expires: "1893456000",
  signature: "b".repeat(64),
};

describe("preview PDF proof screen wiring", () => {
  beforeEach(() => {
    renderPdfViewersMock.mockClear();
    upgradeAttachmentBlocksMock.mockClear();
  });

  afterEach(cleanup);

  it("passes the post preview proof to the shared attachment upgrader", () => {
    const { container } = render(
      <NewsDetailScreen
        data={{
          breadcrumb: "Berita",
          categoryLabel: "Berita",
          crumbs: [],
          title: "Laporan",
          description: "",
          pdfViewerEnabled: true,
          metaItems: [],
          bodyHtml: '<div class="wp-attachment"><a href="/storage/attachments/laporan.pdf">laporan.pdf</a></div>',
          mediaItems: [],
          relatedItems: [],
          heroImage: null,
          sidebarLatestItems: [],
          sidebarSurveyItems: [],
          sidebarSurveyFormUrl: "/survei",
        }}
        previewProof={POST_PREVIEW_PROOF}
      />,
    );

    expect(upgradeAttachmentBlocksMock).toHaveBeenCalledWith(
      container.querySelector("article.article-body"),
      { pdfViewerEnabled: true, previewProof: POST_PREVIEW_PROOF },
    );
  });

  it("passes the page preview proof to the shared attachment upgrader", () => {
    const { container } = render(
      <StaticPageScreen
        data={{
          breadcrumb: "Halaman",
          title: "Panduan",
          description: "",
          pdfViewerEnabled: true,
          metaItems: [],
          bodyHtml: '<div class="wp-attachment"><a href="/storage/attachments/panduan.pdf">panduan.pdf</a></div>',
        }}
        previewProof={PAGE_PREVIEW_PROOF}
      />,
    );

    expect(upgradeAttachmentBlocksMock).toHaveBeenCalledWith(
      container.querySelector("article.article-body"),
      { pdfViewerEnabled: true, previewProof: PAGE_PREVIEW_PROOF },
    );
  });
});
