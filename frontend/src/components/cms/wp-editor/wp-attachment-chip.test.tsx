import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { resolveAdminPdfFileIdMock, fetchMediaFileBytesMock, downloadMediaFileMock, getDocumentMock } = vi.hoisted(() => ({
  resolveAdminPdfFileIdMock: vi.fn(),
  fetchMediaFileBytesMock: vi.fn(),
  downloadMediaFileMock: vi.fn(),
  getDocumentMock: vi.fn(),
}));

vi.mock("@/lib/cms-admin-client", () => ({
  resolveAdminPdfFileId: resolveAdminPdfFileIdMock,
  fetchMediaFileBytes: fetchMediaFileBytesMock,
  downloadMediaFile: downloadMediaFileMock,
}));

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: getDocumentMock,
}));

const { renderPdfViewersMock } = vi.hoisted(() => ({ renderPdfViewersMock: vi.fn() }));

vi.mock("@/lib/attachment", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/attachment")>();
  return { ...actual, renderPdfViewers: renderPdfViewersMock };
});

import { WpBlockCanvas } from "./wp-block-canvas";

const PDF_BLOCK =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="SOP.pdf" data-file-mime="application/pdf"><a href="/storage/attachments/SOP.pdf">SOP.pdf</a></div>';
const DOCX_BLOCK =
  '<div class="wp-attachment" data-file-name="standar.docx" data-file-mime="application/vnd.openxmlformats-officedocument.wordprocessingml.document"><a href="/storage/attachments/standar.docx">standar.docx</a></div>';
const EXTERNAL_PDF_BLOCK =
  '<div class="wp-attachment" data-pdf-embed="1" data-file-name="report.pdf"><a href="https://files.example.test/report.pdf">report.pdf</a></div>';

let getClientRectsSpy: ReturnType<typeof vi.spyOn> | undefined;

function pdfDocument() {
  return {
    promise: Promise.resolve({
      numPages: 2,
      getPage: vi.fn(async () => ({
        getViewport: vi.fn(() => ({ width: 150, height: 212 })),
        render: vi.fn(() => ({ promise: Promise.resolve() })),
      })),
    }),
  };
}

beforeEach(async () => {
  resolveAdminPdfFileIdMock.mockReset().mockResolvedValue(7);
  downloadMediaFileMock.mockReset().mockResolvedValue(undefined);
  fetchMediaFileBytesMock
    .mockReset()
    .mockImplementation(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]));
  getDocumentMock.mockReset().mockImplementation(pdfDocument);
  // Delegate to the real renderer by default; individual tests can reject.
  const actualAttachment = await vi.importActual<typeof import("@/lib/attachment")>("@/lib/attachment");
  renderPdfViewersMock.mockReset().mockImplementation(actualAttachment.renderPdfViewers);

  getClientRectsSpy = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([] as unknown as DOMRectList);
  Object.defineProperty(Text.prototype, "getClientRects", { configurable: true, value: () => [] });
  Object.defineProperty(Text.prototype, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) });
  Object.defineProperty(Range.prototype, "getClientRects", { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) });
});

afterEach(() => {
  cleanup();
  getClientRectsSpy?.mockRestore();
  getClientRectsSpy = undefined;
  Reflect.deleteProperty(Text.prototype, "getClientRects");
  Reflect.deleteProperty(Text.prototype, "getBoundingClientRect");
  Reflect.deleteProperty(Range.prototype, "getClientRects");
  Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
});

