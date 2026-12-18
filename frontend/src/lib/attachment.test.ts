import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { attachmentHtml, attachmentProxyUrl, isPdfAttachment, parseAttachmentBlock, renderPdfViewers, resolvePdfPresentation, setPdfViewerBytes, upgradeAttachmentBlocks } from "./attachment";
import { sanitizeHtml } from "./sanitize-html";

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

beforeEach(() => {
  getDocumentMock.mockReset();
  pdfModuleLoadedMock.mockReset();
  // The CMS/admin browser API origin and the PUBLIC media origin are two
  // separate configured origins after the origin-isolation split.
  vi.stubEnv("NEXT_PUBLIC_BACKEND_API_BASE_URL", "https://admin-api.pn-tanahgrogot.go.id/api/v1");
  vi.stubEnv("NEXT_PUBLIC_PUBLIC_MEDIA_BASE_URL", "https://api.pn-tanahgrogot.go.id");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const MARKUP =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="Laporan 2026.pdf" data-file-size="1048576"><a href="https://api.pn-tanahgrogot.go.id/storage/attachments/laporan-2026.pdf">Laporan 2026.pdf</a></div>';
const POST_PREVIEW_PROOF = {
  kind: "posts" as const,
  id: "123",
  expires: "1893456000",
  signature: "a".repeat(64),
};

function blockWith(href: string, text?: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = `<div class="wp-attachment"><a href="${href}">${text ?? href.split("/").pop()}</a></div>`;
  return container.querySelector(".wp-attachment")!;
}

describe("sanitizeHtml attachment survival (AC-002, SEC-002)", () => {
  it("keeps the attachment block structure after sanitization", () => {
    const out = sanitizeHtml(MARKUP);

    expect(out).toContain("wp-attachment");
    expect(out).toContain('data-pdf-embed="1"');
    expect(out).toContain('data-file-name="Laporan 2026.pdf"');
    expect(out).toContain('data-file-size="1048576"');
    expect(out).toContain('href="https://api.pn-tanahgrogot.go.id/storage/attachments/laporan-2026.pdf"');
  });
});

describe("attachmentHtml", () => {
  it("escapes the file name and includes the size attribute (REQ-002)", () => {
    const html = attachmentHtml({
      url: "https://api.test/storage/attachments/laporan.pdf",
      name: 'Laporan "<2026>" &amp; lampiran',
      size: 2048,
    });

    expect(html).toContain('data-file-name="Laporan &quot;&lt;2026&gt;&quot; &amp;amp; lampiran"');
    expect(html).toContain('data-file-size="2048"');
    expect(html).toContain("<a href=\"https://api.test/storage/attachments/laporan.pdf\">");
    expect(html).not.toContain('<2026>');
  });

  it("omits the size attribute and falls back to the URL file name", () => {
    const html = attachmentHtml({ url: "https://api.test/storage/attachments/docs/standar.docx", name: "" });

    expect(html).toContain("data-file-name=\"standar.docx\"");
    expect(html).not.toContain("data-file-size");
  });

  it("preserves the uploaded MIME type for extensionless PDF URLs", () => {
    const html = attachmentHtml({
      url: "/storage/attachments/download-123",
      name: "manual.pdf",
      mime_type: "application/pdf",
    });

    expect(html).toContain('data-file-mime="application/pdf"');
  });

  it("emits no data-pdf-embed marker on insert (spec-feature-pdf-viewer-toggle REQ-005, supersedes CON-002)", () => {
    const html = attachmentHtml({
      url: "/storage/attachments/sop.pdf",
      name: "sop.pdf",
      mime_type: "application/pdf",
    });

    expect(html).not.toContain("data-pdf-embed");
  });
});

describe("attachmentProxyUrl", () => {
  it("rewrites a direct relative storage attachment path", () => {
    expect(attachmentProxyUrl("/storage/attachments/report.pdf")).toBe(
      "/api/attachment/attachments/report.pdf",
    );
  });

  it("rewrites nested storage paths allowed by the widened route (AC-004)", () => {
    expect(attachmentProxyUrl("/storage/attachments/docs/report.pdf")).toBe(
      "/api/attachment/attachments/docs/report.pdf",
    );
  });

  it("does not rewrite storage paths outside the allowlisted roots", () => {
    const url = "/storage/posts/x.png";
    expect(attachmentProxyUrl(url)).toBe(url);
  });

  it("does not attach preview proof to storage paths outside the allowlisted roots", () => {
    const url = "/storage/posts/x.png";
    expect(attachmentProxyUrl(url, POST_PREVIEW_PROOF)).toBe(url);
  });

  it("rewrites relative media library paths (AC-004)", () => {
    expect(attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.pdf")).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf",
    );
  });

  it("adds a non-authorizing PDF hint for allowlisted extensionless PDFs (T13)", () => {
    expect(attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.bin", undefined, true)).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.bin?pdf=1",
    );
    expect(attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.pdf", undefined, true)).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf",
    );
    expect(attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.bin")).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.bin",
    );
  });

  it("rewrites absolute backend media library paths (AC-005)", () => {
    expect(
      attachmentProxyUrl("https://api.pn-tanahgrogot.go.id/storage/media/aB3xY9zQ/2026/09/laporan.pdf"),
    ).toBe("/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf");
  });

  it("rewrites absolute URLs on the configured PUBLIC media origin", () => {
    // Public media lives on the public media origin, which is NOT the CMS
    // admin API origin. Without this approval the public PDF would bypass
    // the same-origin proxy and its cross-origin range reads would fail.
    expect(
      attachmentProxyUrl("https://api.pn-tanahgrogot.go.id/storage/attachments/report.pdf"),
    ).toBe("/api/attachment/attachments/report.pdf");
  });

  it("rewrites absolute URLs on the configured CMS admin API origin", () => {
    expect(
      attachmentProxyUrl("https://admin-api.pn-tanahgrogot.go.id/storage/attachments/report.pdf"),
    ).toBe("/api/attachment/attachments/report.pdf");
  });

  it("does not rewrite an absolute URL on an origin that is neither approved", () => {
    const url = "https://files.example.test/storage/attachments/report.pdf";
    expect(attachmentProxyUrl(url)).toBe(url);
  });

  it("does not rewrite an external origin with a storage-looking pathname", () => {
    const url = "https://files.example.test/storage/attachments/report.pdf";
    expect(attachmentProxyUrl(url)).toBe(url);
  });

  it("adds the exact signed preview proof to an allowlisted PDF proxy URL", () => {
    expect(attachmentProxyUrl("/storage/attachments/report.pdf", POST_PREVIEW_PROOF)).toBe(
      `/api/attachment/attachments/report.pdf?kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`,
    );
  });

  it("uses the signed preview proof instead of the published PDF hint", () => {
    const url = attachmentProxyUrl("/storage/media/aB3xY9zQ/2026/09/laporan.bin", POST_PREVIEW_PROOF, true);
    expect(url).toBe(
      `/api/attachment/media/aB3xY9zQ/2026/09/laporan.bin?kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`,
    );
  });

  it("does not attach proof to external URLs or source URLs with their own query or fragment", () => {
    expect(
      attachmentProxyUrl("https://files.example.test/storage/attachments/report.pdf", POST_PREVIEW_PROOF),
    ).toBe("https://files.example.test/storage/attachments/report.pdf");
    expect(attachmentProxyUrl("/storage/attachments/report.pdf?download=1", POST_PREVIEW_PROOF)).toBe(
      "/storage/attachments/report.pdf?download=1",
    );
    expect(attachmentProxyUrl("/storage/attachments/report.pdf#page=2", POST_PREVIEW_PROOF)).toBe(
      "/storage/attachments/report.pdf#page=2",
    );
  });

  it("serializes only the four preview proof fields for proxy validation", () => {
    const proofWithExtraField = {
      ...POST_PREVIEW_PROOF,
      signature: "not-a-signature",
      unrelated: "must-not-forward",
    };
    const url = attachmentProxyUrl("/storage/attachments/report.pdf", proofWithExtraField);

    expect([...new URL(url, "http://localhost").searchParams.keys()]).toEqual([
      "kind",
      "id",
      "expires",
      "signature",
    ]);
    expect(new URL(url, "http://localhost").searchParams.get("signature")).toBe("not-a-signature");
  });
});

describe("parseAttachmentBlock", () => {
  it("detects pdf by href extension, case-insensitive", () => {
    const attachment = parseAttachmentBlock(blockWith("https://api.test/storage/attachments/laporan.PDF"));

    expect(attachment).toEqual({
      url: "https://api.test/storage/attachments/laporan.PDF",
      name: "laporan.PDF",
      isPdf: true,
    });
  });

  it("falls back to the URL file name when the link text is empty", () => {
    const attachment = parseAttachmentBlock(blockWith("/storage/attachments/docs/standar.docx", "   "));

    expect(attachment!.name).toBe("standar.docx");
    expect(attachment!.isPdf).toBe(false);
  });

  it("returns null when the block has no link", () => {
    const container = document.createElement("div");
    container.innerHTML = '<div class="wp-attachment"><span>no link</span></div>';

    expect(parseAttachmentBlock(container.querySelector(".wp-attachment")!)).toBeNull();
  });

  it("uses PDF MIME metadata when the URL has no PDF suffix", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-file-mime="application/pdf" data-file-size="1048576"><a href="/storage/attachments/download-123">manual.pdf</a></div>';

    expect(parseAttachmentBlock(container.querySelector(".wp-attachment")!)).toMatchObject({
      isPdf: true,
      mimeType: "application/pdf",
      size: 1048576,
    });
  });
});

describe("isPdfAttachment", () => {
  it.each([
    [{ mimeType: "application/pdf", name: "download" }, true],
    [{ mimeType: "application/octet-stream", name: "manual.pdf" }, true],
    [{ mimeType: "application/octet-stream", name: "manual.PDF" }, true],
    [{ mimeType: "application/msword", name: "letter.doc" }, false],
  ])("classifies %j as PDF: %s", (attachment, expected) => {
    expect(isPdfAttachment(attachment)).toBe(expected);
  });
});

describe("upgradeAttachmentBlocks", () => {
  it("upgrades pdf attachments into a viewer placeholder + download link (AC-004)", () => {
    const container = document.createElement("div");
    container.innerHTML = MARKUP;

    upgradeAttachmentBlocks(container);

    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer");
    expect(viewer).not.toBeNull();
    expect(viewer!.dataset.src).toBe("/api/attachment/attachments/laporan-2026.pdf");
    expect(viewer!.dataset.name).toBe("Laporan 2026.pdf");
    expect(container.querySelector(".wp-attachment-viewer__icon")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".wp-attachment-viewer__size")?.textContent).toBe("1.0 MB");

    const download = container.querySelector("a.wp-attachment-download");
    expect(download).not.toBeNull();
    expect(download!.getAttribute("href")).toBe("/api/attachment/attachments/laporan-2026.pdf");
    expect(download!.getAttribute("download")).toBe("Laporan 2026.pdf");
    expect(container.querySelector("a[href*='/storage/']")).toBeNull();
  });

  it("scopes preview proof to internal PDF viewer and download URLs", () => {
    const container = document.createElement("div");
    container.innerHTML = MARKUP;

    upgradeAttachmentBlocks(container, { previewProof: POST_PREVIEW_PROOF });

    const proofQuery = `kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`;
    const viewerSrc = container.querySelector<HTMLElement>(".wp-attachment-viewer")!.dataset.src!;
    const downloadHref = container.querySelector<HTMLAnchorElement>("a.wp-attachment-download")!.getAttribute("href");
    expect(viewerSrc).toBe(`/api/attachment/attachments/laporan-2026.pdf?${proofQuery}`);
    expect(downloadHref).toBe(`/api/attachment/attachments/laporan-2026.pdf?${proofQuery}`);
    expect(new URL(viewerSrc, "http://localhost").searchParams.getAll("signature")).toEqual([
      POST_PREVIEW_PROOF.signature,
    ]);
  });

  it("does not attach preview proof to non-PDF attachments", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-file-name="standar.docx"><a href="/storage/attachments/standar.docx">standar.docx</a></div>';

    upgradeAttachmentBlocks(container, { previewProof: POST_PREVIEW_PROOF });

    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "/api/attachment/attachments/standar.docx",
    );
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).not.toContain("?");
  });

  it("marks a published MIME-PDF with an extensionless path for the proxy (T13)", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-file-mime="application/pdf"><a href="/storage/media/aB3xY9zQ/2026/09/report.bin">report.pdf</a></div>';

    upgradeAttachmentBlocks(container);

    const expected = "/api/attachment/media/aB3xY9zQ/2026/09/report.bin?pdf=1";
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.src).toBe(expected);
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(expected);
  });

  it("forwards preview proof for MIME-marked PDFs with extensionless storage paths", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-file-mime="application/pdf"><a href="/storage/attachments/download-123">manual.pdf</a></div>';

    upgradeAttachmentBlocks(container, { previewProof: POST_PREVIEW_PROOF });

    const proofQuery = `kind=posts&id=123&expires=1893456000&signature=${"a".repeat(64)}`;
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.src).toBe(
      `/api/attachment/attachments/download-123?${proofQuery}`,
    );
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      `/api/attachment/attachments/download-123?${proofQuery}`,
    );
  });

  it("does not attach preview proof to an external PDF URL", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment"><a href="https://files.example.test/report.pdf">report.pdf</a></div>';

    upgradeAttachmentBlocks(container, { previewProof: POST_PREVIEW_PROOF });

    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.src).toBe(
      "https://files.example.test/report.pdf",
    );
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "https://files.example.test/report.pdf",
    );
  });

  it("is idempotent when the published effect runs twice", () => {
    const container = document.createElement("div");
    container.innerHTML = MARKUP;

    upgradeAttachmentBlocks(container);
    const viewer = container.querySelector(".wp-attachment-viewer");
    const firstHtml = container.innerHTML;

    upgradeAttachmentBlocks(container);

    expect(container.querySelector(".wp-attachment-viewer")).toBe(viewer);
    expect(container.innerHTML).toBe(firstHtml);
    expect(container.querySelectorAll(".wp-attachment-download")).toHaveLength(1);
  });

  it("upgrades non-pdf attachments into a download card without a viewer (AC-005)", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-pdf-embed="0" data-file-name="standar.docx" data-file-size="1048576"><a href="/storage/attachments/standar.docx">standar.docx</a></div>';

    upgradeAttachmentBlocks(container);

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    const card = container.querySelector(".wp-attachment-card");
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain("standar.docx");
    const download = container.querySelector("a.wp-attachment-download");
    expect(download!.getAttribute("href")).toBe("/api/attachment/attachments/standar.docx");
    expect(download!.getAttribute("download")).toBe("standar.docx");
    expect(container.querySelector(".wp-attachment-card__icon")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".wp-attachment-card__size")?.textContent).toBe("1.0 MB");
  });

  it("keeps external non-pdf URLs unchanged", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment"><a href="https://files.example.test/standar.docx">standar.docx</a></div>';

    upgradeAttachmentBlocks(container);

    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "https://files.example.test/standar.docx",
    );
  });

  it("leaves non-attachment content untouched (AC-010)", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<figure class="wp-block-image"><img src="/x.jpg" alt="x"></figure><div class="wp-attachment"><a href="/storage/attachments/a.pdf">a.pdf</a></div>';

    upgradeAttachmentBlocks(container);

    expect(container.querySelector("figure.wp-block-image img")).not.toBeNull();
    expect(container.querySelector(".wp-attachment-viewer")).not.toBeNull();
  });
});

