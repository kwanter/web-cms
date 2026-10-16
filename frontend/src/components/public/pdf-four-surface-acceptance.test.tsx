import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getDocumentMock,
  pdfModuleLoadedMock,
  resolveAdminPdfFileIdMock,
  fetchMediaFileBytesMock,
  downloadMediaFileMock,
} = vi.hoisted(() => ({
  getDocumentMock: vi.fn(),
  pdfModuleLoadedMock: vi.fn(),
  resolveAdminPdfFileIdMock: vi.fn(),
  fetchMediaFileBytesMock: vi.fn(),
  downloadMediaFileMock: vi.fn(),
}));

vi.mock("pdfjs-dist", () => {
  pdfModuleLoadedMock();
  return {
    GlobalWorkerOptions: { workerSrc: "" },
    getDocument: getDocumentMock,
  };
});

vi.mock("@/lib/cms-admin-client", () => ({
  resolveAdminPdfFileId: resolveAdminPdfFileIdMock,
  fetchMediaFileBytes: fetchMediaFileBytesMock,
  downloadMediaFile: downloadMediaFileMock,
  resolveAdminAssetUrl: (path: string | null | undefined) =>
    path ? `https://backend.test/storage/${path.replace(/^\/+/, "")}` : null,
  updateFileMetadata: vi.fn(),
}));

vi.mock("@/components/cms/metadata-panel", () => ({
  MetadataPanel: ({ file }: { file: { original_name: string } }) => (
    <div data-testid="metadata-stub">{file.original_name}</div>
  ),
}));

import { FilePreview } from "@/components/cms/file-preview";
import { WpBlockCanvas } from "@/components/cms/wp-editor/wp-block-canvas";
import { renderPdfViewers, upgradeAttachmentBlocks } from "@/lib/attachment";

import { NewsDetailScreen } from "./news-detail-screen";

import type { AdminMediaFile } from "@/lib/cms-admin-types";
import type { PostDetailScreenData } from "@/lib/cms-types";

/** Shared acceptance fixture: one multi-page PDF with variable page sizes. */
const PAGE_SIZES = [
  { width: 600, height: 800 },
  { width: 900, height: 600 },
  { width: 600, height: 3200 },
];

const PUBLISHED_BLOCK =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="laporan.pdf"><a href="/storage/media/aB3xY9zQ/laporan.pdf">laporan.pdf</a></div>';
const DOCX_BLOCK =
  '<div class="wp-attachment" data-file-name="standar.docx"><a href="/storage/attachments/standar.docx">standar.docx</a></div>';

const PREVIEW_PROOF = {
  kind: "posts" as const,
  id: "123",
  expires: "1893456000",
  signature: "a".repeat(64),
};

function pdfDocument(numPages = PAGE_SIZES.length) {
  return {
    promise: Promise.resolve({
      numPages,
      getPage: vi.fn(async (pageNumber: number) => ({
        getViewport: vi.fn(() => PAGE_SIZES[(pageNumber - 1) % PAGE_SIZES.length]),
        render: vi.fn(() => ({ promise: Promise.resolve() })),
      })),
    }),
  };
}

function postScreenData(
  bodyHtml: string,
  relatedItems: PostDetailScreenData["relatedItems"] = [],
): PostDetailScreenData {
  return {
    breadcrumb: "Berita",
    categoryLabel: "Berita",
    crumbs: [],
    title: "Laporan",
    description: "",
    pdfViewerEnabled: true,
    metaItems: [],
    bodyHtml,
    mediaItems: [],
    relatedItems,
    heroImage: null,
    sidebarLatestItems: [],
    sidebarSurveyItems: [],
    sidebarSurveyFormUrl: "/survei",
  };
}

function mediaFile(overrides: Partial<AdminMediaFile> = {}): AdminMediaFile {
  return {
    id: 7,
    filename: "laporan.pdf",
    original_name: "laporan.pdf",
    mime_type: "application/pdf",
    size: 2048,
    disk: "local",
    path: "media/aB3xY9zQ/laporan.pdf",
    url: "/storage/media/aB3xY9zQ/laporan.pdf",
    is_favorite: false,
    uploaded_by: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    is_pdf: true,
    ...overrides,
  };
}

