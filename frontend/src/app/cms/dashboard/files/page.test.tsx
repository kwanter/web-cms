import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/cms/dashboard/files",
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
}));

vi.mock("@/lib/cms-admin-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms-admin-client")>(
    "@/lib/cms-admin-client",
  );
  return {
    ...actual,
    listMediaFiles: vi.fn(),
    getMediaFileStats: vi.fn(),
  };
});

import { listMediaFiles, getMediaFileStats } from "@/lib/cms-admin-client";

import FilesPage from "./page";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

const file: AdminMediaFile = {
  id: 3,
  filename: "surat-putusan.pdf",
  original_name: "Surat Putusan.pdf",
  mime_type: "application/pdf",
  size: 2048,
  disk: "public",
  path: "media/abc/2026/08/surat-putusan.pdf",
  url: "/storage/media/abc/2026/08/surat-putusan.pdf",
  alt_text: undefined,
  description: undefined,
  is_favorite: false,
  uploaded_by: 1,
  uploader: { id: 1, name: "Admin" },
  is_image: false,
  is_pdf: true,
  is_video: false,
  created_at: "2026-08-01T00:00:00.000Z",
  updated_at: "2026-08-01T00:00:00.000Z",
};

const paginated = (data: AdminMediaFile[], lastPage = 1) => ({
  data,
  meta: { current_page: 1, last_page: lastPage, per_page: 24, total: data.length },
});

describe("FilesPage", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(listMediaFiles).mockReset();
    vi.mocked(getMediaFileStats).mockReset();
    vi.mocked(getMediaFileStats).mockResolvedValue({
      total: 1,
      total_size: 2048,
      images: 0,
      videos: 0,
      pdfs: 1,
      documents: 0,
    });
  });
  afterEach(cleanup);

  it("loads files via listMediaFiles and renders them", async () => {
    vi.mocked(listMediaFiles).mockResolvedValue(paginated([file]));

    render(<FilesPage />);

    await waitFor(() =>
      expect(listMediaFiles).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, per_page: 24 }),
      ),
    );
    expect(await screen.findByText("Surat Putusan.pdf")).toBeInTheDocument();
  });

  it("renders the error state when the fetch fails", async () => {
    vi.mocked(listMediaFiles).mockRejectedValue(new Error("HTTP 500"));

    render(<FilesPage />);

    expect(await screen.findByText(/gagal memuat berkas/i)).toBeInTheDocument();
  });

  it("paginates via FileGrid URL navigation", async () => {
    vi.mocked(listMediaFiles).mockResolvedValue(paginated([file], 3));

    const user = userEvent.setup();
    render(<FilesPage />);

    expect(await screen.findByText(/halaman 1 dari 3/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Berikutnya" }));
    expect(pushMock).toHaveBeenCalledWith("/cms/dashboard/files?page=2");
  });
});