describe("renderPdfViewers", () => {
  function pdfContainer(): HTMLElement {
    const container = document.createElement("div");
    container.innerHTML = MARKUP;
    upgradeAttachmentBlocks(container);
    return container;
  }

  it("does not import pdf.js when there is no attachment", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>tanpa lampiran</p>";

    await renderPdfViewers(container);

    expect(pdfModuleLoadedMock).not.toHaveBeenCalled();
  });

  it("renders pdf pages into the viewer placeholder via pdf.js (AC-004)", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(async () => ({
          getViewport: vi.fn(() => ({ width: 150, height: 212 })),
          render: renderMock,
        })),
      }),
    });

    await renderPdfViewers(container);

    expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ url: "/api/attachment/attachments/laporan-2026.pdf" }));
    const placeholder = container.querySelector(".wp-attachment-viewer")!;
    expect(placeholder.querySelector("canvas")).not.toBeNull();
    expect(renderMock).toHaveBeenCalled();
    // The download link survives the viewer render.
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("sets the pdf.js worker to the same-origin path", async () => {
    const container = pdfContainer();
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 0, getPage: vi.fn() }) });
    const pdfjs = await import("pdfjs-dist");

    await renderPdfViewers(container);

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.min.js");
  });

  it("serves the worker from a JavaScript MIME path (KL-002)", async () => {
    const container = pdfContainer();
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 0, getPage: vi.fn() }) });
    const pdfjs = await import("pdfjs-dist");

    await renderPdfViewers(container);

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.min.js");
  });

  it("renders from registered in-memory bytes without any blob URL (T09)", async () => {
    const container = pdfContainer();
    const placeholder = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    setPdfViewerBytes(placeholder, bytes);
    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(async () => ({
          getViewport: vi.fn(() => ({ width: 150, height: 212 })),
          render: vi.fn(() => ({ promise: Promise.resolve() })),
        })),
      }),
    });

    await renderPdfViewers(container);

    expect(getDocumentMock).toHaveBeenCalledWith({ data: bytes });
    expect(container.querySelector(".wp-attachment-viewer")?.getAttribute("data-pdf-render-state")).toBe(
      "rendered",
    );
    expect(container.innerHTML).not.toContain("blob:");
  });

  it("skips a placeholder that has neither a src nor registered bytes", async () => {
    const container = document.createElement("div");
    container.innerHTML = '<div class="wp-attachment-viewer" data-name="kosong.pdf"></div>';

    await renderPdfViewers(container);

    expect(getDocumentMock).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")?.dataset.pdfRenderState).toBeUndefined();
  });

  it("does not load pdf.js when there is no attachment (AC-009)", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>tanpa lampiran</p>";

    await renderPdfViewers(container);

    expect(getDocumentMock).not.toHaveBeenCalled();
  });

  it("shows a fallback message when the pdf fails to load", async () => {
    const container = pdfContainer();
    getDocumentMock.mockReturnValue({ promise: Promise.reject(new Error("bad pdf")) });

    await expect(renderPdfViewers(container)).resolves.toBeUndefined();
    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    expect(viewer.textContent).toContain("PDF tidak dapat ditampilkan");
    expect(viewer.textContent).toContain("Tidak ada halaman yang berhasil ditampilkan");
    expect(viewer.getAttribute("role")).toBe("status");
    expect(viewer.querySelector("canvas")).toBeNull();
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("does not fetch or render the same viewer twice", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(async () => ({
          getViewport: vi.fn(() => ({ width: 150, height: 212 })),
          render: renderMock,
        })),
      }),
    });

    await renderPdfViewers(container);
    await renderPdfViewers(container);

    expect(getDocumentMock).toHaveBeenCalledTimes(1);
    expect(renderMock).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll(".wp-attachment-viewer__page")).toHaveLength(1);
  });
});