describe("editor PDF chip (AC-010/016/017)", () => {
  it("opens the shared viewer from the chip through the credentialed admin transport", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WpBlockCanvas value={PDF_BLOCK} onChange={vi.fn()} postId={42} postType="post" />,
    );

    const chip = await screen.findByRole("button", { name: /lihat pdf/i });
    expect(chip.getAttribute("aria-expanded")).toBe("false");

    await user.click(chip);

    await waitFor(() =>
      expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) })),
    );
    expect(resolveAdminPdfFileIdMock).toHaveBeenCalledWith({
      path: "attachments/SOP.pdf",
      postType: "post",
      postId: 42,
    });
    expect(fetchMediaFileBytesMock).toHaveBeenCalledWith(7);
    const viewer = container.querySelector<HTMLElement>(".wp-attachment-viewer");
    expect(viewer?.dataset.name).toBe("SOP.pdf");
    expect(chip.getAttribute("aria-expanded")).toBe("true");
    // Bytes are handed to pdf.js in memory: no blob URL may reach the DOM or
    // pdf.js, because CSP connect-src never allows blob: (production too).
    expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) }));
    expect(getDocumentMock).not.toHaveBeenCalledWith(expect.objectContaining({ url: expect.anything() }));
    expect(container.innerHTML).not.toContain("blob:");
  });

  it("keeps content, sibling blocks, and edits untouched while opening and closing", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <WpBlockCanvas
        value={`<p>before</p>${PDF_BLOCK}${DOCX_BLOCK}<p>after</p>`}
        onChange={onChange}
        postId={42}
        postType="post"
      />,
    );

    const chip = await screen.findByRole("button", { name: /lihat pdf/i });
    await user.click(chip);
    await waitFor(() => expect(getDocumentMock).toHaveBeenCalled());

    expect(screen.getByText("before")).toBeTruthy();
    expect(screen.getByText("after")).toBeTruthy();
    expect(screen.getByText("standar.docx")).toBeTruthy();

    const viewerBefore = container.querySelector<HTMLElement>(".wp-attachment-viewer");
    expect(viewerBefore).not.toBeNull();
    expect(viewerBefore!.dataset.pdfRenderState).toBe("rendered");

    await user.click(chip);

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("before")).toBeTruthy();
    expect(screen.getByText("after")).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")).toBeNull();
    expect(container.innerHTML).not.toContain("blob:");
  });

  it("leaves non-PDF attachment blocks without a chip", async () => {
    render(<WpBlockCanvas value={DOCX_BLOCK} onChange={vi.fn()} postId={42} postType="post" />);

    await screen.findByText("standar.docx");
    expect(screen.queryByRole("button", { name: /lihat pdf/i })).toBeNull();
    expect(resolveAdminPdfFileIdMock).not.toHaveBeenCalled();
  });

  it("does not chip or read an external PDF link", async () => {
    render(<WpBlockCanvas value={EXTERNAL_PDF_BLOCK} onChange={vi.fn()} postId={42} postType="post" />);

    await screen.findByText("report.pdf");
    expect(screen.queryByRole("button", { name: /lihat pdf/i })).toBeNull();
    expect(resolveAdminPdfFileIdMock).not.toHaveBeenCalled();
    expect(fetchMediaFileBytesMock).not.toHaveBeenCalled();
  });

  it("reports a denied admin read without discarding the edited content", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    resolveAdminPdfFileIdMock.mockRejectedValue(new Error("Tidak diizinkan"));

    const { container } = render(
      <WpBlockCanvas value={PDF_BLOCK} onChange={onChange} postId={42} postType="post" />,
    );

    await user.click(await screen.findByRole("button", { name: /lihat pdf/i }));

    expect(await screen.findByText(/tidak dapat dibuka/i)).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")).toBeNull();
    expect(getDocumentMock).not.toHaveBeenCalled();
  });

  it("asks to save the draft first when the post has no id yet", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<WpBlockCanvas value={PDF_BLOCK} onChange={onChange} />);

    await user.click(await screen.findByRole("button", { name: /lihat pdf/i }));

    expect(await screen.findByText(/simpan draf/i)).toBeTruthy();
    expect(resolveAdminPdfFileIdMock).not.toHaveBeenCalled();
    expect(fetchMediaFileBytesMock).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports a denied byte fetch after the anchor resolves, without a viewer", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    fetchMediaFileBytesMock.mockRejectedValue(new Error("Gagal mengunduh"));

    const { container } = render(
      <WpBlockCanvas value={PDF_BLOCK} onChange={onChange} postId={42} postType="post" />,
    );

    await user.click(await screen.findByRole("button", { name: /lihat pdf/i }));

    expect(await screen.findByText(/tidak dapat dibuka/i)).toBeTruthy();
    expect(resolveAdminPdfFileIdMock).toHaveBeenCalledWith({
      path: "attachments/SOP.pdf",
      postType: "post",
      postId: 42,
    });
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")).toBeNull();
    expect(getDocumentMock).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("surfaces a failed viewer load instead of an unhandled rejection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderPdfViewersMock.mockRejectedValueOnce(new Error("chunk load failed"));

    const { container } = render(
      <WpBlockCanvas value={PDF_BLOCK} onChange={onChange} postId={42} postType="post" />,
    );

    await user.click(await screen.findByRole("button", { name: /lihat pdf/i }));

    expect(await screen.findByText(/tidak dapat dimuat/i)).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".wp-attachment-viewer")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("re-fetches authorization on each expand and offers the credentialed download", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <WpBlockCanvas value={PDF_BLOCK} onChange={vi.fn()} postId={42} postType="post" />,
    );

    const chip = await screen.findByRole("button", { name: /lihat pdf/i });
    await user.click(chip);
    await waitFor(() => expect(getDocumentMock).toHaveBeenCalledTimes(1));

    await user.click(chip);
    await user.click(chip);
    await waitFor(() => expect(resolveAdminPdfFileIdMock).toHaveBeenCalledTimes(2));

    const download = await screen.findByRole("button", { name: /unduh sop\.pdf/i });
    await user.click(download);
    expect(downloadMediaFileMock).toHaveBeenCalledWith(7, "SOP.pdf");
    expect(container.innerHTML).not.toContain("blob:");
  });
});