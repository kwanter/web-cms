import { describe, expect, it, vi } from "vitest";

import { attachmentHtml, parseAttachmentBlock, renderPdfViewers, upgradeAttachmentBlocks } from "./attachment";
import { sanitizeHtml } from "./sanitize-html";

const { getDocumentMock } = vi.hoisted(() => ({ getDocumentMock: vi.fn() }));

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: getDocumentMock,
}));

const MARKUP =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="Laporan 2026.pdf" data-file-size="1048576"><a href="https://api.pn-tanahgrogot.go.id/storage/attachments/laporan-2026.pdf">Laporan 2026.pdf</a></div>';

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

    const download = container.querySelector("a.wp-attachment-download");
    expect(download).not.toBeNull();
    expect(download!.getAttribute("href")).toBe("/api/attachment/attachments/laporan-2026.pdf");
    expect(download!.getAttribute("download")).toBe("Laporan 2026.pdf");
    expect(container.querySelector("a[href*='/storage/']")).toBeNull();
  });

  it("upgrades non-pdf attachments into a download card without a viewer (AC-005)", () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<div class="wp-attachment" data-pdf-embed="0" data-file-name="standar.docx"><a href="/storage/attachments/docs/standar.docx">standar.docx</a></div>';

    upgradeAttachmentBlocks(container);

    expect(container.querySelector(".wp-attachment-viewer")).toBeNull();
    const card = container.querySelector(".wp-attachment-card");
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain("standar.docx");
    const download = container.querySelector("a.wp-attachment-download");
    expect(download!.getAttribute("href")).toBe("/storage/attachments/docs/standar.docx");
    expect(download!.getAttribute("download")).toBe("standar.docx");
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

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.min.mjs");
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
    expect(container.querySelector(".wp-attachment-viewer")!.textContent).toContain("PDF tidak dapat ditampilkan");
  });
});
