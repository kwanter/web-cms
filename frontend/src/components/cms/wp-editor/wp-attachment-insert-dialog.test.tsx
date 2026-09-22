import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WpAttachmentInsertDialog } from "./wp-attachment-insert-dialog";

const uploadMock = vi.fn();

vi.mock("@/lib/cms-admin-client", () => ({
  adminUploadAttachment: (file: File) => uploadMock(file),
}));

const pdfFile = new File(["pdf-bytes"], "Laporan 2026.pdf", { type: "application/pdf" });

const inserted = vi.fn();
const onOpenChange = vi.fn();

function renderOpen() {
  render(<WpAttachmentInsertDialog open onOpenChange={onOpenChange} onInsert={inserted} />);
}

beforeEach(() => {
  uploadMock.mockReset();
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
});
