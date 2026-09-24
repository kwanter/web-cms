import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMediaFileBytesMock, downloadMediaFileMock, getDocumentMock } = vi.hoisted(() => ({
  fetchMediaFileBytesMock: vi.fn(),
  downloadMediaFileMock: vi.fn(),
  getDocumentMock: vi.fn(),
}));

vi.mock("@/lib/cms-admin-client", () => ({
  resolveAdminAssetUrl: (path: string | null | undefined) =>
    path ? `https://backend.test/storage/${path.replace(/^\/+/, "")}` : null,
  fetchMediaFileBytes: fetchMediaFileBytesMock,
  downloadMediaFile: downloadMediaFileMock,
  updateFileMetadata: vi.fn(),
}));

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: getDocumentMock,
}));

vi.mock("./metadata-panel", () => ({
  MetadataPanel: ({ file }: { file: { original_name: string } }) => (
    <div data-testid="metadata-stub">{file.original_name}</div>
  ),
}));

import { FilePreview } from "./file-preview";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

function mediaFile(overrides: Partial<AdminMediaFile> = {}): AdminMediaFile {
  return {
    id: 7,
    filename: "sop.pdf",
    original_name: "SOP.pdf",
    mime_type: "application/pdf",
    size: 1048576,
    disk: "local",
    path: "attachments/SOP.pdf",
    url: "/storage/attachments/SOP.pdf",
    is_favorite: false,
    uploaded_by: 1,
    uploader: { id: 1, name: "Operator Uji" },
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    is_pdf: true,
    ...overrides,
  };
}

function pdfDocument() {
  return {
    promise: Promise.resolve({
      numPages: 3,
      getPage: vi.fn(async () => ({
        getViewport: vi.fn(() => ({ width: 150, height: 212 })),
        render: vi.fn(() => ({ promise: Promise.resolve() })),
      })),
    }),
  };
}

beforeEach(() => {
  fetchMediaFileBytesMock
    .mockReset()
    .mockImplementation(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]));
  downloadMediaFileMock.mockReset().mockResolvedValue(undefined);
  getDocumentMock.mockReset().mockImplementation(pdfDocument);
});

afterEach(cleanup);

describe("FilePreview PDF surface (AC-010/016/017)", () => {
  it("renders the shared viewer from admin bytes instead of a public iframe", async () => {
    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    await waitFor(() =>
      expect(getDocumentMock).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(Uint8Array) })),
    );

        expect(fetchMediaFileBytesMock).toHaveBeenCalledWith(7);
    const viewer = document.querySelector<HTMLElement>(".wp-attachment-viewer");
    expect(viewer?.dataset.name).toBe("SOP.pdf");
    expect(viewer?.dataset.pdfRenderState).toBe("rendered");
    // REQ-009: overlay and retained toolbar share one page-state source.
    expect(screen.getAllByText("Halaman 1 dari 3")).toHaveLength(2);
    expect(document.querySelector("iframe")).toBeNull();
    expect(screen.getByTestId("metadata-stub")).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("blob:");
  });

  it("keeps the image branch on the asset URL without touching pdf.js", () => {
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

    const image = document.querySelector("img");
    expect(image?.getAttribute("src")).toBe("https://backend.test/storage/images/logo.png");
    expect(fetchMediaFileBytesMock).not.toHaveBeenCalled();
    expect(getDocumentMock).not.toHaveBeenCalled();
    expect(document.querySelector(".wp-attachment-viewer")).toBeNull();
  });

  it("keeps the video branch unchanged", () => {
    render(
      <FilePreview
        file={mediaFile({
          id: 11,
          mime_type: "video/mp4",
          original_name: "rekaman.mp4",
          path: "videos/rekaman.mp4",
          is_pdf: false,
        })}
        onClose={vi.fn()}
      />,
    );

    const video = document.querySelector("video");
    expect(video?.getAttribute("src")).toBe("https://backend.test/storage/videos/rekaman.mp4");
    expect(video?.hasAttribute("controls")).toBe(true);
    expect(fetchMediaFileBytesMock).not.toHaveBeenCalled();
  });

  it("keeps the unsupported-type fallback with its download anchor", () => {
    render(
      <FilePreview
        file={mediaFile({
          id: 13,
          mime_type: "application/zip",
          original_name: "paket.zip",
          path: "files/paket.zip",
          is_pdf: false,
        })}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/pratinjau tidak tersedia/i)).toBeTruthy();
    const anchor = document.querySelector('a[download="paket.zip"]');
    expect(anchor?.getAttribute("href")).toBe("https://backend.test/storage/files/paket.zip");
    expect(fetchMediaFileBytesMock).not.toHaveBeenCalled();
  });

  it("downloads PDFs through the credentialed transport, not the dead asset URL", async () => {
    const user = userEvent.setup();
    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    await waitFor(() => expect(getDocumentMock).toHaveBeenCalled());

    const download = screen.getByRole("button", { name: /unduh berkas/i });
    await user.click(download);

    expect(downloadMediaFileMock).toHaveBeenCalledWith(7, "SOP.pdf");
    expect(document.body.innerHTML).not.toContain("https://backend.test/storage/attachments/SOP.pdf");
  });

  it("surfaces a failed credentialed download instead of rejecting silently", async () => {
    const user = userEvent.setup();
    downloadMediaFileMock.mockRejectedValue(new Error("gagal"));
    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    await waitFor(() => expect(getDocumentMock).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: /unduh berkas/i }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Unduhan gagal");
  });

  it("clears the download error after a successful retry", async () => {
    const user = userEvent.setup();
    downloadMediaFileMock.mockRejectedValueOnce(new Error("gagal"));
    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    await waitFor(() => expect(getDocumentMock).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: /unduh berkas/i }));
    expect(await screen.findByRole("alert")).toBeTruthy();

    downloadMediaFileMock.mockResolvedValueOnce(undefined);
    await user.click(screen.getByRole("button", { name: /unduh berkas/i }));

    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("reports a denied byte read without losing the dialog or metadata", async () => {    fetchMediaFileBytesMock.mockRejectedValue(new Error("Tidak diizinkan"));

    render(<FilePreview file={mediaFile()} onClose={vi.fn()} />);

    expect(await screen.findByText(/tidak dapat dibuka/i)).toBeTruthy();
    expect(document.querySelector(".wp-attachment-viewer")).toBeNull();
    expect(getDocumentMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("metadata-stub")).toBeTruthy();
    expect(screen.getAllByText("SOP.pdf").length).toBeGreaterThanOrEqual(1);
  });
});