/**
 * Ticket-15 acceptance: one variable-size multi-page fixture proves the
 * protected PDF contract across the published, signed-preview, editor, and
 * Media Library surfaces (navigation and boundaries, denied reads, non-PDF
 * behavior, independent viewers, downloads, preserved authoring).
 *
 * Coverage split: real-browser geometry was verified manually in Tickets 07-10;
 * touch-reveal and in-flight lock behaviour stay pinned by the shared renderer
 * tests in `lib/attachment.test.ts`; backend byte denial and preview expiry by
 * the API/proxy suites. This spec pins cross-surface composition and state.
 */
describe("protected four-surface PDF reading (AC-001-022 acceptance)", () => {
  let rectsSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    getDocumentMock.mockReset().mockImplementation(() => pdfDocument());
    pdfModuleLoadedMock.mockReset();
    resolveAdminPdfFileIdMock.mockReset().mockResolvedValue(7);
    fetchMediaFileBytesMock.mockReset().mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46]));
    downloadMediaFileMock.mockReset().mockResolvedValue(undefined);

    rectsSpy = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
    Object.defineProperty(Text.prototype, "getClientRects", { configurable: true, value: () => [] });
    Object.defineProperty(Text.prototype, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    });
    Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => [] });
    Object.defineProperty(Range.prototype, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    });
  });

  afterEach(() => {
    cleanup();
    rectsSpy.mockRestore();
    Reflect.deleteProperty(Text.prototype, "getClientRects");
    Reflect.deleteProperty(Text.prototype, "getBoundingClientRect");
    Reflect.deleteProperty(Range.prototype, "getClientRects");
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
  });

  it("published surface renders the shared viewer and stops at page boundaries", async () => {
    const container = document.createElement("div");
    container.innerHTML = PUBLISHED_BLOCK;
    upgradeAttachmentBlocks(container);

    await renderPdfViewers(container);

    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    expect(viewer.dataset.pdfRenderState).toBe("rendered");
    const firstCanvas = viewer.querySelector("canvas")!;
    expect(firstCanvas.getAttribute("aria-label")).toBe("Halaman 1 dari 3 laporan.pdf");

    const previous = viewer.querySelector<HTMLElement>(".wp-attachment-viewer__prev")!;
    const next = viewer.querySelector<HTMLElement>(".wp-attachment-viewer__next")!;
    expect(previous.getAttribute("aria-disabled")).toBe("true");
    expect(next.getAttribute("aria-disabled")).toBe("false");

    next.click();
    await vi.waitFor(() =>
      expect(viewer.querySelector("canvas")?.getAttribute("aria-label")).toBe("Halaman 2 dari 3 laporan.pdf"),
    );

    // The variable-size fixture must really change the rendered page box.
    const secondCanvas = viewer.querySelector("canvas")!;
    expect(secondCanvas.width).not.toBe(firstCanvas.width);

    next.click();
    await vi.waitFor(() =>
      expect(viewer.querySelector("canvas")?.getAttribute("aria-label")).toBe("Halaman 3 dari 3 laporan.pdf"),
    );
    expect(next.getAttribute("aria-disabled")).toBe("true");

    // A boundary click must not navigate past the last page.
    const lastLabel = viewer.querySelector("canvas")!.getAttribute("aria-label");
    next.click();
    expect(viewer.querySelector("canvas")!.getAttribute("aria-label")).toBe(lastLabel);
  });

  it("signed preview forwards the exact proof and reuses the same viewer", async () => {
    render(<NewsDetailScreen data={postScreenData(PUBLISHED_BLOCK)} previewProof={PREVIEW_PROOF} />);

    await waitFor(() => expect(getDocumentMock).toHaveBeenCalled());

    const proofQuery = `kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`;
    expect(getDocumentMock).toHaveBeenCalledWith({
      url: `/api/attachment/media/aB3xY9zQ/laporan.pdf?${proofQuery}`,
    });
    expect(document.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.pdfRenderState).toBe("rendered");
  });

  it("a denied or failed preview load never yields a canvas and keeps the page usable", async () => {
    getDocumentMock.mockImplementation(() => ({ promise: Promise.reject(new Error("denied")) }));

    render(
      <NewsDetailScreen
        data={postScreenData(`<p>Ringkasan tetap terbaca.</p>${PUBLISHED_BLOCK}`)}
        previewProof={PREVIEW_PROOF}
      />,
    );

    await waitFor(() =>
      expect(document.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.pdfRenderState).toBe("failed"),
    );

    expect(document.querySelector(".wp-attachment-viewer canvas")).toBeNull();
    expect(screen.getByText(/PDF tidak dapat ditampilkan/i)).toBeTruthy();
    expect(screen.getByText("Ringkasan tetap terbaca.")).toBeTruthy();
    expect(document.querySelector("a.wp-attachment-download")?.getAttribute("href")).toContain("kind=posts");
  });

  it("editor surface opens the shared viewer without writing editor content", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <WpBlockCanvas value={PUBLISHED_BLOCK} onChange={onChange} postId={42} postType="post" />,
    );

    await user.click(await screen.findByRole("button", { name: /lihat pdf/i }));

    await waitFor(() =>
      expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) })),
    );
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.pdfRenderState).toBe("rendered");
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /tutup pdf/i }));
    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("media library detail opens the shared viewer and keeps metadata plus credentialed download", async () => {
    const user = userEvent.setup();
    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    await waitFor(() =>
      expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) })),
    );
    expect(document.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.pdfRenderState).toBe("rendered");
    expect(screen.getByTestId("metadata-stub")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /unduh berkas/i }));
    expect(downloadMediaFileMock).toHaveBeenCalledWith(7, "laporan.pdf");
  });

  it("two viewers on one page navigate independently", async () => {
    const container = document.createElement("div");
    container.innerHTML = PUBLISHED_BLOCK + PUBLISHED_BLOCK;

    upgradeAttachmentBlocks(container);
    await renderPdfViewers(container);

    const viewers = Array.from(container.querySelectorAll<HTMLElement>(".wp-attachment-viewer"));
    expect(viewers).toHaveLength(2);

    viewers[0].querySelector<HTMLElement>(".wp-attachment-viewer__next")!.click();

    await vi.waitFor(() =>
      expect(viewers[0].querySelector("canvas")?.getAttribute("aria-label")).toBe("Halaman 2 dari 3 laporan.pdf"),
    );
    expect(viewers[1].querySelector("canvas")?.getAttribute("aria-label")).toBe("Halaman 1 dari 3 laporan.pdf");
  });

  it("non-PDF assets keep their previous behavior on every surface", async () => {
    const container = document.createElement("div");
    container.innerHTML = DOCX_BLOCK;
    upgradeAttachmentBlocks(container, { previewProof: PREVIEW_PROOF });

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "/api/attachment/attachments/standar.docx",
    );
    await renderPdfViewers(container);
    expect(getDocumentMock).not.toHaveBeenCalled();

    cleanup();
    render(
      <FilePreview
        file={mediaFile({
          id: 9,
          mime_type: "image/png",
          original_name: "logo.png",
          path: "images/logo.png",
          is_pdf: false,
        })}
        onClose={vi.fn()}
      />,
    );
    expect(document.querySelector("img")?.getAttribute("src")).toBe("https://backend.test/storage/images/logo.png");
    expect(resolveAdminPdfFileIdMock).not.toHaveBeenCalled();
  });

  it("published viewer keeps a working download affordance", async () => {
    const container = document.createElement("div");
    container.innerHTML = PUBLISHED_BLOCK;
    upgradeAttachmentBlocks(container);
    await renderPdfViewers(container);

    const download = container.querySelector<HTMLAnchorElement>("a.wp-attachment-download")!;
    expect(download.getAttribute("href")).toBe("/api/attachment/media/aB3xY9zQ/laporan.pdf");
    expect(download.getAttribute("download")).toBe("laporan.pdf");
  });
});