describe("renderPdfViewers pagination", () => {
  function pdfContainer(): HTMLElement {
    const container = document.createElement("div");
    container.innerHTML = MARKUP;
    upgradeAttachmentBlocks(container);
    return container;
  }

  function threePageDoc(renderMock: ReturnType<typeof vi.fn>) {
    return {
      numPages: 3,
      getPage: vi.fn(async (pageNumber: number) => ({
        getViewport: vi.fn(() => ({ width: 150, height: 212 })),
        render: renderMock,
        pageNumber,
      })),
    };
  }

  function viewerParts(container: HTMLElement) {
    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    const controls = viewer.querySelector<HTMLElement>(".wp-attachment-viewer__controls")!;
    const overlay = viewer.querySelector<HTMLElement>(".wp-attachment-viewer__overlay")!;
    const prev = controls.querySelector<HTMLButtonElement>(".wp-attachment-viewer__prev")!;
    const next = controls.querySelector<HTMLButtonElement>(".wp-attachment-viewer__next")!;
    const overlayPrev = overlay.querySelector<HTMLButtonElement>(".wp-attachment-viewer__prev")!;
    const overlayNext = overlay.querySelector<HTMLButtonElement>(".wp-attachment-viewer__next")!;
    const status = controls.querySelector<HTMLElement>(".wp-attachment-viewer__status")!;
    const overlayStatus = overlay.querySelector<HTMLElement>(".wp-attachment-viewer__overlay-status")!;
    const announcement = viewer.querySelector<HTMLElement>(".wp-attachment-viewer__announcement")!;
    return { viewer, controls, overlay, prev, next, overlayPrev, overlayNext, status, overlayStatus, announcement };
  }

  it("renders page 1 only with current/total status and boundary controls", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const doc = threePageDoc(renderMock);
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) });

    await renderPdfViewers(container);

    expect(doc.getPage).toHaveBeenCalledTimes(1);
    expect(doc.getPage).toHaveBeenCalledWith(1);
    expect(container.querySelectorAll(".wp-attachment-viewer__page")).toHaveLength(1);
    const {
      overlay,
      prev,
      next,
      overlayPrev,
      overlayNext,
      status,
      overlayStatus,
      announcement,
    } = viewerParts(container);
    expect(status.textContent).toContain("Halaman 1 dari 3");
    expect(prev.disabled).toBe(false);
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    expect(next.disabled).toBe(false);
    expect(next.getAttribute("aria-disabled")).toBe("false");
    expect(overlayPrev.getAttribute("aria-disabled")).toBe("true");
    expect(overlayNext.getAttribute("aria-disabled")).toBe("false");
    expect(overlay.getAttribute("aria-hidden")).toBe("true");
    expect(overlayPrev.tabIndex).toBe(-1);
    expect(overlayNext.tabIndex).toBe(-1);
    expect(prev.tabIndex).toBe(0);
    expect(next.tabIndex).toBe(0);
    expect(overlayStatus.textContent).toBe(status.textContent);
    expect(announcement.getAttribute("aria-live")).toBe("polite");
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("navigates forward and back leaving a single canvas", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const doc = threePageDoc(renderMock);
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) });

    await renderPdfViewers(container);
    const { prev, next, overlayStatus, status } = viewerParts(container);

    next.click();
    await vi.waitFor(() => expect(doc.getPage).toHaveBeenCalledWith(2));
    await vi.waitFor(() => expect(status.textContent).toContain("Halaman 2 dari 3"));
    expect(overlayStatus.textContent).toBe(status.textContent);
    expect(container.querySelectorAll(".wp-attachment-viewer__page")).toHaveLength(1);
    expect(prev.getAttribute("aria-disabled")).toBe("false");

    prev.click();
    await vi.waitFor(() => expect(status.textContent).toContain("Halaman 1 dari 3"));
    expect(container.querySelectorAll(".wp-attachment-viewer__page")).toHaveLength(1);
    expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("true");
  });

  it("keeps unavailable boundary controls focusable and guards their activation", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const doc = threePageDoc(renderMock);
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) });

    await renderPdfViewers(container);
    const { prev, next, status } = viewerParts(container);

    document.body.append(container);
    try {
      prev.focus();
      expect(document.activeElement).toBe(prev);
      prev.click();
    } finally {
      container.remove();
    }
    expect(doc.getPage).toHaveBeenCalledTimes(1);

    next.click();
    await vi.waitFor(() => expect(status.textContent).toContain("Halaman 2 dari 3"));
    viewerParts(container).next.click();
    await vi.waitFor(() => expect(status.textContent).toContain("Halaman 3 dari 3"));
    expect(viewerParts(container).next.disabled).toBe(false);
    expect(viewerParts(container).next.getAttribute("aria-disabled")).toBe("true");
    expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("false");
    expect(doc.getPage).toHaveBeenCalledWith(3);
    viewerParts(container).next.click();
    expect(doc.getPage).toHaveBeenCalledTimes(3);

    const single = pdfContainer();
    const singleRender = vi.fn(() => ({ promise: Promise.resolve() }));
    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: vi.fn(async () => ({
          getViewport: vi.fn(() => ({ width: 150, height: 212 })),
          render: singleRender,
        })),
      }),
    });
    await renderPdfViewers(single);
    const singleParts = viewerParts(single);
    expect(singleParts.prev.disabled).toBe(false);
    expect(singleParts.next.disabled).toBe(false);
    expect(singleParts.prev.getAttribute("aria-disabled")).toBe("true");
    expect(singleParts.next.getAttribute("aria-disabled")).toBe("true");
  });

  it("locks navigation while a page render is pending", async () => {
    const container = pdfContainer();
    let releaseSecondPage!: () => void;
    const secondPageGate = new Promise<void>((resolve) => {
      releaseSecondPage = resolve;
    });
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const getPage = vi.fn(async (pageNumber: number) => {
      if (pageNumber === 2) await secondPageGate;
      return {
        getViewport: vi.fn(() => ({ width: 150, height: 212 })),
        render: renderMock,
      };
    });
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 3, getPage }) });

    await renderPdfViewers(container);
    const { next, overlayNext } = viewerParts(container);

    next.click();
    await vi.waitFor(() => {
      expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("true");
      expect(viewerParts(container).next.getAttribute("aria-disabled")).toBe("true");
    });
    expect(
      container.querySelector(".wp-attachment-viewer__pages")!.getAttribute("aria-busy"),
    ).toBe("true");
    next.click();
    overlayNext.click();
    next.click();
    releaseSecondPage();
    await vi.waitFor(() =>
      expect(viewerParts(container).status.textContent).toContain("Halaman 2 dari 3"),
    );

    expect(getPage.mock.calls.filter(([n]) => n === 2)).toHaveLength(1);
    expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("false");
    expect(viewerParts(container).next.getAttribute("aria-disabled")).toBe("false");
    expect(
      container.querySelector(".wp-attachment-viewer__pages")!.getAttribute("aria-busy"),
    ).toBe("false");
  });

  it("locks navigation while the page render promise is pending", async () => {
    const container = pdfContainer();
    let releaseRender!: () => void;
    const renderGate = new Promise<void>((resolve) => {
      releaseRender = resolve;
    });
    const getPage = vi.fn(async (pageNumber: number) => ({
      getViewport: vi.fn(() => ({ width: 150, height: 212 })),
      render: vi.fn(() => ({
        promise: pageNumber === 3 ? renderGate : Promise.resolve(),
      })),
    }));
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 3, getPage }) });

    await renderPdfViewers(container);
    const { overlayPrev, overlayNext } = viewerParts(container);
    viewerParts(container).next.click();
    await vi.waitFor(() =>
      expect(viewerParts(container).status.textContent).toContain("Halaman 2 dari 3"),
    );

    viewerParts(container).next.click();
    await vi.waitFor(() => {
      expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("true");
      expect(viewerParts(container).next.getAttribute("aria-disabled")).toBe("true");
    });
    expect(
      container.querySelector(".wp-attachment-viewer__pages")!.getAttribute("aria-busy"),
    ).toBe("true");
    // Competing navigation while the render is pending must be ignored.
    overlayPrev.click();
    viewerParts(container).next.click();
    overlayNext.click();

    releaseRender();
    await vi.waitFor(() =>
      expect(viewerParts(container).status.textContent).toContain("Halaman 3 dari 3"),
    );
    expect(viewerParts(container).prev.getAttribute("aria-disabled")).toBe("false");
    expect(viewerParts(container).next.getAttribute("aria-disabled")).toBe("true");
    expect(
      container.querySelector(".wp-attachment-viewer__pages")!.getAttribute("aria-busy"),
    ).toBe("false");
    expect(getPage.mock.calls.filter(([n]) => n === 3)).toHaveLength(1);
    expect(getPage.mock.calls.filter(([n]) => n === 1)).toHaveLength(1);
    expect(container.querySelectorAll(".wp-attachment-viewer__page")).toHaveLength(1);
  });

  it("announces a failed page render while retaining the last successful canvas and scroll", async () => {
    const container = pdfContainer();
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const getPage = vi.fn(async (pageNumber: number) => {
      if (pageNumber === 2) throw new Error("bad page");
      return {
        getViewport: vi.fn(() => ({ width: 150, height: 212 })),
        render: renderMock,
      };
    });
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 3, getPage }) });

    await renderPdfViewers(container);
    const initialParts = viewerParts(container);
    const displayedCanvas = container.querySelector("canvas")!;
    const pageWrap = container.querySelector<HTMLElement>(".wp-attachment-viewer__pages")!;
    pageWrap.scrollTop = 73;
    viewerParts(container).next.click();
    await vi.waitFor(() => expect(initialParts.announcement.textContent).toContain("gagal"));
    expect(container.querySelector("canvas")).toBe(displayedCanvas);
    expect(pageWrap.scrollTop).toBe(73);
    expect(initialParts.status.textContent).toContain("Halaman 1 dari 3");
    expect(initialParts.announcement.textContent).toContain("Tetap menampilkan halaman 1 dari 3");
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("keeps the previous page after a render promise rejects and resets internal scroll on success", async () => {
    const container = pdfContainer();
    const getPage = vi.fn(async (pageNumber: number) => ({
      getViewport: vi.fn(() => ({ width: 150, height: 212 })),
      render: vi.fn(() => ({
        promise:
          pageNumber === 3 ? Promise.reject(new Error("bad render")) : Promise.resolve(),
      })),
    }));
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages: 3, getPage }) });

    await renderPdfViewers(container);
    const parts = viewerParts(container);
    const pageWrap = container.querySelector<HTMLElement>(".wp-attachment-viewer__pages")!;
    pageWrap.scrollTop = 91;
    viewerParts(container).next.click();
    await vi.waitFor(() => expect(parts.status.textContent).toContain("Halaman 2 dari 3"));
    expect(pageWrap.scrollTop).toBe(0);
    const pageTwoCanvas = container.querySelector("canvas")!;
    pageWrap.scrollTop = 37;
    viewerParts(container).next.click();
    await vi.waitFor(() => expect(parts.announcement.textContent).toContain("gagal"));
    expect(container.querySelector("canvas")).toBe(pageTwoCanvas);
    expect(pageWrap.scrollTop).toBe(37);
    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    expect(parts.status.textContent).toContain("Halaman 2 dari 3");
    const download = container.querySelector("a.wp-attachment-download")!;
    expect(download.getAttribute("href")).toBe("/api/attachment/attachments/laporan-2026.pdf");
    // A failed later page leaves the initialized viewer available for retry.
    await expect(renderPdfViewers(container)).resolves.toBeUndefined();
    expect(viewer.dataset.pdfRenderState).toBe("rendered");
  });

  it("keeps the first toolbar touch active, reveals on a page touch, and hides outside", async () => {
    const container = pdfContainer();
    document.body.append(container);
    const doc = threePageDoc(vi.fn(() => ({ promise: Promise.resolve() })));
    getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) });

    try {
      await renderPdfViewers(container);
      const { viewer, overlay, overlayNext, next, status } = viewerParts(container);
      const firstTouch = new Event("pointerdown", { bubbles: true });
      Object.defineProperty(firstTouch, "pointerType", { value: "touch" });
      next.dispatchEvent(firstTouch);
      next.click();

      await vi.waitFor(() => expect(status.textContent).toContain("Halaman 2 dari 3"));
      expect(overlay.classList.contains("is-revealed")).toBe(true);
      expect(doc.getPage).toHaveBeenCalledTimes(2);

      const outsideTouch = new Event("pointerdown", { bubbles: true });
      Object.defineProperty(outsideTouch, "pointerType", { value: "touch" });
      document.body.dispatchEvent(outsideTouch);
      expect(overlay.classList.contains("is-revealed")).toBe(false);

      const pageTouch = new Event("pointerdown", { bubbles: true });
      Object.defineProperty(pageTouch, "pointerType", { value: "touch" });
      viewer.querySelector(".wp-attachment-viewer__pages")!.dispatchEvent(pageTouch);
      expect(overlay.classList.contains("is-revealed")).toBe(true);
      expect(doc.getPage).toHaveBeenCalledTimes(2);

      const secondTouch = new Event("pointerdown", { bubbles: true });
      Object.defineProperty(secondTouch, "pointerType", { value: "touch" });
      overlayNext.dispatchEvent(secondTouch);
      overlayNext.click();
      await vi.waitFor(() => expect(doc.getPage).toHaveBeenCalledWith(3));

      const finalOutsideTouch = new Event("pointerdown", { bubbles: true });
      Object.defineProperty(finalOutsideTouch, "pointerType", { value: "touch" });
      document.body.dispatchEvent(finalOutsideTouch);
      expect(viewer.querySelector(".wp-attachment-viewer__overlay")?.classList.contains("is-revealed")).toBe(false);
    } finally {
      container.remove();
    }
  });

  it.each([0, NaN])("shows the fallback for an invalid page count (%s)", async (numPages) => {
    const container = pdfContainer();
    const getPage = vi.fn();
    getDocumentMock.mockReturnValue({ promise: Promise.resolve({ numPages, getPage }) });

    await expect(renderPdfViewers(container)).resolves.toBeUndefined();

    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer")!;
    expect(viewer.textContent).toContain("PDF tidak dapat ditampilkan");
    expect(viewer.dataset.pdfRenderState).toBe("failed");
    expect(getPage).not.toHaveBeenCalled();
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("keeps viewers independent and init idempotent", async () => {
    const container = document.createElement("div");
    container.innerHTML = `${MARKUP}${MARKUP}`;
    upgradeAttachmentBlocks(container);
    const renderMock = vi.fn(() => ({ promise: Promise.resolve() }));
    const docs = [threePageDoc(renderMock), threePageDoc(renderMock)];
    getDocumentMock
      .mockReturnValueOnce({ promise: Promise.resolve(docs[0]) })
      .mockReturnValueOnce({ promise: Promise.resolve(docs[1]) });

    await renderPdfViewers(container);

    const viewers = Array.from(container.querySelectorAll<HTMLElement>(".wp-attachment-viewer"));
    expect(viewers).toHaveLength(2);
    const nextButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        ".wp-attachment-viewer__controls .wp-attachment-viewer__next",
      ),
    );
    expect(nextButtons).toHaveLength(2);

    nextButtons[0].click();
    await vi.waitFor(() =>
      expect(viewers[0].querySelector(".wp-attachment-viewer__status")!.textContent).toContain(
        "Halaman 2 dari 3",
      ),
    );
    expect(viewers[1].querySelector(".wp-attachment-viewer__status")!.textContent).toContain(
      "Halaman 1 dari 3",
    );

    const callsBefore = getDocumentMock.mock.calls.length;
    await renderPdfViewers(container);
    expect(getDocumentMock.mock.calls.length).toBe(callsBefore);
    expect(container.querySelectorAll(".wp-attachment-viewer__controls")).toHaveLength(2);
  });
});

