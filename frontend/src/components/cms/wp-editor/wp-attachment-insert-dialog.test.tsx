import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WpAttachmentInsertDialog } from "./wp-attachment-insert-dialog";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

const uploadMock = vi.fn();
const listMock = vi.fn();

vi.mock("@/lib/cms-admin-client", () => ({
  adminUploadAttachment: (file: File) => uploadMock(file),
  adminList: (path: string, params?: Record<string, unknown>) => listMock(path, params),
}));

const libraryFile = {
  id: 7,
  filename: "media/aB3xY9zQ/2026/09/laporan.pdf",
  original_name: "laporan.pdf",
  mime_type: "application/pdf",
  size: 4338219,
  url: "https://api.test/storage/media/aB3xY9zQ/2026/09/laporan.pdf",
} as AdminMediaFile;

const pdfFile = new File(["pdf-bytes"], "Laporan 2026.pdf", { type: "application/pdf" });

const inserted = vi.fn();
const onOpenChange = vi.fn();

function renderOpen() {
  render(<WpAttachmentInsertDialog open onOpenChange={onOpenChange} onInsert={inserted} />);
}

beforeEach(() => {
  uploadMock.mockReset();
  listMock.mockReset();
  listMock.mockResolvedValue({ data: [libraryFile], meta: { last_page: 1 } });
  inserted.mockReset();
  onOpenChange.mockReset();
});

afterEach(cleanup);

describe("WpAttachmentInsertDialog", () => {
  it("uploads a pdf and inserts the uploaded attachment (AC-001)", async () => {
    const user = userEvent.setup();
    uploadMock.mockResolvedValue({
      url: "https://api.test/storage/attachments/laporan-2026.pdf",
      name: "Laporan 2026.pdf",
      size: 1048576,
      mime_type: "application/pdf",
    });
    renderOpen();

    await user.upload(await screen.findByLabelText(/pilih berkas/i), pdfFile);

    expect(uploadMock).toHaveBeenCalledWith(pdfFile);
    expect(inserted).toHaveBeenCalledWith({
      url: "https://api.test/storage/attachments/laporan-2026.pdf",
      name: "Laporan 2026.pdf",
      size: 1048576,
      mime_type: "application/pdf",
    });
  });

  it("surfaces upload errors and allows retry (REQ-004)", async () => {
    const user = userEvent.setup();
    uploadMock.mockRejectedValue(new Error("Berkas terlalu besar"));
    renderOpen();

    await user.upload(await screen.findByLabelText(/pilih berkas/i), pdfFile);

    expect(await screen.findByText(/berkas terlalu besar/i)).toBeInTheDocument();
    expect(inserted).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/pilih berkas/i)).toBeEnabled();
  });

  it("inserts from a manual URL + name via the URL tab (AC-001)", async () => {
    const user = userEvent.setup();
    renderOpen();

    await user.click(screen.getByRole("tab", { name: /url/i }));
    await user.type(screen.getByLabelText(/url berkas/i), "https://api.test/storage/attachments/laporan.pdf");
    await user.type(screen.getByLabelText(/nama berkas/i), "laporan.pdf");
    await user.click(screen.getByRole("button", { name: /sisipkan/i }));

    expect(inserted).toHaveBeenCalledWith({
      url: "https://api.test/storage/attachments/laporan.pdf",
      name: "laporan.pdf",
      size: undefined,
      mime_type: undefined,
    });
  });

  it("disables URL submission while an upload is pending", async () => {
    const user = userEvent.setup();
    let resolveUpload!: (value: { url: string; name: string; size: number; mime_type: string }) => void;
    uploadMock.mockReturnValue(new Promise((resolve) => { resolveUpload = resolve; }));
    renderOpen();

    await user.click(screen.getByRole("tab", { name: /url/i }));
    await user.type(screen.getByLabelText(/url berkas/i), "https://api.test/storage/attachments/manual.pdf");
    await user.click(screen.getByRole("tab", { name: /upload/i }));
    await user.upload(await screen.findByLabelText(/pilih berkas/i), pdfFile);

    expect(screen.getByRole("button", { name: /sisipkan/i })).toBeDisabled();

    resolveUpload({
      url: "https://api.test/storage/attachments/laporan-2026.pdf",
      name: "Laporan 2026.pdf",
      size: 1048576,
      mime_type: "application/pdf",
    });
    await waitFor(() => expect(inserted).toHaveBeenCalled());
  });

  it("renders Upload, Media Library, and URL tabs in a 3-column grid (AC-001)", () => {
    renderOpen();

    const tabNames = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabNames).toEqual(["Upload", "Media Library", "URL"]);
    expect(screen.getByRole("tablist").className).toContain("grid-cols-3");
  });

  it("opens the picker scoped to documents + audio, fetching only once opened (AC-002)", async () => {
    const user = userEvent.setup();
    renderOpen();
    expect(listMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("tab", { name: /media library/i }));
    await user.click(screen.getByRole("button", { name: /pilih dari media library/i }));

    await screen.findByText("laporan.pdf");
    expect(screen.getByText("Pilih berkas")).toBeInTheDocument();
    expect(listMock).toHaveBeenCalledWith(
      "admin/media-files",
      expect.objectContaining({ type: "file" }),
    );
  });

  it("re-scans with type=video when the Video selector is chosen (AC-015)", async () => {
    const user = userEvent.setup();
    renderOpen();

    await user.click(screen.getByRole("tab", { name: /media library/i }));
    await user.click(screen.getByRole("button", { name: /^video$/i }));
    await user.click(screen.getByRole("button", { name: /pilih dari media library/i }));

    await waitFor(() =>
      expect(listMock).toHaveBeenCalledWith(
        "admin/media-files",
        expect.objectContaining({ type: "video" }),
      ),
    );
  });

  it("inserts the picked library file with its metadata and closes (AC-003)", async () => {
    const user = userEvent.setup();
    renderOpen();

    await user.click(screen.getByRole("tab", { name: /media library/i }));
    await user.click(screen.getByRole("button", { name: /pilih dari media library/i }));
    await user.click(await screen.findByRole("button", { name: /laporan\.pdf/i }));

    expect(inserted).toHaveBeenCalledWith({
      url: "https://api.test/storage/media/aB3xY9zQ/2026/09/laporan.pdf",
      name: "laporan.pdf",
      size: 4338219,
      mime_type: "application/pdf",
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