describe("published media dispatch", () => {
  const videoBlock =
    '<div class="wp-attachment" data-file-mime="video/mp4" data-file-size="5000000" data-file-name="promo.mp4"><a href="/storage/media/aB3xY9zQ/2026/09/promo.mp4">promo.mp4</a></div>';
  const audioBlock =
    '<div class="wp-attachment" data-file-mime="audio/mpeg" data-file-size="300000" data-file-name="lagu.mp3"><a href="/storage/media/aB3xY9zQ/2026/09/lagu.mp3">lagu.mp3</a></div>';
  const foreignVideoBlock =
    '<div class="wp-attachment" data-file-mime="video/mp4" data-file-name="promo.mp4"><a href="https://files.example.test/media/promo.mp4">promo.mp4</a></div>';
  const mediaPdfBlock =
    '<div class="wp-attachment" data-file-mime="application/pdf" data-file-name="laporan.pdf"><a href="/storage/media/aB3xY9zQ/2026/09/laporan.pdf">laporan.pdf</a></div>';

  function upgrade(html: string): HTMLElement {
    const container = document.createElement("div");
    container.innerHTML = html;
    upgradeAttachmentBlocks(container);
    return container;
  }

  it("renders video attachments as an inline player (AC-016)", () => {
    const container = upgrade(videoBlock);
    const video = container.querySelector("video");

    expect(video).not.toBeNull();
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("preload", "metadata");
    expect(video).toHaveAttribute("src", "/api/attachment/media/aB3xY9zQ/2026/09/promo.mp4");
    expect(video).toHaveAttribute("aria-label", "promo.mp4");
    expect(container.querySelector(".wp-attachment-viewer__meta")?.textContent).toContain("MB");
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();

    upgradeAttachmentBlocks(container);
    expect(container.querySelectorAll("video")).toHaveLength(1);
  });

  it("renders audio attachments as an inline player (AC-017)", () => {
    const container = upgrade(audioBlock);
    const audio = container.querySelector("audio");

    expect(audio).not.toBeNull();
    expect(audio).toHaveAttribute("controls");
    expect(audio).toHaveAttribute("src", "/api/attachment/media/aB3xY9zQ/2026/09/lagu.mp3");
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("keeps foreign-origin media as a download card (AC-022)", () => {
    const container = upgrade(foreignVideoBlock);

    expect(container.querySelector("video, audio")).toBeNull();
    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();
  });

  it("degrades a failed player to the fallback message + download (AC-021)", () => {
    const container = upgrade(videoBlock);
    const video = container.querySelector("video")!;

    video.dispatchEvent(new Event("error"));

    const block = container.querySelector(".wp-attachment")!;
    // A failed player must not be announced as a PDF failure (T15 review).
    expect(block.textContent).toContain("Media tidak dapat diputar");
    expect(block.textContent).not.toContain("PDF tidak dapat ditampilkan");
    expect(block.textContent).toContain("promo.mp4");
    expect(container.querySelector("a.wp-attachment-download")).not.toBeNull();
  });

  it("keeps non-media documents as download cards (AC-020)", () => {
    const container = upgrade(
      '<div class="wp-attachment" data-file-mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-file-name="standar.docx"><a href="/storage/media/aB3xY9zQ/2026/09/standar.docx">standar.docx</a></div>',
    );

    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();
    expect(container.querySelector("video, audio")).toBeNull();
    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
  });

  it("targets media PDFs at the proxy in viewer and download (AC-012)", () => {
    const container = upgrade(mediaPdfBlock);

    expect(container.querySelector(".wp-attachment-viewer")?.getAttribute("data-src")).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf",
    );
    expect(container.querySelector("a.wp-attachment-download")?.getAttribute("href")).toBe(
      "/api/attachment/media/aB3xY9zQ/2026/09/laporan.pdf",
    );
  });

  it("emits no data-pdf-embed marker for any media type (spec-feature-pdf-viewer-toggle REQ-005, supersedes CON-002)", () => {
    const videoHtml = attachmentHtml({
      url: "/storage/media/aB3xY9zQ/2026/09/promo.mp4",
      name: "promo.mp4",
      size: 5000000,
      mime_type: "video/mp4",
    });
    expect(videoHtml).not.toContain("data-pdf-embed");

    const pdfHtml = attachmentHtml({
      url: "/storage/media/aB3xY9zQ/2026/09/laporan.pdf",
      name: "laporan.pdf",
      mime_type: "application/pdf",
    });
    expect(pdfHtml).not.toContain("data-pdf-embed");
  });
});

describe("pdf viewer toggle presentation (spec-feature-pdf-viewer-toggle)", () => {
  const unstampedPdfBlock =
    '<div class="wp-attachment" data-file-mime="application/pdf" data-file-name="sop.pdf" data-file-size="2048"><a href="/storage/attachments/sop.pdf">sop.pdf</a></div>';

  function upgradeWithOptions(html: string, options?: { pdfViewerEnabled?: boolean }): HTMLElement {
    const container = document.createElement("div");
    container.innerHTML = html;
    upgradeAttachmentBlocks(container, options);
    return container;
  }

  describe("resolvePdfPresentation", () => {
    it.each([
      ["0", true, "card"],
      ["0", false, "card"],
      ["1", true, "viewer"],
      ["1", false, "viewer"],
      [null, true, "viewer"],
      [null, false, "card"],
      ["", true, "viewer"],
      ["true", false, "card"],
      ["2", false, "card"],
    ] as ReadonlyArray<[string | null, boolean, "viewer" | "card"]>)(
      "attr %j + document toggle %s resolves to %s",
      (attr, pdfViewerEnabled, expected) => {
        expect(resolvePdfPresentation(attr, pdfViewerEnabled)).toBe(expected);
      },
    );
  });

  it("renders a download card for an unmarked pdf block when the document toggle is off (AC-002)", () => {
    const container = upgradeWithOptions(unstampedPdfBlock, { pdfViewerEnabled: false });

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    const card = container.querySelector(".wp-attachment-card");
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain("sop.pdf");
    const download = container.querySelector("a.wp-attachment-download")!;
    expect(download.getAttribute("href")).toBe("/api/attachment/attachments/sop.pdf");
    expect(download.getAttribute("download")).toBe("sop.pdf");
  });

  it("does not import pdf.js when the document toggle is off (REQ-007)", async () => {
    const container = upgradeWithOptions(unstampedPdfBlock, { pdfViewerEnabled: false });

    await renderPdfViewers(container);

    expect(pdfModuleLoadedMock).not.toHaveBeenCalled();
    expect(getDocumentMock).not.toHaveBeenCalled();
  });

  it("forces the viewer for an explicit data-pdf-embed=1 block even when the toggle is off (AC-003)", () => {
    const container = upgradeWithOptions(
      unstampedPdfBlock.replace('class="wp-attachment"', 'class="wp-attachment" data-pdf-embed="1"'),
      { pdfViewerEnabled: false },
    );

    expect(container.querySelector(".wp-attachment-viewer")).not.toBeNull();
    expect(container.querySelector(".wp-attachment-card")).toBeNull();
    expect(container.querySelector("a.wp-attachment-download")!.getAttribute("href")).toBe(
      "/api/attachment/attachments/sop.pdf",
    );
  });

  it("forces a download card for an explicit data-pdf-embed=0 block even when the toggle is on (AC-004)", () => {
    const container = upgradeWithOptions(
      unstampedPdfBlock.replace('class="wp-attachment"', 'class="wp-attachment" data-pdf-embed="0"'),
      { pdfViewerEnabled: true },
    );

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(container.querySelector(".wp-attachment-card")).not.toBeNull();
  });

  it("keeps default-call parity: an unmarked pdf block renders the viewer (AC-001)", () => {
    const container = upgradeWithOptions(unstampedPdfBlock);

    expect(container.querySelector(".wp-attachment-viewer")).not.toBeNull();
    expect(container.querySelector(".wp-attachment-card")).toBeNull();
  });

  it("leaves media blocks unaffected by the toggle (AC-010)", () => {
    const container = upgradeWithOptions(
      '<div class="wp-attachment" data-file-mime="video/mp4" data-file-size="5000000" data-file-name="promo.mp4"><a href="/storage/media/aB3xY9zQ/2026/09/promo.mp4">promo.mp4</a></div>',
      { pdfViewerEnabled: false },
    );

    expect(container.querySelector("video")).not.toBeNull();
    expect(container.querySelector(".wp-attachment-card")).toBeNull();
  });

  it.each([
    ["audio", '<div class="wp-attachment" data-file-mime="audio/mpeg" data-file-name="intro.mp3"><a href="/storage/media/aB3xY9zQ/2026/09/intro.mp3">intro.mp3</a></div>', "audio"],
    ["document", '<div class="wp-attachment" data-file-mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document" data-file-name="manual.docx"><a href="/storage/attachments/manual.docx">manual.docx</a></div>', ".wp-attachment-card"],
  ])("leaves %s attachment rendering unchanged when the PDF toggle is off (AC-010)", (_kind, html, expectedSelector) => {
    const container = upgradeWithOptions(html, { pdfViewerEnabled: false });

    expect(container.querySelector(expectedSelector)).not.toBeNull();
    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
  });

  it("stays idempotent when upgraded twice with the toggle off", () => {
    const container = upgradeWithOptions(unstampedPdfBlock, { pdfViewerEnabled: false });
    const firstHtml = container.innerHTML;

    upgradeAttachmentBlocks(container, { pdfViewerEnabled: false });

    expect(container.innerHTML).toBe(firstHtml);
    expect(container.querySelectorAll(".wp-attachment-card")).toHaveLength(1);
    expect(container.querySelectorAll("a.wp-attachment-download")).toHaveLength(1);
  });
});
